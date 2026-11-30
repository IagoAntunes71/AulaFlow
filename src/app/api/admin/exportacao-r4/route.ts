import { lerSessaoAdmin } from '@/lib/admin-auth';
import { sql } from '@/lib/db';
import { ARQUIVOS_R4, gerarCsvR4 } from '@/lib/exportacao-r4';

const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };

export async function GET(req: Request) {
    const sessao = await lerSessaoAdmin();
    if (sessao?.role !== 'admin') {
        return Response.json({ error: 'Acesso restrito a administradores.' }, { status: 403, headers });
    }
    const tipo = new URL(req.url).searchParams.get('tipo') || '';
    if (!Object.hasOwn(ARQUIVOS_R4, tipo)) {
        return Response.json({ error: 'Escolha um arquivo válido.' }, { status: 400, headers });
    }
    const { tabela, colunas } = ARQUIVOS_R4[tipo as keyof typeof ARQUIVOS_R4];
    const campos = colunas.split(',');
    const ordem = tipo === 'itens' ? '1, 2' : '1';

    try {
        if (sessao.id !== 0) {
            const [admin] = await sql`SELECT id FROM admins_sistema WHERE id = ${sessao.id} AND role = 'admin' AND ativo IS TRUE`;
            if (!admin) return Response.json({ error: 'Acesso restrito a administradores.' }, { status: 403, headers });
        }

        const esquema = await sql`SELECT column_name FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = ${tabela}`;
        const disponiveis = new Set(esquema.map((item) => item.column_name));
        if (!disponiveis.size) {
            const tabelaOpcional = ['anexos', 'historico', 'contatos'].includes(tipo);
            if (!tabelaOpcional) throw new Error('Tabela da exportação indisponível.');
        }
        // Os identificadores vêm do catálogo fixo. Campos opcionais ausentes saem vazios.
        const selecao = campos.map((campo) => disponiveis.has(campo)
            ? (campo.endsWith('_em') || campo === 'nascimento' || campo === 'data' ? `r."${campo}"::text AS "${campo}"` : `r."${campo}"`)
            : `NULL AS "${campo}"`).join(', ');
        const linhas = disponiveis.size
            ? await sql.query(`SELECT ${selecao} FROM public."${tabela}" r ORDER BY ${ordem}`)
            : [];
        return new Response(gerarCsvR4(campos, linhas), {
            headers: {
                ...headers,
                'Content-Type': 'text/csv; charset=utf-8',
                'Content-Disposition': `attachment; filename="r4-${tipo}.csv"`,
            },
        });
    } catch (error) {
        console.error('Falha na exportação administrativa R4', tipo, (error as { code?: string })?.code);
        return Response.json({ error: 'A exportação falhou. Confira se as migrações e o cadastro estão inicializados.' },
            { status: 503, headers });
    }
}
