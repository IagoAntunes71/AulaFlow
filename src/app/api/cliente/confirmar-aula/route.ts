import { sql } from '@/lib/db';
import { lerSessaoCliente, buscarFamiliaPorTelefone } from '@/lib/cliente-auth';
import { garantirHistoricoAgendamento } from '@/lib/agendamento-historico';

export async function POST(req: Request) {
    try {
        const sessao = await lerSessaoCliente();
        if (!sessao) return Response.json({ error: 'Entre novamente para confirmar a aula.' }, { status: 401 });
        const dados = await req.json().catch(() => null);
        const id = Number(dados?.id);
        if (!Number.isSafeInteger(id) || id <= 0) return Response.json({ error: 'Aula inválida.' }, { status: 400 });

        const { responsavelId } = await buscarFamiliaPorTelefone(sessao.telefone);
        if (!responsavelId) return Response.json({ error: 'Aula indisponível.' }, { status: 404 });
        await garantirHistoricoAgendamento();
        const [, alteradas] = await sql.transaction([
            sql`SELECT set_config('r4.ator_agenda', 'Responsável · Portal do Aluno', true)`,
            sql`UPDATE agendamentos a SET status='confirmado'
                WHERE a.id=${id} AND a.excluido_em IS NULL AND a.status='agendado'
                  AND ((a.data + coalesce(a.hora_inicio,a.horario)) AT TIME ZONE 'America/Bahia') > now()
                  AND EXISTS (SELECT 1 FROM alunos f WHERE f.id=a.aluno_id AND f.ativo AND f.responsavel_id=${responsavelId})
                RETURNING a.id`,
        ]);
        if (!alteradas.length) return Response.json({ error: 'A aula mudou ou já foi confirmada. Confira a Agenda atualizada.' }, { status: 409 });
        return Response.json({ ok: true });
    } catch {
        return Response.json({ error: 'Não foi possível confirmar a aula. Tente novamente.' }, { status: 503 });
    }
}
