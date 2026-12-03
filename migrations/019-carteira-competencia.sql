BEGIN;
CREATE FUNCTION r4_mes_carteira(dia date) RETURNS date LANGUAGE sql IMMUTABLE AS $$
 SELECT dia - (extract(day FROM dia)::int - 1)
$$;
CREATE FUNCTION r4_mes_atual_carteira() RETURNS date LANGUAGE sql STABLE AS $$
 SELECT r4_mes_carteira((now() AT TIME ZONE 'America/Bahia')::date)
$$;
ALTER TABLE r4_creditos_movimentos ADD COLUMN competencia date NOT NULL DEFAULT r4_mes_atual_carteira();
ALTER TABLE r4_pix_pacotes ADD COLUMN competencia date NOT NULL DEFAULT r4_mes_atual_carteira();
ALTER TABLE r4_creditos_movimentos ADD CHECK (competencia = r4_mes_carteira(competencia));
ALTER TABLE r4_pix_pacotes ADD CHECK (competencia = r4_mes_carteira(competencia));
CREATE INDEX ON r4_creditos_movimentos(responsavel_id, competencia);
CREATE FUNCTION r4_saldo_familia(conta integer, mes date) RETURNS bigint LANGUAGE sql AS $$
 SELECT coalesce(sum(delta),0) FROM r4_creditos_movimentos
 WHERE responsavel_id=conta AND competencia=r4_mes_carteira(mes)
$$;
CREATE FUNCTION r4_saldo_aluno(aluno integer, mes date) RETURNS bigint LANGUAGE sql AS $$
 SELECT CASE WHEN a.responsavel_id IS NOT NULL THEN r4_saldo_familia(a.responsavel_id,mes)
 ELSE (SELECT coalesce(sum(delta),0) FROM r4_creditos_movimentos m
 WHERE m.aluno_id=a.id AND m.responsavel_id IS NULL AND m.competencia=r4_mes_carteira(mes)) END
 FROM alunos a WHERE a.id=aluno
$$;
CREATE OR REPLACE FUNCTION r4_saldo_familia(conta integer) RETURNS bigint LANGUAGE sql AS $$
 SELECT r4_saldo_familia(conta,r4_mes_atual_carteira())
$$;
CREATE OR REPLACE FUNCTION r4_saldo_aluno(aluno integer) RETURNS bigint LANGUAGE sql AS $$
 SELECT r4_saldo_aluno(aluno,r4_mes_atual_carteira())
$$;
CREATE FUNCTION r4_competencia_movimento() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE mes date;
BEGIN
 IF NEW.aula_id IS NOT NULL THEN
   IF NEW.tipo <> 'compromisso' THEN
     SELECT m.competencia INTO mes FROM r4_creditos_movimentos m
      WHERE m.aula_id=NEW.aula_id AND m.tipo='compromisso' ORDER BY m.id DESC LIMIT 1;
   END IF;
   IF mes IS NULL THEN SELECT r4_mes_carteira(a.data) INTO mes FROM agendamentos a WHERE a.id=NEW.aula_id; END IF;
   NEW.competencia := coalesce(mes,NEW.competencia);
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER r4_competencia_movimento BEFORE INSERT ON r4_creditos_movimentos
FOR EACH ROW EXECUTE FUNCTION r4_competencia_movimento();

CREATE TABLE r4_pacotes_atendimento (
 id uuid PRIMARY KEY, responsavel_id integer NOT NULL REFERENCES responsaveis(id),
 competencia date NOT NULL CHECK(competencia=r4_mes_carteira(competencia)), aulas integer NOT NULL CHECK(aulas BETWEEN 1 AND 100),
 pago_centavos integer NOT NULL CHECK(pago_centavos>0), forma text NOT NULL, observacao text NOT NULL,
 operador text NOT NULL, criado_em timestamptz NOT NULL DEFAULT now(), lida_em timestamptz, excluida_em timestamptz
);
CREATE INDEX ON r4_pacotes_atendimento(responsavel_id, criado_em DESC);

CREATE OR REPLACE FUNCTION r4_creditos_agenda() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    credito r4_creditos_aula%ROWTYPE;
    ator text := coalesce(nullif(current_setting('r4.ator_agenda',true),''),'Agenda');
    novo_status text := coalesce(NEW.status,'confirmado');
    inicio_valor integer;
    cancelamento_responsavel boolean;
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.aluno_id IS NOT NULL THEN PERFORM r4_travar_carteira(NEW.aluno_id); END IF;
        NEW.modelo_cobranca := coalesce((SELECT modelo_cobranca FROM alunos WHERE id=NEW.aluno_id),'pos_pago');
        -- O Mapa do Dia identifica sua criação direta pela configuração da reserva administrativa.
        IF ator ~ ' · Conta [0-9]+$' AND current_setting('r4.reserva_sem_cobertura',true) IN ('true','false') THEN
            NEW.modelo_cobranca := 'pos_pago';
        END IF;
        -- No portal, use primeiro os créditos da família quando cobrem a aula inteira.
        -- As aulas pós-pagas sem saldo suficiente e o fluxo administrativo mantêm o modelo atual.
        IF right(ator, length(' · Portal do Aluno')) = ' · Portal do Aluno'
           AND NEW.aluno_id IS NOT NULL
           AND EXISTS (SELECT 1 FROM alunos a WHERE a.id = NEW.aluno_id AND a.responsavel_id IS NOT NULL)
           AND r4_saldo_aluno(NEW.aluno_id,NEW.data) >= r4_valor_aula_centavos(coalesce(NEW.duracao_minutos,100)) THEN
            NEW.modelo_cobranca := 'pre_pago';
        END IF;
        IF NEW.modelo_cobranca = 'pre_pago' AND NEW.aluno_id IS NOT NULL AND NOT coalesce(NEW.acompanhamento,false)
           AND novo_status IN ('agendado','confirmado','reservado','pendente') THEN
            inicio_valor := r4_valor_aula_centavos(coalesce(NEW.duracao_minutos,100));
            IF r4_saldo_aluno(NEW.aluno_id,NEW.data) < inicio_valor THEN
                IF coalesce(current_setting('r4.reserva_sem_cobertura',true),'') <> 'true' THEN
                    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='R4_CREDITO_INSUFICIENTE';
                END IF;
                NEW.reserva_sem_cobertura_por := ator;
            END IF;
        END IF;
        RETURN NEW;
    END IF;
    IF OLD.modelo_cobranca <> NEW.modelo_cobranca OR (OLD.modelo_cobranca='pre_pago' AND OLD.aluno_id IS DISTINCT FROM NEW.aluno_id) THEN
        RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='R4_MODELO_FIXADO';
    END IF;
    IF ROW(NEW.status,NEW.aluno_id,NEW.data,NEW.duracao_minutos,NEW.acompanhamento,NEW.excluido_em)
        IS NOT DISTINCT FROM ROW(OLD.status,OLD.aluno_id,OLD.data,OLD.duracao_minutos,OLD.acompanhamento,OLD.excluido_em) THEN RETURN NEW; END IF;
    IF OLD.aluno_id IS NOT NULL THEN
        PERFORM r4_travar_carteira(OLD.aluno_id);
    END IF;
    SELECT * INTO credito FROM r4_creditos_aula WHERE aula_id=OLD.id;
    IF EXISTS (SELECT 1 FROM r4_cobranca_aulas i JOIN r4_cobrancas c ON c.id=i.cobranca_id
        WHERE i.aula_id=OLD.id AND c.modelo='pos_pago' AND c.estado <> 'cancelado')
        AND ROW(NEW.status,NEW.aluno_id,NEW.data,NEW.duracao_minutos,NEW.acompanhamento,NEW.excluido_em)
        IS DISTINCT FROM ROW(OLD.status,OLD.aluno_id,OLD.data,OLD.duracao_minutos,OLD.acompanhamento,OLD.excluido_em) THEN
        RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='R4_AULA_FECHADA';
    END IF;
    IF credito.aula_id IS NULL THEN RETURN NEW; END IF;
    IF ROW(NEW.aluno_id,NEW.duracao_minutos,NEW.acompanhamento)
        IS DISTINCT FROM ROW(OLD.aluno_id,OLD.duracao_minutos,OLD.acompanhamento) THEN
        RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='R4_COBERTURA_VINCULADA';
    END IF;
    IF r4_mes_carteira(NEW.data) IS DISTINCT FROM r4_mes_carteira(OLD.data) THEN
        IF credito.estado <> 'reservado' OR r4_saldo_aluno(NEW.aluno_id,NEW.data) < credito.valor THEN
            RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='R4_CREDITO_INSUFICIENTE';
        END IF;
        INSERT INTO r4_creditos_movimentos(aluno_id,tipo,delta,valor,aula_id,operador)
          VALUES (credito.aluno_id,'liberacao',credito.valor,credito.valor,OLD.id,ator);
        -- O gatilho AFTER UPDATE registra o novo compromisso com a nova data já gravada.
    END IF;
    IF ROW(NEW.status,NEW.excluido_em) IS NOT DISTINCT FROM ROW(OLD.status,OLD.excluido_em) THEN RETURN NEW; END IF;
    IF credito.estado='reservado' AND novo_status IN ('realizado','concluido','desmarcado_com_cobranca') AND NEW.excluido_em IS NULL THEN
        UPDATE r4_creditos_aula SET estado='consumido' WHERE aula_id=OLD.id;
        INSERT INTO r4_creditos_movimentos(aluno_id,tipo,delta,valor,aula_id,operador)
            VALUES (credito.aluno_id,'consumo',0,credito.valor,OLD.id,ator);
    ELSIF credito.estado <> 'revisao' AND (
        novo_status IN ('cancelado','desmarcado_sem_cobranca') OR NEW.excluido_em IS NOT NULL
        OR (credito.estado='consumido' AND novo_status NOT IN ('realizado','concluido','desmarcado_com_cobranca'))
    ) THEN
        cancelamento_responsavel := credito.estado='reservado' AND novo_status='desmarcado_sem_cobranca'
            AND (current_setting('r4.cancelamento_datacrazy',true)='true' OR right(ator,length(' · Portal do Aluno'))=' · Portal do Aluno');
        IF cancelamento_responsavel THEN
            DELETE FROM r4_creditos_aula WHERE aula_id=OLD.id;
            INSERT INTO r4_creditos_movimentos(aluno_id,tipo,delta,valor,aula_id,operador)
                VALUES (credito.aluno_id,'liberacao',credito.valor,credito.valor,OLD.id,ator);
        ELSE
            UPDATE r4_creditos_aula SET estado='revisao' WHERE aula_id=OLD.id;
        END IF;
        INSERT INTO r4_creditos_avisos(aula_id,aluno_id,mensagem)
            VALUES (OLD.id,credito.aluno_id,CASE WHEN cancelamento_responsavel
                THEN 'Responsável cancelou sem cobrança. Crédito liberado para reposição.'
                ELSE 'Aula com crédito vinculado precisa de revisão pelo atendimento.' END);
    END IF;
    RETURN NEW;
END;
$$;


CREATE FUNCTION r4_competencia_remarcacao() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF r4_mes_carteira(OLD.data) <> r4_mes_carteira(NEW.data) THEN
   INSERT INTO r4_creditos_movimentos(aluno_id,tipo,delta,valor,aula_id,operador)
   SELECT aluno_id,'compromisso',-valor,valor,aula_id,'Remarcação de competência'
   FROM r4_creditos_aula WHERE aula_id=NEW.id AND estado='reservado';
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER r4_competencia_remarcacao AFTER UPDATE OF data ON agendamentos
FOR EACH ROW EXECUTE FUNCTION r4_competencia_remarcacao();
CREATE OR REPLACE FUNCTION r4_confirmar_pix_pacote(codigo text, centavos integer, end_to_end text)
RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE pacote r4_pix_pacotes%ROWTYPE;
BEGIN
    IF end_to_end IS NULL OR btrim(end_to_end) = '' THEN RETURN false; END IF;
    SELECT * INTO pacote FROM r4_pix_pacotes WHERE txid = codigo FOR UPDATE;
    IF NOT FOUND OR pacote.valor_centavos IS DISTINCT FROM centavos THEN RETURN false; END IF;
    IF pacote.pago_em IS NOT NULL THEN RETURN pacote.end_to_end_id = end_to_end; END IF;
    PERFORM pg_advisory_xact_lock(51940, pacote.responsavel_id);
    UPDATE r4_pix_pacotes SET pago_em = now(), end_to_end_id = end_to_end WHERE txid = codigo;
    INSERT INTO r4_creditos_movimentos(responsavel_id,tipo,delta,valor,operador,referencia,nota,competencia)
    VALUES (pacote.responsavel_id,'recarga',pacote.credito_centavos,pacote.credito_centavos,
        'Pix · Pacote de aulas','pix-pacote:' || codigo,'Pacote de ' || pacote.aulas || ' aula(s)',pacote.competencia);
    RETURN true;
END;
$$;

COMMIT;
