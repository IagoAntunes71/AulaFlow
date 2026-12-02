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
            SELECT txid AS id, aulas, pago_em AS data, notificacao_lida_em IS NOT NULL AS lida
            FROM r4_pix_pacotes WHERE responsavel_id=${id} AND pago_em IS NOT NULL
            ORDER BY pago_em DESC, txid DESC`;
        return Response.json({ notificacoes }, { headers: { 'Cache-Control': 'private, no-store' } });
    } catch {
        return Response.json({ error: 'Notificações indisponíveis.' }, { status: 503 });
    }
}

export async function PATCH(req: Request) {
    try {
        const id = await conta();
        if (!id) return Response.json({ error: 'Sessão indisponível.' }, { status: 401 });
        const dados = await req.json().catch(() => null);
        if (typeof dados?.id !== 'string') return Response.json({ error: 'Aviso inválido.' }, { status: 400 });
        const [aviso] = await sql`UPDATE r4_pix_pacotes
            SET notificacao_lida_em=coalesce(notificacao_lida_em,now())
            WHERE txid=${dados.id} AND responsavel_id=${id} AND pago_em IS NOT NULL RETURNING txid`;
        return aviso ? Response.json({ ok: true }) : Response.json({ error: 'Aviso indisponível.' }, { status: 404 });
    } catch {
        return Response.json({ error: 'Não foi possível marcar como lida.' }, { status: 503 });
    }
}
