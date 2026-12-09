import { sql } from '@/lib/db';
import { lerSessaoAdmin } from '@/lib/admin-auth';
import { lerOperacaoR4 } from '@/lib/operacao-r4-db';
import { podeOperacao } from '@/lib/operacao-r4';

const headers = { 'Cache-Control': 'private, no-store' };
const responder = (dados: object, status = 200) => Response.json(dados, { status, headers });

export async function GET(req: Request) {
    try {
        const sessao = await lerSessaoAdmin();
        if (!sessao || sessao.role === 'professor' || !podeOperacao(await lerOperacaoR4(), sessao.role, 'agenda')) {
            return responder({ error: 'Acesso restrito.' }, 403);
        }
        const params = new URL(req.url).searchParams;
        if (params.get('visao') === 'notificacoes') {
            const itens = await sql`
                SELECT 'fechamento:' || v.id AS id, 'Fechamento' AS categoria, v.aluno_id,
                    a.nome_aluno AS titulo, v.mensagem, v.criado_em, v.lido_em
                FROM r4_creditos_avisos v JOIN alunos a ON a.id = v.aluno_id
                UNION ALL
                SELECT 'pix:' || p.txid || CASE WHEN p.pago_em IS NULL THEN ':pendente' ELSE ':confirmado' END, 'Pix', NULL, r.nome,
                    CASE WHEN p.pago_em IS NULL THEN 'Pix aguardando conferência.' ELSE 'Recebimento Pix confirmado.' END,
                    coalesce(p.pago_em, p.criado_em), NULL
                FROM (
                    SELECT txid, responsavel_id, pago_em, criado_em FROM r4_pix_pacotes
                    UNION ALL SELECT txid, responsavel_id, pago_em, criado_em FROM r4_pix_pendencias
                ) p JOIN responsaveis r ON r.id = p.responsavel_id
                ORDER BY criado_em DESC, id DESC LIMIT 100`;
            return responder({ itens });
        }
        const mes = params.get('mes') ?? '';
        if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(mes)) return responder({ error: 'Competência inválida.' }, 400);
        const competencia = mes + '-01';
        const [serie, distribuicao, atividades, [contagem]] = await Promise.all([
            sql`
                WITH pix AS (
                    SELECT competencia, criado_em, pago_em, valor_centavos FROM r4_pix_pacotes
                    UNION ALL SELECT competencia, criado_em, pago_em, valor_centavos FROM r4_pix_pendencias
                )
                SELECT extract(day FROM (coalesce(pago_em, criado_em) AT TIME ZONE 'America/Bahia'))::int AS dia,
                    coalesce(sum(valor_centavos) FILTER (WHERE pago_em IS NOT NULL), 0) AS liberado,
                    coalesce(sum(valor_centavos) FILTER (WHERE pago_em IS NULL), 0) AS aguardando
                FROM pix WHERE competencia = ${competencia}::date GROUP BY 1 ORDER BY 1`,
            sql`
                SELECT categoria, count(*)::int AS total FROM (
                    SELECT 'Pix QR Code' AS categoria FROM r4_pix_pacotes WHERE competencia = ${competencia}::date AND pago_em IS NOT NULL
                    UNION ALL SELECT 'Pix QR Code' FROM r4_pix_pendencias WHERE competencia = ${competencia}::date AND pago_em IS NOT NULL
                    UNION ALL SELECT CASE WHEN forma = 'Pix Presencial' THEN 'Pix Presencial'
                        WHEN aulas = 1 THEN 'Aulas Avulsas' ELSE 'Pacotes' END
                    FROM r4_pacotes_atendimento WHERE competencia = ${competencia}::date AND excluida_em IS NULL
                ) itens GROUP BY categoria`,
            sql`
                SELECT * FROM (
                    SELECT p.txid AS id, 'Pix confirmado' AS titulo, r.nome AS detalhe, p.valor_centavos AS valor, p.pago_em AS data
                    FROM (
                        SELECT txid, responsavel_id, valor_centavos, pago_em FROM r4_pix_pacotes
                        UNION ALL SELECT txid, responsavel_id, valor_centavos, pago_em FROM r4_pix_pendencias
                    ) p JOIN responsaveis r ON r.id = p.responsavel_id WHERE p.pago_em IS NOT NULL
                    UNION ALL
                    SELECT p.id::text, 'Pacote lançado', r.nome, p.pago_centavos, p.criado_em
                    FROM r4_pacotes_atendimento p JOIN responsaveis r ON r.id = p.responsavel_id WHERE p.excluida_em IS NULL
                    UNION ALL
                    SELECT 'movimento:' || m.id, CASE m.tipo WHEN 'estorno' THEN 'Estorno' WHEN 'reembolso' THEN 'Reembolso' ELSE 'Ajuste de saldo' END,
                        coalesce(a.nome_aluno, r.nome, 'Carteira'), m.valor, m.criado_em
                    FROM r4_creditos_movimentos m LEFT JOIN alunos a ON a.id = m.aluno_id
                    LEFT JOIN responsaveis r ON r.id = m.responsavel_id WHERE m.tipo IN ('estorno', 'reembolso', 'correcao')
                ) eventos ORDER BY data DESC, id DESC LIMIT 12`,
            sql`SELECT count(*)::int AS total FROM r4_cobrancas WHERE competencia = ${competencia}::date`,
        ]);
        return responder({ serie, distribuicao, atividades, cobrancas: contagem.total });
    } catch {
        return responder({ error: 'Não foi possível carregar a visão financeira.' }, 503);
    }
}
