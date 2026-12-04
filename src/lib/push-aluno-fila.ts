import { sendNotification } from 'web-push';
import { sql } from '@/lib/db';
import { endpointPushAlunoValido } from '@/lib/pushAluno';
import { configuracaoPush } from '@/lib/push-equipe';

export async function processarFilaPushAluno(prefixo?: string) {
    const vapidDetails = configuracaoPush();
    if (!vapidDetails) return 0;
    const avisos = await sql`WITH lote AS (
        SELECT id FROM r4_push_aluno_fila WHERE NOT concluido AND tentar_em<=now() AND tentativas<4
        AND (${prefixo ?? null}::text IS NULL OR starts_with(chave, ${prefixo ?? ''}))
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
                        JSON.stringify(a.tipo === 'coordenacao' ? { title: 'COMUNICADO DA COORDENAÇÃO', body: '', tag: 'r4-aluno-' + a.id }
                            : {title:a.titulo, body:a.mensagem,tag:'r4-aluno-'+a.id}),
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
    return avisos.length;
}

export async function despacharPushAluno(prefixo: string) {
    try { await processarFilaPushAluno(prefixo); }
    catch { console.warn('O envio de push do aluno ficou pendente na fila.'); }
}

