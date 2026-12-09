import { after } from 'next/server';
import { despacharPushAluno } from '@/lib/push-aluno-fila';
import { sql } from '@/lib/db';
import { lerSessaoAdmin } from '@/lib/admin-auth';
import { lerOperacaoR4 } from '@/lib/operacao-r4-db';
import { podeOperacao } from '@/lib/operacao-r4';

async function equipe() {
    const sessao = await lerSessaoAdmin();
    return sessao && sessao.role !== 'professor' && podeOperacao(await lerOperacaoR4(), sessao.role, 'agenda') ? sessao : null;
}

export async function GET(req: Request) {
    try {
        if (!await equipe()) return Response.json({ error: 'Acesso restrito.' }, { status: 403 });
        const mes = new URL(req.url).searchParams.get('mes');
        if (mes && !/^20\d{2}-(0[1-9]|1[0-2])$/.test(mes)) return Response.json({ error: 'Competência inválida.' }, { status: 400 });
        const competencia = mes ? mes + '-01' : null;
        const pedidos = await sql`
            SELECT p.txid, p.aulas, p.valor_centavos, p.criado_em, p.pago_em, r.nome, 'pacote' AS tipo
            FROM r4_pix_pacotes p JOIN responsaveis r ON r.id=p.responsavel_id
            WHERE p.pago_em IS NULL OR p.competencia = ${competencia}::date
            UNION ALL SELECT p.txid, jsonb_array_length(p.itens), p.valor_centavos, p.criado_em, p.pago_em, r.nome, 'pendencias'
            FROM r4_pix_pendencias p JOIN responsaveis r ON r.id=p.responsavel_id
            WHERE p.pago_em IS NULL OR p.competencia = ${competencia}::date ORDER BY criado_em DESC`;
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
        if (typeof id !== 'string' || !/^(R4|PP)[a-f0-9]{22}$/.test(id) ||
            !Number.isSafeInteger(centavos) || centavos <= 0 ||
            typeof referencia !== 'string' || !/^E[0-9]{20}[A-Za-z0-9]{11}$/.test(referencia)) {
            return Response.json({ error: 'Confira o valor e o ID End-to-End do Pix no extrato.' }, { status: 400 });
        }
        if (id.startsWith('PP')) {
            const [, , [baixa]] = await sql.transaction([
                sql`LOCK TABLE agendamentos IN SHARE ROW EXCLUSIVE MODE`,
                sql`SELECT pg_advisory_xact_lock(hashtextextended('r4-pix:' || ${referencia},0))`,
                sql`SELECT r4_baixar_pix_pendencias(${id},${centavos},${referencia},${sessao.nome + ' · Conta ' + sessao.id}) AS ok`,
            ]);
            return baixa?.ok ? Response.json({ ok: true }) : Response.json({
                error: 'O valor ou as aulas pendentes mudaram. Confira a cobrança antes de realizar a baixa.',
            }, { status: 409 });
        }
        const [[pagamento]] = await sql.transaction([
            sql`SELECT r4_confirmar_pix_pacote(${id}, ${centavos}, ${referencia}) AS ok`,
            sql`UPDATE r4_pix_pacotes SET confirmado_por = ${sessao.nome + ' · Conta ' + sessao.id}
                WHERE txid = ${id} AND end_to_end_id = ${referencia} AND valor_centavos = ${centavos}
                AND pago_em IS NOT NULL AND confirmado_por IS NULL`,
        ]);
        if (!pagamento?.ok) return Response.json({ error: 'Cobrança indisponível, já confirmada ou com valor divergente.' }, { status: 409 });
        after(() => despacharPushAluno(`pix:${id}`));
        return Response.json({ ok: true });
    } catch (erro) {
        if ((erro as { code?: string })?.code === '23505') return Response.json({ error: 'Este Pix já está vinculado a outra cobrança.' }, { status: 409 });
        return Response.json({ error: 'Não foi possível confirmar o Pix.' }, { status: 503 });
    }
}
