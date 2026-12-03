BEGIN;
CREATE TABLE IF NOT EXISTS r4_alunos_inativacoes (
    aluno_id integer NOT NULL REFERENCES alunos(id) ON DELETE CASCADE,
    ocorrido_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS r4_alunos_inativacoes_periodo ON r4_alunos_inativacoes (ocorrido_em);
CREATE OR REPLACE FUNCTION r4_registrar_inativacao_aluno() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF OLD.ativo IS DISTINCT FROM false AND NEW.ativo IS FALSE THEN
        INSERT INTO r4_alunos_inativacoes (aluno_id) VALUES (NEW.id);
    END IF;
    RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS r4_inativacao_aluno ON alunos;
CREATE TRIGGER r4_inativacao_aluno AFTER UPDATE OF ativo ON alunos
FOR EACH ROW EXECUTE FUNCTION r4_registrar_inativacao_aluno();
COMMIT;
