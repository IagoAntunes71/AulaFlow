import { sql } from '@/lib/db';
import { lerSessaoAdmin } from '@/lib/admin-auth';
import { contaPushAluno } from '@/lib/pushAluno';
import { avisoIdValido, storageAviso } from '@/lib/imagem-aviso-coordenacao';

export async function GET(req: Request) {
    const id = new URL(req.url).searchParams.get('id') ?? '';
    if (!avisoIdValido.test(id)) return new Response(null, { status: 404 });
    const [sessao, conta] = await Promise.all([lerSessaoAdmin(), contaPushAluno()]);
    const professor = sessao?.role === 'professor' ? sessao.id : null;
    if (!conta && !professor) return new Response(null, { status: 401 });

    const [aviso] = await sql`SELECT a.id FROM r4_avisos_coordenacao a WHERE a.id = ${id}::uuid
        AND to_jsonb(a)->>'imagem' = 'true'
        AND ((${conta}::int IS NOT NULL AND (a.publico = 'portal' OR (a.publico = 'especificos' AND ${conta}::int = ANY(a.contas_alunos))))
            OR (${professor}::int IS NOT NULL AND (a.publico = 'professores' OR (a.publico = 'especificos' AND ${professor}::int = ANY(a.contas_professores)))))`;
    if (!aviso) return new Response(null, { status: 404 });
    try {
        const imagem = await storageAviso(id, 'GET');
        if (!imagem.ok) return new Response(null, { status: imagem.status === 404 ? 404 : 502 });
        return new Response(imagem.body, {
            headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
        });
    } catch {
        return new Response(null, { status: 503 });
    }
}
