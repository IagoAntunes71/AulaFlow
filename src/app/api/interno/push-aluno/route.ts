import { timingSafeEqual } from 'node:crypto';
import { processarFilaPushAluno } from '@/lib/push-aluno-fila';
import { sql } from '@/lib/db';
import { configuracaoPush } from '@/lib/push-equipe';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(req: Request) {
    const segredo = process.env.CRON_SECRET;
    const token = Buffer.from(req.headers.get('authorization') ?? '');
    const esperado = Buffer.from('Bearer ' + (segredo ?? ''));
    if (!segredo || token.length !== esperado.length || !timingSafeEqual(token,esperado)) {
        return Response.json({error:'Não autorizado.'},{status:401});
    }
    const vapidDetails = configuracaoPush();
    if (!vapidDetails) return Response.json({error:'Configure as chaves VAPID.'},{status:503});
    try {
        await sql`WITH primeiras AS (
            SELECT DISTINCT ON (f.responsavel_id,a.data) f.responsavel_id,a.data,
                (a.data+coalesce(a.hora_inicio,a.horario)) AT TIME ZONE 'America/Bahia' AS inicio
            FROM agendamentos a JOIN alunos f ON f.id=a.aluno_id
            WHERE f.ativo AND f.responsavel_id IS NOT NULL AND a.excluido_em IS NULL AND a.status='confirmado'
                AND coalesce(a.hora_inicio,a.horario) IS NOT NULL
                AND a.data BETWEEN (now() AT TIME ZONE 'America/Bahia')::date AND (now() AT TIME ZONE 'America/Bahia')::date+1
            ORDER BY f.responsavel_id,a.data,coalesce(a.hora_inicio,a.horario),a.id
        )
        INSERT INTO r4_push_aluno_fila(chave,responsavel_id,tipo,titulo,mensagem)
        SELECT 'lembrete:'||responsavel_id||':'||data,responsavel_id,'lembrete','Sua primeira aula está chegando',
            'Confira o horário e os detalhes na Agenda.'
        FROM primeiras WHERE inicio <= now()+interval '2 hours' AND inicio > now()+interval '1 hour 50 minutes'
        ON CONFLICT(chave) DO NOTHING`;
        const processados = await processarFilaPushAluno();
        await sql`DELETE FROM r4_push_aluno_fila WHERE criado_em < now()-interval '7 days'`;
        return Response.json({processados});
    } catch {
        return Response.json({error:'Falha ao processar a fila.'},{status:503});
    }
}
