import { sql } from '@/lib/db';
import { lerSessaoAdmin } from '@/lib/admin-auth';
import { lerOperacaoR4 } from '@/lib/operacao-r4-db';
import { podeOperacao } from '@/lib/operacao-r4';

async function equipe() {
    const sessao = await lerSessaoAdmin();
    return sessao && sessao.role !== 'professor' && podeOperacao(await lerOperacaoR4(), sessao.role, 'agenda') ? sessao : null;
}

export async function GET() {
    try {
        if (!await equipe()) return Response.json({ error: 'Acesso restrito.' }, { status: 403 });
        const pedidos = await sql`
            SELECT p.txid, p.aulas, p.valor_centavos, p.criado_em, r.nome
            FROM r4_pix_pacotes p JOIN responsaveis r ON r.id=p.responsavel_id
            WHERE p.pago_em IS NULL ORDER BY p.criado_em DESC`;
        return Response.json({ pedidos }, { headers: { 'Cache-Control': 'private, no-store' } });
    } catch {
        return Response.json({ error: 'Não foi possível consultar as cobranças Pix.' }, { status: 503 });
    }
}

export async function POST(req: Request) {
    try {
        const sessao = await equipe();
        if (!sessao) return Response.json({ error: 'Acesso restrito.' }, { status: 403 });
        const dados = await req.json().catch(() => null);
        const { id, centavos, referencia } = dados ?? {};
        if (typeof id !== 'string' || !/^R4[a-f0-9]{22}$/.test(id) ||
            !Number.isSafeInteger(centavos) || centavos <= 0 ||
            typeof referencia !== 'string' || !/^E[0-9]{20}[A-Za-z0-9]{11}$/.test(referencia)) {
            return Response.json({ error: 'Confira o valor e o ID End-to-End do Pix no extrato.' }, { status: 400 });
        }
        const [[pagamento]] = await sql.transaction([
            sql`SELECT r4_confirmar_pix_pacote(${id}, ${centavos}, ${referencia}) AS ok`,
            sql`UPDATE r4_pix_pacotes SET confirmado_por = ${sessao.nome + ' · Conta ' + sessao.id}
                WHERE txid = ${id} AND end_to_end_id = ${referencia} AND valor_centavos = ${centavos}
                AND pago_em IS NOT NULL AND confirmado_por IS NULL`,
        ]);
        if (!pagamento?.ok) return Response.json({ error: 'Cobrança indisponível, já confirmada ou com valor divergente.' }, { status: 409 });
        return Response.json({ ok: true });
    } catch (erro) {
        if ((erro as { code?: string })?.code === '23505') return Response.json({ error: 'Este Pix já está vinculado a outra cobrança.' }, { status: 409 });
        return Response.json({ error: 'Não foi possível confirmar o Pix.' }, { status: 503 });
    }
}
