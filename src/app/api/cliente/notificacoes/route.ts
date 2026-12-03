import { sql } from '@/lib/db';
import { lerSessaoCliente, buscarFamiliaPorTelefone } from '@/lib/cliente-auth';

async function conta() {
    const sessao = await lerSessaoCliente();
    return sessao ? (await buscarFamiliaPorTelefone(sessao.telefone)).responsavelId : null;
}

export async function GET() {
    try {
        const id = await conta();
        if (!id) return Response.json({ error: 'Sessão indisponível.' }, { status: 401 });
        const notificacoes = await sql`
            SELECT txid AS id, aulas, NULL::text AS descricao, 'credito' AS tipo,
                pago_em AS data, notificacao_lida_em IS NOT NULL AS lida
            FROM r4_pix_pacotes WHERE responsavel_id=${id} AND pago_em IS NOT NULL AND notificacao_excluida_em IS NULL
            UNION ALL
            SELECT aula_id::text, NULL::integer, descricao, 'aula', criada_em, lida_em IS NOT NULL
            FROM r4_notificacoes_agenda WHERE responsavel_id=${id}
            UNION ALL
            SELECT replace(id::text,'-',''), aulas, 'Pacote creditado pelo Atendimento · Válido em ' || to_char(competencia,'MM/YYYY'), 'credito', criado_em, lida_em IS NOT NULL
            FROM r4_pacotes_atendimento WHERE responsavel_id=${id} AND excluida_em IS NULL
            UNION ALL
            SELECT a.id::text, NULL::integer, concat_ws(' · ', f.nome_aluno, a.materia), 'feedback', n.criado_em, n.lido_em IS NOT NULL
            FROM r4_avisos_feedback n JOIN agendamentos a ON a.id=n.aula_id JOIN alunos f ON f.id=a.aluno_id
            WHERE f.responsavel_id=${id} AND n.excluido_em IS NULL AND a.excluido_em IS NULL
              AND nullif(btrim(a.feedback_professor),'') IS NOT NULL
            ORDER BY data DESC, id DESC`;
        return Response.json({ notificacoes }, { headers: { 'Cache-Control': 'private, no-store' } });
    } catch {
        return Response.json({ error: 'Notificações indisponíveis.' }, { status: 503 });
    }
}

async function atualizar(req: Request, excluir: boolean) {
    try {
        const id = await conta();
        if (!id) return Response.json({ error: 'Sessão indisponível.' }, { status: 401 });
        const dados = await req.json().catch(() => null);
        const ids = (campo: unknown): campo is string[] => Array.isArray(campo) &&
            campo.every((item) => typeof item === 'string' && /^[a-zA-Z0-9]{1,32}$/.test(item));
        if (!ids(dados?.creditos) || !ids(dados?.aulas)) return Response.json({ error: 'Avisos inválidos.' }, { status: 400 });
        const feedbacks = dados.feedbacks ?? [];
        if (!ids(feedbacks)) return Response.json({ error: 'Avisos inválidos.' }, { status: 400 });
        const avisosFeedback = excluir
            ? sql`UPDATE r4_avisos_feedback SET excluido_em=now() WHERE lido_em IS NOT NULL AND excluido_em IS NULL
                AND aula_id::text=ANY(${feedbacks}::text[]) AND EXISTS (SELECT 1 FROM agendamentos a
                    JOIN alunos f ON f.id=a.aluno_id WHERE a.id=aula_id AND f.responsavel_id=${id})`
            : sql`UPDATE r4_avisos_feedback SET lido_em=now() WHERE lido_em IS NULL AND excluido_em IS NULL
                AND aula_id::text=ANY(${feedbacks}::text[]) AND EXISTS (SELECT 1 FROM agendamentos a
                    JOIN alunos f ON f.id=a.aluno_id WHERE a.id=aula_id AND f.responsavel_id=${id})`;
        if (excluir) {
            await sql.transaction([
                avisosFeedback,
                sql`UPDATE r4_pix_pacotes SET notificacao_excluida_em=now()
                    WHERE txid=ANY(${dados.creditos}::text[]) AND responsavel_id=${id}
                    AND notificacao_lida_em IS NOT NULL AND notificacao_excluida_em IS NULL`,
                sql`UPDATE r4_pacotes_atendimento SET excluida_em=now()
                    WHERE replace(id::text,'-','')=ANY(${dados.creditos}::text[]) AND responsavel_id=${id} AND lida_em IS NOT NULL`,
                sql`DELETE FROM r4_notificacoes_agenda WHERE aula_id::text=ANY(${dados.aulas}::text[])
                    AND responsavel_id=${id} AND lida_em IS NOT NULL`,
            ]);
            return Response.json({ ok: true });
        }
        await sql.transaction([
                avisosFeedback,
            sql`UPDATE r4_pix_pacotes SET notificacao_lida_em=now()
                WHERE txid=ANY(${dados.creditos}::text[]) AND responsavel_id=${id}
                AND pago_em IS NOT NULL AND notificacao_excluida_em IS NULL AND notificacao_lida_em IS NULL`,
            sql`UPDATE r4_pacotes_atendimento SET lida_em=now()
                WHERE replace(id::text,'-','')=ANY(${dados.creditos}::text[]) AND responsavel_id=${id} AND lida_em IS NULL`,
            sql`UPDATE r4_notificacoes_agenda SET lida_em=now()
                WHERE aula_id::text=ANY(${dados.aulas}::text[]) AND responsavel_id=${id} AND lida_em IS NULL`,
        ]);
        return Response.json({ ok: true });
    } catch {
        return Response.json({ error: 'Não foi possível marcar como lida.' }, { status: 503 });
    }
}

export const PATCH = (req: Request) => atualizar(req, false);
export const DELETE = (req: Request) => atualizar(req, true);
