BEGIN;
ALTER TABLE r4_pix_pacotes ADD COLUMN notificacao_excluida_em timestamptz;
CREATE TABLE r4_notificacoes_professor (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    conta_id integer NOT NULL REFERENCES admins_sistema(id) ON DELETE CASCADE,
    tipo text NOT NULL,
    descricao text NOT NULL,
    criada_em timestamptz NOT NULL DEFAULT now(),
    lida_em timestamptz
);
CREATE INDEX ON r4_notificacoes_professor (conta_id, criada_em DESC);

CREATE FUNCTION r4_notificar_status_professor() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.status IS DISTINCT FROM OLD.status AND NEW.excluido_em IS NULL
        AND NEW.status IN ('confirmado','cancelado','desmarcado','desmarcado_sem_cobranca','desmarcado_com_cobranca') THEN
        INSERT INTO r4_notificacoes_professor(conta_id,tipo,descricao)
        SELECT c.id, CASE WHEN NEW.status='confirmado' THEN 'confirmada' ELSE 'desmarcada' END,
            concat_ws(' · ', nullif(NEW.aluno_nome,''), NEW.materia, to_char(NEW.data,'DD/MM/YYYY'),
                concat_ws(' às ',to_char(coalesce(NEW.hora_inicio,NEW.horario),'HH24:MI'),to_char(NEW.hora_fim,'HH24:MI')))
        FROM admins_sistema c JOIN professores p ON p.id=c.professor_id
        JOIN professores aula ON aula.id=NEW.professor_id
        WHERE c.ativo IS TRUE AND c.role='professor'
          AND (p.id=aula.id OR nullif(p.grupo_professor,'')=nullif(aula.grupo_professor,''));
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER r4_notificar_status_professor AFTER UPDATE OF status ON agendamentos
FOR EACH ROW EXECUTE FUNCTION r4_notificar_status_professor();
CREATE FUNCTION r4_espelhar_push_professor() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.tipo IN ('marcada','chegada') THEN
        INSERT INTO r4_notificacoes_professor(conta_id,tipo,descricao,criada_em)
        SELECT c.id, NEW.tipo, CASE NEW.tipo WHEN 'chegada' THEN 'Sua primeira aula começa em breve. Confira sua agenda.'
            ELSE 'Uma aula foi marcada. Confira sua agenda.' END, NEW.criado_em
        FROM admins_sistema c JOIN professores p ON p.id=c.professor_id
        JOIN professores alvo ON alvo.id=NEW.professor_id
        WHERE c.ativo IS TRUE AND c.role='professor'
          AND (p.id=alvo.id OR nullif(p.grupo_professor,'')=nullif(alvo.grupo_professor,''));
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER r4_espelhar_push_professor AFTER INSERT ON r4_push_avisos
FOR EACH ROW EXECUTE FUNCTION r4_espelhar_push_professor();
COMMIT;
