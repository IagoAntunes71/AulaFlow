ALTER TABLE alunos ADD COLUMN IF NOT EXISTS unidade_preferencial_id integer REFERENCES unidades(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS responsavel_cpf text NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS responsavel_parentesco text NOT NULL DEFAULT '';
