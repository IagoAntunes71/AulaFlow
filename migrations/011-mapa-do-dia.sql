BEGIN;
ALTER TABLE alunos ADD COLUMN IF NOT EXISTS cor_agenda text
    CHECK (cor_agenda IS NULL OR cor_agenda ~ '^#[0-9a-fA-F]{6}$');

CREATE OR REPLACE FUNCTION r4_conflitos_mapa(professor integer, alunos integer[], datas date[],
    inicio time, fim time, verificar_professor boolean, ignorar bigint DEFAULT 0)
RETURNS TABLE(data text, motivo text) LANGUAGE sql STABLE AS $$
    WITH alvo AS (SELECT p.id, p.grupo_professor FROM professores p WHERE p.id = professor)
    SELECT to_char(a.data, 'YYYY-MM-DD'),
        CASE WHEN a.aluno_id = ANY(alunos) THEN 'Aluno com aula' ELSE 'Professor com aula' END
    FROM agendamentos a LEFT JOIN professores p ON p.id = a.professor_id CROSS JOIN alvo
    WHERE (a.aluno_id = ANY(alunos) OR (verificar_professor AND
        (p.id = alvo.id OR nullif(p.grupo_professor,'') = nullif(alvo.grupo_professor,''))))
      AND a.id <> ignorar AND a.excluido_em IS NULL AND a.data = ANY(datas)
      AND coalesce(a.status,'confirmado') IN ('agendado','confirmado','realizado','concluido','reservado','pendente')
      AND coalesce(a.hora_inicio,a.horario) < fim
      AND coalesce(a.hora_fim, coalesce(a.hora_inicio,a.horario) + make_interval(mins => coalesce(a.duracao_minutos,100))) > inicio
    UNION
    SELECT to_char(b.data, 'YYYY-MM-DD'), 'Professor com bloqueio'
    FROM r4_bloqueios_agenda b JOIN professores p ON p.id = b.professor_id CROSS JOIN alvo
    WHERE (p.id = alvo.id OR nullif(p.grupo_professor,'') = nullif(alvo.grupo_professor,''))
      AND b.data = ANY(datas) AND b.hora_inicio < fim AND b.hora_fim > inicio;
$$;

CREATE OR REPLACE FUNCTION r4_validar_datas_mapa(professor integer, alunos integer[], datas date[],
    inicio time, fim time, verificar_professor boolean)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE conflitos jsonb;
BEGIN
    SELECT jsonb_agg(to_jsonb(c) ORDER BY c.data,c.motivo) INTO conflitos
    FROM r4_conflitos_mapa(professor, alunos, datas, inicio, fim, verificar_professor) c;
    IF conflitos IS NOT NULL THEN
        RAISE EXCEPTION USING MESSAGE = 'R4_CONFLITO_MAPA', DETAIL = conflitos::text;
    END IF;
END;
$$;
COMMIT;
