import { lerSessaoAdmin } from '@/lib/admin-auth';
import { sql } from '@/lib/db';

const headers = { 'Cache-Control': 'private, no-store' };

export async function GET() {
    try {
        const sessao = await lerSessaoAdmin();
        if (sessao?.role !== 'professor') return Response.json({ error: 'Acesso restrito.' }, { status: 403 });
        const notificacoes = await sql`
            SELECT n.id::text, n.tipo, n.descricao, n.criada_em AS data, n.lida_em IS NOT NULL AS lida
            FROM r4_notificacoes_professor n JOIN admins_sistema c ON c.id=n.conta_id
            WHERE n.conta_id=${sessao.id} AND c.ativo IS TRUE AND c.role='professor'
            ORDER BY n.criada_em DESC, n.id DESC`;
        return Response.json({ notificacoes }, { headers });
    } catch {
        return Response.json({ error: 'Notificações indisponíveis.' }, { status: 503 });
    }
}

async function atualizar(req: Request, excluir: boolean) {
    try {
        const sessao = await lerSessaoAdmin();
        if (sessao?.role !== 'professor') return Response.json({ error: 'Acesso restrito.' }, { status: 403 });
        const { ids } = await req.json().catch(() => ({})) ?? {};
        if (!Array.isArray(ids) || !ids.every((id) => typeof id === 'string' && /^[0-9]{1,19}$/.test(id))) {
            return Response.json({ error: 'Avisos inválidos.' }, { status: 400 });
        }
        const filtro = sql`conta_id=${sessao.id} AND id::text=ANY(${ids}::text[])
            AND EXISTS (SELECT 1 FROM admins_sistema WHERE id=${sessao.id} AND ativo IS TRUE AND role='professor')`;
        if (excluir) await sql`DELETE FROM r4_notificacoes_professor WHERE ${filtro} AND lida_em IS NOT NULL`;
        else await sql`UPDATE r4_notificacoes_professor SET lida_em=now() WHERE ${filtro} AND lida_em IS NULL`;
        return Response.json({ ok: true }, { headers });
    } catch {
        return Response.json({ error: 'Não foi possível atualizar o aviso.' }, { status: 503 });
    }
}

export const PATCH = (req: Request) => atualizar(req, false);
export const DELETE = (req: Request) => atualizar(req, true);
