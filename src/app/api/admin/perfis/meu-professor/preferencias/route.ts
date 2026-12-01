import { NextRequest, NextResponse } from 'next/server';
import { lerSessaoAdmin } from '@/lib/admin-auth';
import { sql } from '@/lib/db';
import { preferenciasPadrao, preferenciasProfessor } from '@/lib/preferencias-professor';

function responder(dados: object, status = 200) {
    return NextResponse.json(dados, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

export async function GET() {
    const sessao = await lerSessaoAdmin();
    if (sessao?.role !== 'professor') return responder({ error: 'Acesso reservado ao professor.' }, 403);
    try {
        const [conta] = await sql`SELECT preferencias_notificacoes FROM admins_sistema
            WHERE id = ${sessao.id} AND role = 'professor' AND ativo IS TRUE`;
        if (!conta) return responder({ error: 'Perfil indisponível.' }, 403);
        return responder({ preferencias: { ...preferenciasPadrao, ...conta.preferencias_notificacoes } });
    } catch {
        return responder({ error: 'Não foi possível consultar as preferências.' }, 503);
    }
}

export async function PATCH(req: NextRequest) {
    if (req.headers.get('origin') !== req.nextUrl.origin) return responder({ error: 'Origem inválida.' }, 403);
    const sessao = await lerSessaoAdmin();
    if (sessao?.role !== 'professor') return responder({ error: 'Acesso reservado ao professor.' }, 403);
    const dados = await req.json().catch(() => null);
    if (typeof dados?.chave !== 'string' || !Object.hasOwn(preferenciasProfessor, dados.chave) || typeof dados?.ativo !== 'boolean') {
        return responder({ error: 'Preferência inválida.' }, 400);
    }

    try {
        const [conta] = await sql`UPDATE admins_sistema
            SET preferencias_notificacoes = preferencias_notificacoes || jsonb_build_object(${dados.chave}::text, ${dados.ativo}::boolean)
            WHERE id = ${sessao.id} AND role = 'professor' AND ativo IS TRUE
            RETURNING preferencias_notificacoes`;
        if (!conta) return responder({ error: 'Perfil indisponível.' }, 403);
        return responder({ preferencias: { ...preferenciasPadrao, ...conta.preferencias_notificacoes } });
    } catch {
        return responder({ error: 'Não foi possível salvar a preferência.' }, 503);
    }
}
