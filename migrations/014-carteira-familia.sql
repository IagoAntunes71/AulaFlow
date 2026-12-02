BEGIN;

ALTER TABLE r4_creditos_movimentos ADD COLUMN responsavel_id integer REFERENCES responsaveis(id) ON DELETE RESTRICT;
UPDATE r4_creditos_movimentos m SET responsavel_id = a.responsavel_id
FROM alunos a WHERE a.id = m.aluno_id AND a.responsavel_id IS NOT NULL;
ALTER TABLE r4_creditos_movimentos ALTER COLUMN aluno_id DROP NOT NULL;
ALTER TABLE r4_creditos_movimentos ADD CHECK (aluno_id IS NOT NULL OR responsavel_id IS NOT NULL);
CREATE INDEX r4_creditos_responsavel ON r4_creditos_movimentos (responsavel_id, id DESC);

CREATE FUNCTION r4_atribuir_carteira() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.responsavel_id IS NULL AND NEW.aula_id IS NOT NULL AND NEW.tipo <> 'compromisso' THEN
        SELECT m.responsavel_id INTO NEW.responsavel_id
        FROM r4_creditos_movimentos m
        WHERE m.aula_id = NEW.aula_id AND m.tipo = 'compromisso'
        ORDER BY m.id DESC LIMIT 1;
        IF FOUND THEN
            IF NEW.responsavel_id IS NOT NULL THEN
                PERFORM pg_advisory_xact_lock(51940, NEW.responsavel_id);
            END IF;
            RETURN NEW;
        END IF;
    END IF;
    IF NEW.responsavel_id IS NULL THEN
        SELECT a.responsavel_id INTO NEW.responsavel_id FROM alunos a WHERE a.id = NEW.aluno_id;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER r4_atribuir_carteira BEFORE INSERT ON r4_creditos_movimentos
FOR EACH ROW EXECUTE FUNCTION r4_atribuir_carteira();

CREATE FUNCTION r4_saldo_familia(conta integer) RETURNS bigint LANGUAGE sql AS $$
    SELECT coalesce(sum(m.delta),0) FROM r4_creditos_movimentos m WHERE m.responsavel_id = conta
$$;

-- Mantém a assinatura usada pelos gatilhos de agendamento e pelas rotas administrativas.
CREATE OR REPLACE FUNCTION r4_saldo_aluno(aluno integer) RETURNS bigint LANGUAGE sql AS $$
    SELECT CASE WHEN a.responsavel_id IS NOT NULL THEN r4_saldo_familia(a.responsavel_id)
        ELSE (SELECT coalesce(sum(m.delta),0) FROM r4_creditos_movimentos m
              WHERE m.aluno_id = a.id AND m.responsavel_id IS NULL) END
    FROM alunos a WHERE a.id = aluno
$$;
CREATE OR REPLACE FUNCTION r4_travar_carteira(aluno integer) RETURNS void LANGUAGE plpgsql AS $$
DECLARE conta integer;
BEGIN
    SELECT a.responsavel_id INTO conta FROM alunos a WHERE a.id = aluno FOR SHARE;
    IF conta IS NULL THEN
        PERFORM pg_advisory_xact_lock(51939, aluno);
    ELSE
        PERFORM pg_advisory_xact_lock(51940, conta);
    END IF;
END;
$$;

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
        -- No portal, use primeiro os créditos da família quando cobrem a aula inteira.
        -- As aulas pós-pagas sem saldo suficiente e o fluxo administrativo mantêm o modelo atual.
        IF right(ator, length(' · Portal do Aluno')) = ' · Portal do Aluno'
           AND NEW.aluno_id IS NOT NULL
           AND EXISTS (SELECT 1 FROM alunos a WHERE a.id = NEW.aluno_id AND a.responsavel_id IS NOT NULL)
           AND r4_saldo_aluno(NEW.aluno_id) >= r4_valor_aula_centavos(coalesce(NEW.duracao_minutos,100)) THEN
            NEW.modelo_cobranca := 'pre_pago';
        END IF;
        IF NEW.modelo_cobranca = 'pre_pago' AND NEW.aluno_id IS NOT NULL AND NOT coalesce(NEW.acompanhamento,false)
           AND novo_status IN ('agendado','confirmado','reservado','pendente') THEN
            inicio_valor := r4_valor_aula_centavos(coalesce(NEW.duracao_minutos,100));
            IF r4_saldo_aluno(NEW.aluno_id) < inicio_valor THEN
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
            AND current_setting('r4.cancelamento_datacrazy',true)='true';
        IF cancelamento_responsavel THEN
            DELETE FROM r4_creditos_aula WHERE aula_id=OLD.id;
            INSERT INTO r4_creditos_movimentos(aluno_id,tipo,delta,valor,aula_id,operador)
                VALUES (credito.aluno_id,'liberacao',credito.valor,credito.valor,OLD.id,ator);
        ELSE
            UPDATE r4_creditos_aula SET estado='revisao' WHERE aula_id=OLD.id;
        END IF;
        INSERT INTO r4_creditos_avisos(aula_id,aluno_id,mensagem)
            VALUES (OLD.id,credito.aluno_id,CASE WHEN cancelamento_responsavel
                THEN 'Responsável cancelou pelo WhatsApp. Crédito liberado para reposição.'
                ELSE 'Aula com crédito vinculado precisa de revisão pelo atendimento.' END);
    END IF;
    RETURN NEW;
END;
$$;

CREATE FUNCTION r4_comprometer_credito_nova_aula() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    preco integer := r4_valor_aula_centavos(coalesce(NEW.duracao_minutos,100));
    ator text := coalesce(nullif(current_setting('r4.ator_agenda',true),''),'Agenda');
BEGIN
    IF NEW.modelo_cobranca = 'pre_pago' AND NEW.aluno_id IS NOT NULL
       AND NOT coalesce(NEW.acompanhamento,false) AND NEW.excluido_em IS NULL
       AND coalesce(NEW.status,'confirmado') IN ('agendado','confirmado','reservado','pendente')
       AND NEW.reserva_sem_cobertura_por IS NULL THEN
        INSERT INTO r4_creditos_aula(aula_id,aluno_id,valor,estado)
        VALUES (NEW.id,NEW.aluno_id,preco,'reservado');
        INSERT INTO r4_creditos_movimentos(aluno_id,tipo,delta,valor,aula_id,operador)
        VALUES (NEW.aluno_id,'compromisso',-preco,preco,NEW.id,ator);
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER r4_comprometer_credito_nova_aula AFTER INSERT ON agendamentos
FOR EACH ROW EXECUTE FUNCTION r4_comprometer_credito_nova_aula();

CREATE TABLE r4_pix_pacotes (
    txid varchar(25) PRIMARY KEY,
    responsavel_id integer NOT NULL REFERENCES responsaveis(id) ON DELETE RESTRICT,
    aulas integer NOT NULL CHECK (aulas IN (1,4,8,12)),
    valor_centavos integer NOT NULL CHECK (valor_centavos > 0),
    credito_centavos integer NOT NULL CHECK (credito_centavos >= valor_centavos),
    criado_em timestamptz NOT NULL DEFAULT now(),
    pago_em timestamptz,
    end_to_end_id text UNIQUE
);
CREATE INDEX r4_pix_pacotes_responsavel ON r4_pix_pacotes (responsavel_id, criado_em DESC);

-- Chamar apenas depois de validar a confirmação do PSP, a conta recebedora e o valor.
CREATE FUNCTION r4_confirmar_pix_pacote(codigo text, centavos integer, end_to_end text)
RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE pacote r4_pix_pacotes%ROWTYPE;
BEGIN
    IF end_to_end IS NULL OR btrim(end_to_end) = '' THEN RETURN false; END IF;
    SELECT * INTO pacote FROM r4_pix_pacotes WHERE txid = codigo FOR UPDATE;
    IF NOT FOUND OR pacote.valor_centavos IS DISTINCT FROM centavos THEN RETURN false; END IF;
    IF pacote.pago_em IS NOT NULL THEN RETURN pacote.end_to_end_id = end_to_end; END IF;
    PERFORM pg_advisory_xact_lock(51940, pacote.responsavel_id);
    UPDATE r4_pix_pacotes SET pago_em = now(), end_to_end_id = end_to_end WHERE txid = codigo;
    INSERT INTO r4_creditos_movimentos(responsavel_id,tipo,delta,valor,operador,referencia,nota)
    VALUES (pacote.responsavel_id,'recarga',pacote.credito_centavos,pacote.credito_centavos,
        'Pix · Pacote de aulas','pix-pacote:' || codigo,'Pacote de ' || pacote.aulas || ' aula(s)');
    RETURN true;
END;
$$;

COMMIT;
