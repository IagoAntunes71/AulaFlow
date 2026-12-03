import { descontoPosPago } from '@/utils/descontoPosPago';
import { randomBytes } from 'node:crypto';
import { sql } from '@/lib/db';
import { buscarFamiliaPorTelefone, lerSessaoCliente } from '@/lib/cliente-auth';
import { gerarPixPayload } from '@/utils/pixPayload';

export async function POST(req: Request) {
    try {
        const sessao = await lerSessaoCliente();
        const conta = sessao && (await buscarFamiliaPorTelefone(sessao.telefone)).responsavelId;
        if (!conta) return Response.json({ error: 'Sessão indisponível.' }, { status: 401 });
        const dados = await req.json().catch(() => null);
        const mes = dados?.mes;
        if (typeof mes !== 'string' || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(mes)) {
            return Response.json({ error: 'Confira a competência e a aula.' }, { status: 400 });
        }
        const [lote] = await sql`SELECT jsonb_agg(jsonb_build_object('id',aula_id,'valor',centavos) ORDER BY aula_id) AS itens,
            sum(centavos)::int AS total FROM r4_pendencias_familia(${conta},${mes + '-01'}::date)`;
        const { total } = descontoPosPago(Number(lote?.total ?? 0), lote?.itens?.length ?? 0);
        if (!total || total !== dados?.centavos) {
            return Response.json({ error: 'O saldo pendente mudou. Feche e abra a lista novamente.' }, { status: 409 });
        }
        const id = 'PP' + randomBytes(11).toString('hex');
        const dev = process.env.NODE_ENV === 'development';
        const brCode = dev ? '' : gerarPixPayload(total, id);
        if (!dev) await sql`INSERT INTO r4_pix_pendencias (txid,responsavel_id,competencia,itens,valor_centavos,br_code)
            VALUES (${id},${conta},${mes + '-01'}::date,${JSON.stringify(lote.itens)}::jsonb,${total},${brCode})`;
        return Response.json({ id, brCode, valor: total }, { headers: { 'Cache-Control': 'private, no-store' } });
    } catch {
        return Response.json({ error: 'Não foi possível gerar o Pix. Confira a configuração da secretaria.' }, { status: 503 });
    }
}
