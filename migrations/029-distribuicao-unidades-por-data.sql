BEGIN;

CREATE TABLE IF NOT EXISTS r4_distribuicao_unidades (
    professor_id integer NOT NULL REFERENCES professores(id) ON DELETE CASCADE,
    data date NOT NULL,
    unidade_id integer NOT NULL REFERENCES unidades(id) ON DELETE RESTRICT,
    PRIMARY KEY (data, professor_id)
);

CREATE OR REPLACE FUNCTION r4_unidade_professor_no_dia(professor integer, unidade_padrao integer, dia date)
RETURNS integer LANGUAGE sql STABLE AS $$
    SELECT coalesce((
        SELECT d.unidade_id FROM r4_distribuicao_unidades d
        JOIN unidades u ON u.id = d.unidade_id AND u.ativa
        WHERE d.professor_id = professor AND d.data = dia
    ), unidade_padrao)
$$;

COMMIT;
