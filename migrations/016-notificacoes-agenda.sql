BEGIN;
CREATE TABLE r4_notificacoes_agenda (
    aula_id bigint PRIMARY KEY,
    responsavel_id integer NOT NULL REFERENCES responsaveis(id) ON DELETE CASCADE,
    descricao text NOT NULL,
    criada_em timestamptz NOT NULL DEFAULT now(),
    lida_em timestamptz
);
CREATE INDEX r4_notificacoes_agenda_familia ON r4_notificacoes_agenda(responsavel_id, criada_em DESC);
CREATE FUNCTION r4_notificar_agendamento_portal() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF right(current_setting('r4.ator_agenda',true), length(' · Portal do Aluno')) = ' · Portal do Aluno' THEN
        INSERT INTO r4_notificacoes_agenda(aula_id,responsavel_id,descricao)
        SELECT NEW.id, a.responsavel_id, concat_ws(' · ', a.nome_aluno, NEW.materia, u.nome,
            to_char(NEW.data,'DD/MM/YYYY'), to_char(coalesce(NEW.hora_inicio,NEW.horario),'HH24:MI') ||
              coalesce(' às ' || to_char(NEW.hora_fim,'HH24:MI'),''))
        FROM alunos a LEFT JOIN unidades u ON u.id=NEW.unidade_id
        WHERE a.id=NEW.aluno_id AND a.responsavel_id IS NOT NULL
        ON CONFLICT (aula_id) DO NOTHING;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER r4_notificar_agendamento_portal AFTER INSERT ON agendamentos
FOR EACH ROW EXECUTE FUNCTION r4_notificar_agendamento_portal();
COMMIT;
