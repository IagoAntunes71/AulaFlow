BEGIN;
CREATE TABLE r4_push_aluno_dispositivos (
 endpoint text PRIMARY KEY, responsavel_id integer NOT NULL REFERENCES responsaveis(id) ON DELETE CASCADE,
 p256dh text NOT NULL, auth text NOT NULL, preferencias jsonb NOT NULL
);
CREATE INDEX ON r4_push_aluno_dispositivos(responsavel_id);
CREATE TABLE r4_avisos_coordenacao (
 id uuid PRIMARY KEY, titulo text NOT NULL, mensagem text NOT NULL, operador text NOT NULL,
 criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE r4_avisos_coordenacao_lidos (
 responsavel_id integer REFERENCES responsaveis(id) ON DELETE CASCADE, aviso_id uuid REFERENCES r4_avisos_coordenacao(id) ON DELETE CASCADE,
 PRIMARY KEY(responsavel_id,aviso_id)
);
CREATE TABLE r4_push_aluno_fila (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, chave text NOT NULL UNIQUE,
 responsavel_id integer REFERENCES responsaveis(id) ON DELETE CASCADE, tipo text NOT NULL,
 titulo text NOT NULL, mensagem text NOT NULL, criado_em timestamptz NOT NULL DEFAULT now(),
 tentar_em timestamptz NOT NULL DEFAULT now(), tentativas integer NOT NULL DEFAULT 0, concluido boolean NOT NULL DEFAULT false
);
CREATE INDEX ON r4_push_aluno_fila(tentar_em,id) WHERE NOT concluido;
CREATE FUNCTION r4_enfileirar_push_aluno() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE conta integer;
BEGIN
 CASE TG_TABLE_NAME
 WHEN 'agendamentos' THEN
   IF OLD.status IS NOT DISTINCT FROM NEW.status OR NEW.status IS DISTINCT FROM 'confirmado'
      OR coalesce(NEW.resposta_whatsapp_hash,OLD.resposta_whatsapp_hash) IS NULL OR NEW.excluido_em IS NOT NULL
      OR coalesce(current_setting('r4.ator_agenda',true),'') LIKE '% · Portal do Aluno' THEN RETURN NEW; END IF;
   SELECT responsavel_id INTO conta FROM alunos WHERE id=NEW.aluno_id;
   IF conta IS NOT NULL THEN
     INSERT INTO r4_push_aluno_fila(chave,responsavel_id,tipo,titulo,mensagem)
     VALUES ('confirmacao:'||NEW.id||':'||md5(coalesce(NEW.resposta_whatsapp_hash,OLD.resposta_whatsapp_hash)),conta,'confirmacao','Aula confirmada','Confira o horário e os detalhes na Agenda.')
     ON CONFLICT(chave) DO NOTHING;
   END IF;
 WHEN 'r4_avisos_feedback' THEN
   IF TG_OP='UPDATE' AND NEW.criado_em IS NOT DISTINCT FROM OLD.criado_em THEN RETURN NEW; END IF;
   SELECT f.responsavel_id INTO conta FROM agendamentos a JOIN alunos f ON f.id=a.aluno_id WHERE a.id=NEW.aula_id;
   IF conta IS NOT NULL THEN
     INSERT INTO r4_push_aluno_fila(chave,responsavel_id,tipo,titulo,mensagem)
     VALUES ('feedback:'||NEW.aula_id||':'||extract(epoch FROM NEW.criado_em),conta,'feedback','Feedback disponível','Veja o registro do professor no Portal do Aluno.')
     ON CONFLICT(chave) DO NOTHING;
   END IF;
 WHEN 'r4_pix_pacotes' THEN
   IF OLD.pago_em IS NOT NULL OR NEW.pago_em IS NULL THEN RETURN NEW; END IF;
   INSERT INTO r4_push_aluno_fila(chave,responsavel_id,tipo,titulo,mensagem)
   VALUES ('pix:'||NEW.txid,NEW.responsavel_id,'credito','Crédito aprovado','Confira os créditos na Carteira.');
 WHEN 'r4_pacotes_atendimento' THEN
   INSERT INTO r4_push_aluno_fila(chave,responsavel_id,tipo,titulo,mensagem)
   VALUES ('pacote:'||NEW.id,NEW.responsavel_id,'credito','Crédito aprovado','Confira os créditos na Carteira.');
 WHEN 'r4_avisos_coordenacao' THEN
   INSERT INTO r4_push_aluno_fila(chave,tipo,titulo,mensagem)
   VALUES ('coordenacao:'||NEW.id,'coordenacao',NEW.titulo,left(NEW.mensagem,250));
 END CASE;
 RETURN NEW;
END;
$$;
CREATE TRIGGER r4_push_aluno_confirmacao AFTER UPDATE OF status ON agendamentos FOR EACH ROW EXECUTE FUNCTION r4_enfileirar_push_aluno();
CREATE TRIGGER r4_push_aluno_feedback AFTER INSERT OR UPDATE OF criado_em ON r4_avisos_feedback FOR EACH ROW EXECUTE FUNCTION r4_enfileirar_push_aluno();
CREATE TRIGGER r4_push_aluno_pix AFTER UPDATE OF pago_em ON r4_pix_pacotes FOR EACH ROW EXECUTE FUNCTION r4_enfileirar_push_aluno();
CREATE TRIGGER r4_push_aluno_pacote AFTER INSERT ON r4_pacotes_atendimento FOR EACH ROW EXECUTE FUNCTION r4_enfileirar_push_aluno();
CREATE TRIGGER r4_push_aluno_coordenacao AFTER INSERT ON r4_avisos_coordenacao FOR EACH ROW EXECUTE FUNCTION r4_enfileirar_push_aluno();
COMMIT;
