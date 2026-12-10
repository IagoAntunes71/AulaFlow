BEGIN;
ALTER TABLE professores
    ADD COLUMN IF NOT EXISTS portal_disponivel boolean NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS ficha_r4 jsonb NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS repasses_r4 jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS r4_agenda_repasse_dia_idx
    ON agendamentos (data, professor_id, id) WHERE excluido_em IS NULL;

CREATE OR REPLACE FUNCTION r4_duracao_repasse(a agendamentos)
RETURNS integer LANGUAGE sql IMMUTABLE AS $$
    SELECT coalesce(nullif(extract(epoch FROM (a.hora_fim - coalesce(a.hora_inicio, a.horario))) / 60, 0)::int,
        a.duracao_minutos, 100)
$$;

CREATE OR REPLACE FUNCTION r4_modalidade_repasse(a agendamentos, p professores)
RETURNS text LANGUAGE sql STABLE AS $$
    SELECT (CASE WHEN r4_duracao_repasse(a) >= 100 THEN '100' ELSE '50' END) ||
        CASE WHEN a.excluido_em IS NULL
            AND coalesce(a.status, 'confirmado') IN ('agendado','confirmado','pendente','reservado','realizado','concluido')
            AND EXISTS (
                SELECT 1 FROM agendamentos anterior
                JOIN professores outro ON outro.id = anterior.professor_id
                WHERE anterior.data = a.data AND anterior.id < a.id AND anterior.excluido_em IS NULL
                    AND (outro.id = p.id OR nullif(trim(outro.grupo_professor), '') = nullif(trim(p.grupo_professor), ''))
                    AND coalesce(anterior.status, 'confirmado') IN ('agendado','confirmado','pendente','reservado','realizado','concluido')
                    AND anterior.data + coalesce(anterior.hora_inicio, anterior.horario)
                        < a.data + coalesce(a.hora_inicio, a.horario) + make_interval(mins => r4_duracao_repasse(a))
                    AND a.data + coalesce(a.hora_inicio, a.horario)
                        < anterior.data + coalesce(anterior.hora_inicio, anterior.horario) + make_interval(mins => r4_duracao_repasse(anterior))
            ) THEN ' X' ELSE '' END
$$;

CREATE OR REPLACE FUNCTION r4_repasse_centavos(a agendamentos, p professores)
RETURNS integer LANGUAGE sql STABLE AS $$
    SELECT coalesce(
        (p.repasses_r4 -> lower(trim(regexp_replace(a.materia, '[[:space:]]+(50|100)([[:space:]]*(min\.?|[''’])?)?([[:space:]]+X)?$', '', 'i'))) ->> modalidade)::int,
        CASE modalidade WHEN '100 X' THEN 4000 WHEN '50 X' THEN 2000
            WHEN '100' THEN 6000 ELSE 3000 END
    )
    FROM r4_modalidade_repasse(a, p) modalidade
$$;
COMMIT;
