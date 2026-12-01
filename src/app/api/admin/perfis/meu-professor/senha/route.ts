import { NextRequest, NextResponse } from 'next/server';
import { hashSenhaAdmin, lerSessaoAdmin, verificarSenhaAdmin } from '@/lib/admin-auth';
import { sql } from '@/lib/db';

function responder(dados: object, status = 200) {
    return NextResponse.json(dados, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

export async function PATCH(req: NextRequest) {
    if (req.headers.get('origin') !== req.nextUrl.origin) return responder({ error: 'Origem inválida.' }, 403);
    const sessao = await lerSessaoAdmin();
    if (sessao?.role !== 'professor') return responder({ error: 'Acesso reservado ao professor.' }, 403);
    const dados = await req.json().catch(() => null);
    const { atual, nova, confirmacao } = dados ?? {};
    if ([atual, nova, confirmacao].some((valor) => typeof valor !== 'string' || valor.length > 256) ||
        !atual || nova.trim().length < 6 || nova !== confirmacao || nova.normalize('NFC') === atual.normalize('NFC')) {
        return responder({ error: 'Informe a senha atual e confirme uma nova senha diferente, com pelo menos 6 caracteres.' }, 400);
    }
    try {
        const [conta] = await sql`SELECT senha_hash FROM admins_sistema
            WHERE id = ${sessao.id} AND role = 'professor' AND ativo IS TRUE`;
        if (!conta) return responder({ error: 'Perfil indisponível.' }, 403);
        if (!verificarSenhaAdmin(atual, conta.senha_hash)) return responder({ error: 'Senha atual incorreta.' }, 400);

        const [salva] = await sql`UPDATE admins_sistema SET senha_hash = ${hashSenhaAdmin(nova)}
            WHERE id = ${sessao.id} AND role = 'professor' AND ativo IS TRUE AND senha_hash = ${conta.senha_hash}
            RETURNING id`;
        return salva ? responder({ ok: true }) : responder({ error: 'A senha mudou. Confira a senha atual e tente novamente.' }, 409);
    } catch {
        return responder({ error: 'Não foi possível atualizar a senha.' }, 500);
    }
}
