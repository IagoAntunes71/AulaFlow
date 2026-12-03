import { sql } from '@/lib/db';
import { lerSessaoCliente, buscarFamiliaPorTelefone } from '@/lib/cliente-auth';

export async function GET() {
    const headers = { 'Cache-Control': 'private, no-store' };
    try {
        const sessao = await lerSessaoCliente();
        const conta = sessao && (await buscarFamiliaPorTelefone(sessao.telefone)).responsavelId;
        if (!conta) return Response.json({ error: 'Entre novamente para consultar os feedbacks.' }, { status: 401, headers });
        const feedbacks = await sql`
            SELECT a.id::text AS id, a.data::text AS data,
                to_char(coalesce(a.hora_inicio,a.horario),'HH24:MI') AS horario,
                f.nome_aluno AS aluno, a.materia, p.nome AS professor, a.feedback_professor AS texto
            FROM agendamentos a JOIN alunos f ON f.id=a.aluno_id
            LEFT JOIN professores p ON p.id=a.professor_id
            WHERE f.responsavel_id=${conta} AND a.excluido_em IS NULL
                AND nullif(btrim(a.feedback_professor),'') IS NOT NULL
            ORDER BY a.data DESC, a.hora_inicio DESC NULLS LAST, a.id DESC`;
        return Response.json({ feedbacks }, { headers });
    } catch {
        return Response.json({ error: 'Não foi possível carregar os feedbacks.' }, { status: 503, headers });
    }
}
