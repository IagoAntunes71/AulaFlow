import { sendNotification } from 'web-push';
import { sql } from '@/lib/db';
import { configuracaoPush } from '@/lib/push-equipe';
import { avisoCoordenacaoPendente, contaPushAluno, endpointPushAlunoValido } from '@/lib/pushAluno';

const json = (dados: object, status = 200) => Response.json(dados, {status, headers: {'Cache-Control':'private, no-store'}});

export async function GET(req: Request) {
    const conta = await contaPushAluno();
    if (!conta) return json({},401);
    if (new URL(req.url).searchParams.get('historico') === '1') {
        const avisos = await sql`SELECT a.id,a.titulo,a.mensagem,a.criado_em, to_jsonb(a)->>'imagem' = 'true' AS imagem,
            l.aviso_id IS NOT NULL AS lido
            FROM r4_avisos_coordenacao a LEFT JOIN r4_avisos_coordenacao_lidos l ON l.aviso_id = a.id AND l.responsavel_id = ${conta}
            WHERE a.publico='portal' OR (a.publico='especificos' AND ${conta}=ANY(a.contas_alunos))
            ORDER BY a.criado_em DESC,a.id DESC LIMIT 50`;
        return json({ avisos });
    }
    return json({ chave: configuracaoPush()?.publicKey ?? null, aviso: await avisoCoordenacaoPendente(conta) });
}

export async function POST(req: Request) {
    const conta = await contaPushAluno();
    if (!conta) return json({},401);
    const d = await req.json().catch(() => null);
    if (d?.acao === 'ler') {
        if (typeof d.id !== 'string' || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(d.id)) return json({},400);
        await sql`INSERT INTO r4_avisos_coordenacao_lidos SELECT ${conta},id FROM r4_avisos_coordenacao WHERE id=${d.id}::uuid
            AND (publico='portal' OR (publico='especificos' AND ${conta}=ANY(contas_alunos))) ON CONFLICT DO NOTHING`;
        return json({ok:true});
    }
    if (!endpointPushAlunoValido(d?.endpoint)) return json({},400);
    if (d.acao === 'teste') {
        const vapidDetails = configuracaoPush();
        if (!vapidDetails) return json({ erro: 'O serviço de push ainda não foi configurado.' }, 503);
        const [dispositivo] = await sql`SELECT endpoint, p256dh, auth FROM r4_push_aluno_dispositivos
            WHERE responsavel_id = ${conta} AND endpoint = ${d.endpoint}`;
        if (!dispositivo) return json({ erro: 'Ative as notificações neste aparelho antes de testar.' }, 404);
        try {
            await sendNotification(
                { endpoint: dispositivo.endpoint, keys: { p256dh: dispositivo.p256dh, auth: dispositivo.auth } },
                JSON.stringify({ title: 'Teste do Portal do Aluno', body: 'Toque para abrir o portal.', tag: 'r4-aluno-teste' }),
                { vapidDetails, TTL: 60, timeout: 4000 },
            );
            return json({ ok: true });
        } catch (falha) {
            const status = (falha as { statusCode?: number }).statusCode;
            if (status === 404 || status === 410) {
                return json({ erro: 'A inscrição expirou. Desative e ative as notificações novamente.' }, 410);
            }
            return json({ erro: 'O serviço de push recusou o teste. Tente novamente.' }, 502);
        }
    }
    if (d.acao === 'remover') {
        await sql`DELETE FROM r4_push_aluno_dispositivos WHERE endpoint=${d.endpoint} AND responsavel_id=${conta}`;
        return json({ok:true});
    }
    const preferencias = Object.fromEntries(['credito','feedback','confirmacao','lembrete','coordenacao'].map((tipo) => [tipo,d.preferencias?.[tipo] !== false]));
    if (d.acao !== 'registrar' || typeof d.keys?.p256dh !== 'string' || !/^[A-Za-z0-9_-]{87}$/.test(d.keys.p256dh) ||
        typeof d.keys?.auth !== 'string' || !/^[A-Za-z0-9_-]{22}$/.test(d.keys.auth)) return json({},400);
    await sql`INSERT INTO r4_push_aluno_dispositivos VALUES (${d.endpoint},${conta},${d.keys.p256dh},${d.keys.auth},${JSON.stringify(preferencias)}::jsonb)
        ON CONFLICT(endpoint) DO UPDATE SET responsavel_id=excluded.responsavel_id,p256dh=excluded.p256dh,auth=excluded.auth,preferencias=excluded.preferencias`;
    return json({ok:true});
}

