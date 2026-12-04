import { sql } from './db';
import { gerarVariantesTelefone } from './cliente-helpers';

let preparo: Promise<unknown> | undefined;

export function prepararCadastroAlunoR4() {
    preparo ??= sql.transaction([
        sql`SELECT pg_advisory_xact_lock(840420)`,
        sql`ALTER TABLE alunos ADD COLUMN IF NOT EXISTS contato_importado text NOT NULL DEFAULT '',
            ADD COLUMN IF NOT EXISTS nascimento date,
            ADD COLUMN IF NOT EXISTS sexo text NOT NULL DEFAULT '',
            ADD COLUMN IF NOT EXISTS cpf text NOT NULL DEFAULT '',
            ADD COLUMN IF NOT EXISTS email text NOT NULL DEFAULT '',
            ADD COLUMN IF NOT EXISTS endereco text NOT NULL DEFAULT '',
            ADD COLUMN IF NOT EXISTS responsavel_consolidado boolean NOT NULL DEFAULT false,
            ADD COLUMN IF NOT EXISTS responsavel_observacoes text NOT NULL DEFAULT '',
            ADD COLUMN IF NOT EXISTS foto_ficha text NOT NULL DEFAULT ''`,
        sql`CREATE TABLE IF NOT EXISTS r4_contatos_aluno (
            id serial PRIMARY KEY, aluno_id integer NOT NULL REFERENCES alunos(id) ON DELETE CASCADE,
            nome text NOT NULL, parentesco text NOT NULL DEFAULT '', telefone text NOT NULL DEFAULT '',
            email text NOT NULL DEFAULT '', cpf text NOT NULL DEFAULT '', observacoes text NOT NULL DEFAULT ''
        )`,
        sql`ALTER TABLE r4_contatos_aluno ADD COLUMN IF NOT EXISTS endereco text NOT NULL DEFAULT ''`,
        sql`CREATE INDEX IF NOT EXISTS r4_contatos_aluno_por_aluno ON r4_contatos_aluno(aluno_id)`,
    ]).catch((erro) => { preparo = undefined; throw erro; });
    return preparo;
}

export async function alunoJaCadastradoNoTelefone(nome: string, telefone: string) {
    await prepararCadastroAlunoR4();
    const [aluno] = await sql`
        SELECT id FROM alunos
        WHERE lower(regexp_replace(trim(nome_aluno), '[[:space:]]+', ' ', 'g')) = ${nome.trim().replace(/\s+/g, ' ').toLowerCase()}
          AND regexp_replace(regexp_replace(coalesce(nullif(CASE WHEN responsavel_id IS NULL THEN contato_importado ELSE telefone END,''),telefone,''), '[^0-9]', '', 'g'),
              '^55(?=[0-9]{10,11}$)', '') = ANY(${gerarVariantesTelefone(telefone)}::text[])
        LIMIT 1`;
    return Boolean(aluno);
}

export async function temFichasPendentes(telefone: string) {
    await prepararCadastroAlunoR4();
    const [ficha] = await sql`
        SELECT id FROM alunos WHERE ativo AND responsavel_id IS NULL
          AND regexp_replace(regexp_replace(coalesce(nullif(contato_importado,''), telefone, ''), '[^0-9]', '', 'g'),
              '^55(?=[0-9]{10,11}$)', '') = ANY(${gerarVariantesTelefone(telefone)}::text[])
        LIMIT 1`;
    return Boolean(ficha);
}

export async function listarFichasPendentes(telefone: string) {
    await prepararCadastroAlunoR4();
    return sql`
        SELECT id, nome_aluno, colegio_nome, serie FROM alunos
        WHERE ativo AND responsavel_id IS NULL
          AND regexp_replace(regexp_replace(coalesce(nullif(contato_importado,''), telefone, ''), '[^0-9]', '', 'g'),
              '^55(?=[0-9]{10,11}$)', '') = ANY(${gerarVariantesTelefone(telefone)}::text[])
        ORDER BY nome_aluno, id`;
}

export async function vincularFichasPendentes(telefone: string, ids: number[]) {
    await prepararCadastroAlunoR4();
    return sql`
        WITH contas AS (
            SELECT id, telefone, telefone_formatado, nome FROM responsaveis
            WHERE regexp_replace(regexp_replace(telefone, '[^0-9]', '', 'g'), '^55(?=[0-9]{10,11}$)', '')
                = ANY(${gerarVariantesTelefone(telefone)}::text[])
              AND NOT coalesce(conflito_migracao, false)
        ), conta AS (
            SELECT r.* FROM responsaveis r JOIN contas c ON c.id = r.id
            WHERE (SELECT count(*) FROM contas) = 1 AND nullif(trim(r.pin_hash),'') IS NOT NULL
            FOR UPDATE OF r
        ), selecionados AS MATERIALIZED (
            SELECT a.id, a.responsavel_nome FROM alunos a
            WHERE a.ativo AND a.responsavel_id IS NULL AND a.id = ANY(${ids}::int[])
            AND regexp_replace(regexp_replace(coalesce(nullif(a.contato_importado,''), a.telefone, ''), '[^0-9]', '', 'g'),
                '^55(?=[0-9]{10,11}$)', '') = ANY(${gerarVariantesTelefone(telefone)}::text[])
            ORDER BY a.id FOR UPDATE OF a
        ), identidade AS (
            UPDATE responsaveis r SET nome = coalesce(
                (SELECT nullif(trim(s.responsavel_nome),'') FROM selecionados s
                 WHERE nullif(trim(s.responsavel_nome),'') IS NOT NULL
                 ORDER BY array_position(${ids}::int[], s.id) LIMIT 1), r.nome)
            FROM conta c WHERE r.id = c.id AND EXISTS (SELECT 1 FROM selecionados)
                AND NOT EXISTS (SELECT 1 FROM alunos a WHERE a.responsavel_id = c.id)
            RETURNING r.id
        )
        UPDATE alunos a SET responsavel_id = conta.id
        FROM conta CROSS JOIN selecionados s WHERE a.id = s.id
        RETURNING a.id, a.nome_aluno`;
}
