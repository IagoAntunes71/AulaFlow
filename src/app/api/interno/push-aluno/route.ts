import { timingSafeEqual } from 'node:crypto';
import { sendNotification } from 'web-push';
import { sql } from '@/lib/db';
import { endpointPushAlunoValido } from '@/lib/pushAluno';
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
        const avisos = await sql`WITH lote AS (
            SELECT id FROM r4_push_aluno_fila WHERE NOT concluido AND tentar_em<=now() AND tentativas<4
            AND criado_em>now()-interval '1 day'
            AND (tipo<>'lembrete' OR criado_em>now()-interval '10 minutes') ORDER BY id LIMIT 10 FOR UPDATE SKIP LOCKED
        ) UPDATE r4_push_aluno_fila f SET tentativas=f.tentativas+1,tentar_em=now()+interval '5 minutes'
        FROM lote WHERE lote.id=f.id RETURNING f.*`;
        await Promise.all(avisos.map(async (a) => {
            const dispositivos = await sql`SELECT endpoint,p256dh,auth FROM r4_push_aluno_dispositivos
                WHERE (${a.responsavel_id}::int IS NULL OR responsavel_id=${a.responsavel_id})
                AND coalesce(preferencias->>${a.tipo},'true')='true'`;
            let falhou = false;
            for (let i=0;i<dispositivos.length;i+=25) {
                const resultados = await Promise.allSettled(dispositivos.slice(i,i+25).map(async (d) => {
                    if (!endpointPushAlunoValido(d.endpoint)) return;
                    try {
                        await sendNotification({endpoint:d.endpoint,keys:{p256dh:d.p256dh,auth:d.auth}},
                            JSON.stringify({title:a.titulo, body:a.mensagem,tag:'r4-aluno-'+a.id}),
                            {vapidDetails, TTL:a.tipo==='lembrete'?600:3600, timeout:4000});
                    } catch (erro) {
                        if (![404,410].includes((erro as {statusCode?:number}).statusCode ?? 0)) throw erro;
                        await sql`DELETE FROM r4_push_aluno_dispositivos WHERE endpoint=${d.endpoint} AND auth=${d.auth}`;
                    }
                }));
                falhou ||= resultados.some((r)=>r.status==='rejected');
            }
            if (!falhou) await sql`UPDATE r4_push_aluno_fila SET concluido=true WHERE id=${a.id}`;
        }));
        await sql`DELETE FROM r4_push_aluno_fila WHERE criado_em < now()-interval '7 days'`;
        return Response.json({processados:avisos.length});
    } catch {
        return Response.json({error:'Falha ao processar a fila.'},{status:503});
    }
}
