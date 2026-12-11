BEGIN;

CREATE OR REPLACE FUNCTION r4_valor_aula_centavos(duracao integer)
RETURNS integer LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE WHEN duracao >= 50 AND duracao % 50 = 0 THEN
        (duracao / 100) * 20000 + ((duracao % 100) / 50) * 10000
        WHEN duracao >= 100 THEN 20000
        ELSE 10000
    END
$$;

CREATE OR REPLACE FUNCTION r4_repasse_centavos(a agendamentos, p professores)
RETURNS integer LANGUAGE sql STABLE AS $$
    WITH aula AS (
        SELECT r4_duracao_repasse(a) AS duracao,
            r4_modalidade_repasse(a, p) AS modalidade,
            p.repasses_r4 -> lower(trim(regexp_replace(a.materia, '[[:space:]]+(50|100)([[:space:]]*(min\.?|['''])?)?([[:space:]]+X)?$', '', 'i'))) AS tarifas
    ), blocos AS (
        SELECT *,
            CASE WHEN modalidade LIKE '% X' THEN ' X' ELSE '' END AS sufixo
        FROM aula
    )
    SELECT CASE WHEN duracao >= 50 AND duracao % 50 = 0 THEN
        (duracao / 100) * coalesce((tarifas ->> ('100' || sufixo))::int, CASE WHEN sufixo = ' X' THEN 4000 ELSE 6000 END)
        + ((duracao % 100) / 50) * coalesce((tarifas ->> ('50' || sufixo))::int, CASE WHEN sufixo = ' X' THEN 2000 ELSE 3000 END)
        ELSE coalesce((tarifas ->> modalidade)::int,
            CASE modalidade WHEN '100 X' THEN 4000 WHEN '50 X' THEN 2000 WHEN '100' THEN 6000 ELSE 3000 END)
    END
    FROM blocos
$$;

COMMIT;
