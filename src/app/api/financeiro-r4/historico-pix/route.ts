import { sql } from '@/lib/db';
import { buscarFamiliaPorTelefone, lerSessaoCliente } from '@/lib/cliente-auth';

const headers = { 'Cache-Control': 'private, no-store' };

export async function GET(req: Request) {
    try {
        const sessao = await lerSessaoCliente();
        const conta = sessao && (await buscarFamiliaPorTelefone(sessao.telefone)).responsavelId;
        if (!conta) return Response.json({ error: 'Sessão indisponível.' }, { status: 401, headers });
        const codigo = new URL(req.url).searchParams.get('id');
        if (codigo !== null && !/^(R4|PP)[a-f0-9]{22}$/.test(codigo)) {
            return Response.json({ error: 'Código inválido.' }, { status: 400, headers });
        }
        const cobrancas = await sql`
            SELECT txid AS id, 'pacote' AS tipo, aulas, valor_centavos, competencia::text,
                criado_em, pago_em, CASE WHEN ${codigo}::text IS NOT NULL AND pago_em IS NULL THEN br_code END AS br_code
            FROM r4_pix_pacotes WHERE responsavel_id=${conta} AND (${codigo}::text IS NULL OR txid=${codigo})
            UNION ALL
            SELECT txid, 'pendencias', jsonb_array_length(itens), valor_centavos, competencia::text,
                criado_em, pago_em, CASE WHEN ${codigo}::text IS NOT NULL AND pago_em IS NULL THEN br_code END
            FROM r4_pix_pendencias WHERE responsavel_id=${conta} AND (${codigo}::text IS NULL OR txid=${codigo})
            ORDER BY criado_em DESC, id DESC`;
        if (codigo && !cobrancas.length) return Response.json({ error: 'Cobrança indisponível.' }, { status: 404, headers });
        return Response.json({ cobrancas }, { headers });
    } catch {
        return Response.json({ error: 'Não foi possível consultar o histórico Pix.' }, { status: 503, headers });
    }
}
