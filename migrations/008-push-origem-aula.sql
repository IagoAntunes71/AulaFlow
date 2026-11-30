BEGIN;

CREATE OR REPLACE FUNCTION r4_push_evento_agenda() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    hoje date := (now() AT TIME ZONE 'America/Bahia')::date;
    grupo text;
BEGIN
    IF NEW.professor_id IS NULL OR NEW.data IS NULL OR NEW.data NOT BETWEEN hoje AND hoje + 1
        OR NEW.excluido_em IS NOT NULL
        OR coalesce(NEW.status, '') NOT IN ('agendado','confirmado','reservado','pendente') THEN
        RETURN NULL;
    END IF;

    SELECT coalesce('grupo:' || nullif(grupo_professor, ''), 'id:' || NEW.professor_id)
    INTO grupo FROM professores WHERE id = NEW.professor_id;

    INSERT INTO r4_push_avisos(professor_id, tipo, deduplicacao, aulas_hoje, aulas_amanha)
    VALUES (NEW.professor_id, 'marcada',
        'criacao-aula:' || txid_current() || ':' || coalesce(grupo, 'id:' || NEW.professor_id),
        (NEW.data = hoje)::int, (NEW.data = hoje + 1)::int)
    ON CONFLICT (deduplicacao) DO UPDATE SET
        aulas_hoje = r4_push_avisos.aulas_hoje + excluded.aulas_hoje,
        aulas_amanha = r4_push_avisos.aulas_amanha + excluded.aulas_amanha;
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS r4_push_evento_agenda ON agendamentos;
CREATE TRIGGER r4_push_evento_agenda AFTER INSERT ON agendamentos
FOR EACH ROW EXECUTE FUNCTION r4_push_evento_agenda();

CREATE OR REPLACE FUNCTION r4_push_mudanca_aula() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF current_setting('r4.cancelamento_datacrazy', true) = 'true'
        AND OLD.professor_id IS NOT NULL AND OLD.excluido_em IS NULL AND NEW.excluido_em IS NULL
        AND OLD.status IN ('agendado','confirmado')
        AND NEW.status IN ('desmarcado_com_cobranca','desmarcado_sem_cobranca') THEN
        INSERT INTO r4_push_avisos (professor_id,tipo,deduplicacao,agendamento_id,agenda_versao)
        VALUES (OLD.professor_id,'cancelada','cancelamento-datacrazy:' || NEW.id || ':' || txid_current(),
            NEW.id,NEW.versao_whatsapp)
        ON CONFLICT (deduplicacao) DO NOTHING;
    END IF;
    RETURN NULL;
END;
$$;

-- Avisos antigos não registram a origem da alteração.
UPDATE r4_push_avisos SET concluido_em = now()
WHERE concluido_em IS NULL AND tipo IN ('marcada','remarcada','cancelada')
    AND coalesce(deduplicacao, '') NOT LIKE 'criacao-aula:%'
    AND coalesce(deduplicacao, '') NOT LIKE 'cancelamento-datacrazy:%';

COMMIT;
