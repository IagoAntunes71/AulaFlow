import { sql } from '@/lib/db';
import { configuracaoPush } from '@/lib/push-equipe';
import { avisoCoordenacaoPendente, contaPushAluno, endpointPushAlunoValido } from '@/lib/pushAluno';

const json = (dados: object, status = 200) => Response.json(dados, {status, headers: {'Cache-Control':'private, no-store'}});

export async function GET() {
    const conta = await contaPushAluno();
    if (!conta) return json({},401);
    return json({ chave: configuracaoPush()?.publicKey ?? null, aviso: await avisoCoordenacaoPendente(conta) });
}

export async function POST(req: Request) {
    const conta = await contaPushAluno();
    if (!conta) return json({},401);
    const d = await req.json().catch(() => null);
    if (d?.acao === 'ler') {
        if (typeof d.id !== 'string' || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(d.id)) return json({},400);
        await sql`INSERT INTO r4_avisos_coordenacao_lidos SELECT ${conta},id FROM r4_avisos_coordenacao WHERE id=${d.id}::uuid ON CONFLICT DO NOTHING`;
        return json({ok:true});
    }
    if (!endpointPushAlunoValido(d?.endpoint)) return json({},400);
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
