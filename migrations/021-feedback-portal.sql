BEGIN;
ALTER TABLE agendamentos ADD COLUMN IF NOT EXISTS feedback_professor text;
CREATE TABLE r4_avisos_feedback (
    aula_id bigint PRIMARY KEY,
    criado_em timestamptz NOT NULL DEFAULT now(),
    lido_em timestamptz,
    excluido_em timestamptz
);
CREATE FUNCTION r4_publicar_aviso_feedback() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.excluido_em IS NULL AND nullif(btrim(NEW.feedback_professor),'') IS NOT NULL
      AND (TG_OP = 'INSERT' OR nullif(btrim(OLD.feedback_professor),'') IS DISTINCT FROM btrim(NEW.feedback_professor)) THEN
        INSERT INTO r4_avisos_feedback(aula_id) VALUES (NEW.id)
        ON CONFLICT (aula_id) DO UPDATE SET criado_em=now(), lido_em=NULL, excluido_em=NULL;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER r4_publicar_aviso_feedback AFTER INSERT OR UPDATE OF feedback_professor ON agendamentos
FOR EACH ROW EXECUTE FUNCTION r4_publicar_aviso_feedback();
COMMIT;
