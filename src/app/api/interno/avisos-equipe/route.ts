import { timingSafeEqual } from 'node:crypto';
import { sql } from '@/lib/db';
import { obterAgoraBahia } from '@/lib/horarios-reforco';
import { horariosAvisosEquipe, prepararAvisos, registrarHorarioAvisos } from '@/lib/avisos-equipe-db';
import { configuracaoPush, enviarPushEquipe, type DispositivoPush } from '@/lib/push-equipe';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(req: Request) {
    const segredo = process.env.CRON_SECRET;
    const recebido = Buffer.from(req.headers.get('authorization') ?? '');
    const esperado = Buffer.from('Bearer ' + (segredo ?? ''));
    if (!segredo || recebido.length !== esperado.length || !timingSafeEqual(recebido, esperado)) {
        return Response.json({ error: 'Não autorizado.' }, { status: 401 });
    }

    const agora = obterAgoraBahia();
    const minuto = horariosAvisosEquipe.find(horario =>
        agora.minutosDoDia >= horario && agora.minutosDoDia < horario + 60);
    if (minuto === undefined) return Response.json({ enviados: 0, foraDoHorario: true });

    try {
        await prepararAvisos();
        await registrarHorarioAvisos(agora.dataISO, minuto);
        if (!configuracaoPush()) return Response.json({ error: 'Push indisponível.' }, { status: 503 });

        const dispositivos = await sql`
            SELECT d.endpoint, d.p256dh, d.auth, d.conta_id
            FROM r4_push_equipe d JOIN admins_sistema a ON a.id = d.conta_id
            WHERE a.ativo AND a.role IN ('admin', 'atendimento')
                AND NOT EXISTS (
                    SELECT 1 FROM r4_avisos_equipe_leituras l WHERE l.conta_id = d.conta_id
                      AND l.aviso_id = ${'confirmacao:' + agora.dataISO + ':' + minuto}
                )
        ` as DispositivoPush[];
        if (!dispositivos.length) return Response.json({ enviados: 0, dispositivos: 0 });

        const [aviso] = await sql`UPDATE r4_avisos_equipe_horarios SET push_em = now()
            WHERE dia = ${agora.dataISO}::date AND minuto = ${minuto} AND push_em IS NULL
            RETURNING pendentes, push_em::text AS tentativa`;
        if (!aviso) return Response.json({ enviados: 0, jaProcessado: true });

        const hora = String(Math.floor(minuto / 60)).padStart(2, '0') + ':30';
        const mensagem = aviso.pendentes === 0
            ? 'Todas as aulas estão confirmadas.'
            : aviso.pendentes === 1 ? '1 aula aguarda confirmação. Confira o Mapa do Dia.'
                : aviso.pendentes + ' aulas aguardam confirmação. Confira o Mapa do Dia.';
        const tag = 'r4-confirmacao:' + agora.dataISO + ':' + minuto;
        const resultados = await Promise.allSettled(dispositivos.map(dispositivo =>
            enviarPushEquipe(dispositivo, mensagem, tag, 'Aulas de hoje · ' + hora)));
        const enviados = resultados.filter(r => r.status === 'fulfilled' && r.value).length;
        const falhas = resultados.filter(r => r.status === 'rejected').length;
        if (falhas) console.error('[avisos-equipe/push] Falhas', { falhas, enviados });
        if (!enviados && falhas) {
            await sql`UPDATE r4_avisos_equipe_horarios SET push_em = NULL
                WHERE dia = ${agora.dataISO}::date AND minuto = ${minuto} AND push_em = ${aviso.tentativa}::timestamptz`;
            return Response.json({ enviados, falhas }, { status: 503 });
        }
        return Response.json({ enviados, falhas });
    } catch (erro) {
        console.error('[avisos-equipe/push]', (erro as { code?: string }).code);
        return Response.json({ error: 'Falha ao processar lembretes.' }, { status: 503 });
    }
}
