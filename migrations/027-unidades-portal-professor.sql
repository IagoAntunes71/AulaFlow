BEGIN;

ALTER TABLE professores ADD COLUMN IF NOT EXISTS unidades_portal_r4 integer[];

CREATE OR REPLACE VIEW r4_professores_portal AS
SELECT DISTINCT ON (
    coalesce(nullif(trim(p.grupo_professor), ''), 'id:' || p.id::text), u.id
)
    p.id, p.nome, p.grupo_professor, u.id AS unidade_id, p.materias,
    p.materias_series, p.manha_ativo, p.manha_inicio, p.manha_fim,
    p.hora_inicio, p.hora_fim, p.ativo, u.unidade_presencial_id,
    p.unidades_portal_r4 IS NULL AS portal_legado
FROM professores p
JOIN unidades u ON u.ativa AND (
    CASE WHEN p.unidades_portal_r4 IS NOT NULL THEN u.id = ANY(p.unidades_portal_r4)
        ELSE p.portal_disponivel AND u.id = p.unidade_id END
)
WHERE p.ativo
ORDER BY coalesce(nullif(trim(p.grupo_professor), ''), 'id:' || p.id::text), u.id,
    (p.unidade_id = u.id) DESC, p.id;

COMMIT;
