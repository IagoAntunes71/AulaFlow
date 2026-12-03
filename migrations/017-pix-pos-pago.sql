BEGIN;
CREATE FUNCTION r4_pendencias_familia(conta integer, competencia date)
RETURNS TABLE(aula_id bigint, centavos integer) LANGUAGE sql STABLE AS $$
  SELECT a.id, coalesce(i.valor, r4_valor_aula_centavos(coalesce(
    nullif(extract(epoch FROM (a.hora_fim-coalesce(a.hora_inicio,a.horario)))/60,0)::int,
    a.duracao_minutos,100)))
  FROM agendamentos a JOIN alunos f ON f.id=a.aluno_id
  LEFT JOIN LATERAL (
    SELECT item.valor FROM r4_cobranca_aulas item JOIN r4_cobrancas c ON c.id=item.cobranca_id
    WHERE item.aula_id=a.id AND c.modelo='pos_pago' AND c.estado='pendente' ORDER BY c.id DESC LIMIT 1
  ) i ON true
  WHERE f.responsavel_id=conta AND a.data>=competencia AND a.data<competencia+interval '1 month'
    AND a.excluido_em IS NULL AND NOT coalesce(a.acompanhamento,false)
    AND a.modelo_cobranca='pos_pago'
    AND coalesce(a.status,'confirmado') IN ('agendado','confirmado','reservado','pendente','realizado','concluido','desmarcado_com_cobranca')
    AND NOT EXISTS (SELECT 1 FROM r4_recepcao_registros r WHERE r.agendamento_id=a.id AND r.entrada IN ('baixado','isento'))
    AND NOT EXISTS (SELECT 1 FROM r4_cobranca_aulas item JOIN r4_cobrancas c ON c.id=item.cobranca_id
                    WHERE item.aula_id=a.id AND c.estado='pago')
$$;
CREATE TABLE r4_pix_pendencias (
  txid varchar(25) PRIMARY KEY, responsavel_id integer NOT NULL REFERENCES responsaveis(id),
  competencia date NOT NULL, itens jsonb NOT NULL, valor_centavos integer NOT NULL CHECK(valor_centavos>0),
  criado_em timestamptz NOT NULL DEFAULT now(), pago_em timestamptz, confirmado_por text
);
CREATE TABLE r4_pix_recebimentos (
  referencia text PRIMARY KEY, txid text NOT NULL UNIQUE
);

CREATE FUNCTION r4_baixar_pix_pendencias(codigo text, valor integer, referencia_pix text, atendente text)
RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE pedido r4_pix_pendencias%ROWTYPE;
atuais jsonb;
BEGIN
  SELECT * INTO pedido FROM r4_pix_pendencias WHERE txid=codigo FOR UPDATE;
  IF NOT FOUND OR pedido.pago_em IS NOT NULL OR pedido.valor_centavos<>valor THEN RETURN false; END IF;
  SELECT jsonb_agg(jsonb_build_object('id',p.aula_id,'valor',p.centavos) ORDER BY p.aula_id) INTO atuais
    FROM r4_pendencias_familia(pedido.responsavel_id,pedido.competencia) p
    WHERE EXISTS (SELECT 1 FROM jsonb_array_elements(pedido.itens) i WHERE (i->>'id')::bigint=p.aula_id);
  IF atuais IS DISTINCT FROM pedido.itens THEN RETURN false; END IF;
  IF EXISTS (SELECT 1 FROM r4_pix_pacotes WHERE end_to_end_id=referencia_pix)
    OR EXISTS (SELECT 1 FROM r4_cobrancas WHERE referencia=referencia_pix) THEN
    RAISE unique_violation;
  END IF;
  INSERT INTO r4_pix_recebimentos VALUES (referencia_pix,codigo);
  UPDATE r4_cobrancas c SET estado='pago', pago_em=now(), data_pagamento=(now() AT TIME ZONE 'America/Bahia')::date,
    operador=atendente
    WHERE c.modelo='pos_pago' AND c.estado='pendente'
    AND EXISTS (SELECT 1 FROM r4_cobranca_aulas i JOIN jsonb_array_elements(pedido.itens) j ON i.aula_id=(j->>'id')::bigint WHERE i.cobranca_id=c.id)
    AND NOT EXISTS (SELECT 1 FROM r4_cobranca_aulas i WHERE i.cobranca_id=c.id AND
      NOT EXISTS (SELECT 1 FROM jsonb_array_elements(pedido.itens) j WHERE i.aula_id=(j->>'id')::bigint));
  INSERT INTO r4_recepcao_registros(agendamento_id,entrada,atualizado_por)
    SELECT (j->>'id')::bigint,'baixado',atendente FROM jsonb_array_elements(pedido.itens) j
    ON CONFLICT(agendamento_id) DO UPDATE SET entrada='baixado', atualizado_por=excluded.atualizado_por, atualizado_em=now();
  UPDATE r4_pix_pendencias SET pago_em=now(), confirmado_por=atendente WHERE txid=codigo;
  RETURN true;
END;
$$;

-- Impede reutilização de uma baixa pós-paga na confirmação de outros pagamentos.
CREATE FUNCTION r4_proteger_referencia_pix() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE ref text;
BEGIN
  ref := to_jsonb(NEW)->>TG_ARGV[0];
  IF ref IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('r4-pix:' || ref,0));
    IF EXISTS (SELECT 1 FROM r4_pix_recebimentos WHERE referencia=ref) THEN RAISE unique_violation; END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER r4_ref_pix_pacotes BEFORE INSERT OR UPDATE OF end_to_end_id ON r4_pix_pacotes
FOR EACH ROW EXECUTE FUNCTION r4_proteger_referencia_pix('end_to_end_id');
CREATE TRIGGER r4_ref_pix_cobrancas BEFORE INSERT OR UPDATE OF referencia ON r4_cobrancas
FOR EACH ROW EXECUTE FUNCTION r4_proteger_referencia_pix('referencia');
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

COMMIT;
