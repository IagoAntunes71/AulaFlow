import { randomBytes } from 'node:crypto';
import { sql } from '@/lib/db';
import { buscarFamiliaPorTelefone, lerSessaoCliente } from '@/lib/cliente-auth';
import { cotarPacote, pacotesPix } from '@/services/pixWalletService';
import { gerarPixPayload } from '@/utils/pixPayload';

function resposta(dados: object, status = 200) {
    return Response.json(dados, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

async function contaAtual() {
    const sessao = await lerSessaoCliente();
    if (!sessao) return null;
    return (await buscarFamiliaPorTelefone(sessao.telefone)).responsavelId;
}

export async function GET(req: Request) {
    try {
        const conta = await contaAtual();
        if (!conta) return resposta({ error: 'Confirme seu acesso ao portal.' }, 401);
        const id = new URL(req.url).searchParams.get('id') || '';
        const [pacote] = await sql`SELECT pago_em FROM r4_pix_pacotes WHERE txid = ${id} AND responsavel_id = ${conta}`;
        if (!pacote) return resposta({ error: 'Cobrança indisponível.' }, 404);
        return resposta({ status: pacote.pago_em ? 'aprovado' : 'aguardando' });
    } catch {
        return resposta({ error: 'Não foi possível consultar o Pix.' }, 503);
    }
}

export async function POST(req: Request) {
    try {
        const conta = await contaAtual();
        if (!conta) return resposta({ error: 'Confirme seu acesso ao portal.' }, 401);
        const dados = await req.json().catch(() => null);
        const mes = dados?.mes;
        if (typeof mes !== "string" || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(mes)) return resposta({ error: "Competência inválida." }, 400);
        const dev = process.env.NODE_ENV === 'development';
        const pacote = pacotesPix.find((item) => item.aulas === dados?.aulas);
        if (!pacote) return resposta({ error: 'Selecione um pacote válido.' }, 400);
        const [{ avulso }] = await sql`SELECT r4_valor_aula_centavos(100) AS avulso`;
        const { total } = cotarPacote(pacote.aulas, Number(avulso));
        const creditoCentavos = Number(avulso) * pacote.aulas;
        const id = (dev ? 'DEV' : 'R4') + randomBytes(11).toString('hex');
        let brCode = '';
        if (!dev) {
            try { brCode = gerarPixPayload(total, id); }
            catch { return resposta({ error: 'Pix indisponível. Confira a configuração da secretaria.' }, 503); }
        }
        if (!dev) await sql`INSERT INTO r4_pix_pacotes(txid,responsavel_id,aulas,valor_centavos,credito_centavos,competencia,br_code)
            VALUES (${id},${conta},${pacote.aulas},${total},${creditoCentavos},${mes + "-01"}::date,${brCode})`;
        return resposta({ id, valorCentavos: total, creditoCentavos, brCode, simulacao: dev }, 201);
    } catch {
        return resposta({ error: 'Não foi possível gerar a cobrança Pix.' }, 503);
    }
}
