BEGIN;

ALTER TABLE agendamentos ADD COLUMN modalidade_pagamento text
    CHECK (modalidade_pagamento IN ('pacote','prepago_sem_cobertura','pospago_boleto'));
ALTER TABLE agendamentos ADD COLUMN minutos_sem_cobertura integer
    CHECK (minutos_sem_cobertura >= 0);

CREATE TABLE r4_fluxo_lancamentos (
    id text PRIMARY KEY,
    tipo text NOT NULL CHECK (tipo IN ('entrada','saida')),
    data date NOT NULL,
    criado_em timestamptz NOT NULL DEFAULT now(),
    versao integer NOT NULL DEFAULT 1,
    operador text NOT NULL,
    dados jsonb NOT NULL
);

CREATE INDEX ON r4_fluxo_lancamentos(data);

CREATE TABLE r4_fluxo_atendimentos (
    lancamento_id text NOT NULL REFERENCES r4_fluxo_lancamentos(id) ON DELETE CASCADE,
    tipo text NOT NULL CHECK (tipo IN ('entrada','saida')),
    aula_id bigint NOT NULL REFERENCES agendamentos(id),
    UNIQUE (tipo, aula_id),
    PRIMARY KEY (lancamento_id, aula_id)
);

CREATE INDEX ON r4_fluxo_atendimentos(aula_id);

CREATE TABLE r4_fluxo_arquivos (
    id uuid PRIMARY KEY,
    lancamento_id text NOT NULL REFERENCES r4_fluxo_lancamentos(id) ON DELETE CASCADE,
    nome text NOT NULL,
    conteudo bytea NOT NULL
);

CREATE OR REPLACE FUNCTION r4_saldo_pacote_minutos(p_aluno integer, p_dia date)
RETURNS TABLE(total integer, minutos_realizados bigint, minutos_agendados bigint)
LANGUAGE sql STABLE AS $$
    WITH ciclo AS (
        SELECT r4_mes_carteira(p_dia) AS inicio
    ), pacote AS (
        SELECT coalesce(sum(p.aulas), 0)::integer AS total
        FROM r4_pacotes_atendimento p JOIN ciclo c ON p.competencia = c.inicio
        WHERE p.aluno_id = p_aluno AND p.tipo_pacote = 'pacote' AND p.excluida_em IS NULL
    ), uso AS (
        SELECT regexp_replace(translate(lower(trim(a.status)), 'ç', 'c'), '[^a-z]+', '_', 'g') AS status,
            r4_minutos_aula_pacote(a.duracao_minutos, coalesce(a.hora_inicio, a.horario), a.hora_fim) AS minutos
        FROM agendamentos a CROSS JOIN ciclo c CROSS JOIN pacote p
        WHERE p.total > 0 AND a.aluno_id = p_aluno AND a.excluido_em IS NULL
          AND NOT coalesce(a.acompanhamento, false)
          AND a.modalidade_pagamento IS DISTINCT FROM 'pospago_boleto'
          AND a.data >= c.inicio AND a.data < c.inicio + interval '1 month'
    )
    SELECT p.total,
        (SELECT coalesce(sum(minutos), 0) FROM uso WHERE status IN ('realizado', 'realizada', 'concluido', 'desmarcado_com_cobranca', 'desmarcado_c_cobranca')),
        (SELECT coalesce(sum(minutos), 0) FROM uso WHERE status IN ('agendado', 'confirmado', 'pendente', 'reservado'))
    FROM pacote p
$$;

CREATE OR REPLACE FUNCTION r4_creditos_agenda() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    credito r4_creditos_aula%ROWTYPE;
    ator text := coalesce(nullif(current_setting('r4.ator_agenda',true),''),'Agenda');
    novo_status text := coalesce(NEW.status,'confirmado');
    inicio_valor integer;
    cancelamento_responsavel boolean;
    pacote record;
    permite_reserva boolean;
    modalidade_pedida text := nullif(current_setting('r4.modalidade_pagamento',true),'');
    restantes bigint;
    minutos integer;
    mapa_com_pacote boolean := current_setting('r4.usar_pacote_mapa', true) IS NOT DISTINCT FROM 'true';
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.aluno_id IS NOT NULL THEN PERFORM r4_travar_carteira(NEW.aluno_id); END IF;
        NEW.modelo_cobranca := coalesce((SELECT modelo_cobranca FROM alunos WHERE id=NEW.aluno_id),'pos_pago');
        -- O Mapa do Dia identifica sua criação direta pela configuração da reserva administrativa.
        IF NOT mapa_com_pacote AND ator ~ ' · Conta [0-9]+$' AND current_setting('r4.reserva_sem_cobertura',true) IN ('true','false') THEN
            NEW.modelo_cobranca := 'pos_pago';
        END IF;
        -- A modalidade do mapa é resolvida por aluno e ocorrência após travar a carteira.
        IF mapa_com_pacote AND current_setting('r4.escolha_financeira_mapa',true) = 'true'
           AND NEW.aluno_id IS NOT NULL AND NOT coalesce(NEW.acompanhamento,false) THEN
            SELECT * INTO pacote FROM r4_saldo_pacote_minutos(NEW.aluno_id, NEW.data);
            minutos := r4_minutos_aula_pacote(NEW.duracao_minutos, coalesce(NEW.hora_inicio,NEW.horario), NEW.hora_fim);
            restantes := greatest(0, pacote.total::bigint * 100 - pacote.minutos_realizados - pacote.minutos_agendados);
            IF restantes >= minutos THEN
                NEW.modalidade_pagamento := 'pacote';
                NEW.modelo_cobranca := 'pre_pago';
            ELSIF modalidade_pedida IN ('prepago_sem_cobertura','pospago_boleto') THEN
                NEW.modalidade_pagamento := modalidade_pedida;
                IF modalidade_pedida = 'pospago_boleto' THEN
                    NEW.modelo_cobranca := 'pos_pago';
                ELSE
                    NEW.modelo_cobranca := 'pre_pago';
                    NEW.minutos_sem_cobertura := minutos - restantes;
                    NEW.reserva_sem_cobertura_por := ator;
                END IF;
            ELSE
                RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'R4_SALDO_PACOTE_INSUFICIENTE', DETAIL = NEW.data::text;
            END IF;
            RETURN NEW;
        END IF;
        IF mapa_com_pacote AND NEW.aluno_id IS NOT NULL AND NOT coalesce(NEW.acompanhamento, false)
           AND novo_status IN ('agendado', 'confirmado', 'reservado', 'pendente') THEN
            SELECT * INTO pacote FROM r4_saldo_pacote_minutos(NEW.aluno_id, NEW.data);
            permite_reserva := current_setting('r4.reserva_sem_cobertura', true) IS NOT DISTINCT FROM 'true'
                AND current_setting('r4.aluno_reserva_mapa', true) IS NOT DISTINCT FROM NEW.aluno_id::text;
            IF pacote.total > 0 THEN NEW.modelo_cobranca := 'pre_pago'; END IF;
            IF NEW.modelo_cobranca = 'pre_pago' AND 
                pacote.total::bigint * 100 - pacote.minutos_realizados - pacote.minutos_agendados
                < r4_minutos_aula_pacote(NEW.duracao_minutos, coalesce(NEW.hora_inicio, NEW.horario), NEW.hora_fim) THEN
                IF NOT permite_reserva THEN
                    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'R4_SALDO_PACOTE_INSUFICIENTE',
                        DETAIL = NEW.data::text;
                END IF;
                NEW.reserva_sem_cobertura_por := ator;
            END IF;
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
                IF (mapa_com_pacote AND NOT coalesce(permite_reserva, false))
                    OR (NOT mapa_com_pacote AND coalesce(current_setting('r4.reserva_sem_cobertura',true),'') <> 'true') THEN
                    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='R4_CREDITO_INSUFICIENTE';
                END IF;
                NEW.reserva_sem_cobertura_por := ator;
            END IF;
        END IF;
        RETURN NEW;
    END IF;
    IF OLD.modalidade_pagamento IS DISTINCT FROM NEW.modalidade_pagamento OR
       OLD.modelo_cobranca <> NEW.modelo_cobranca OR (OLD.modelo_cobranca='pre_pago' AND OLD.aluno_id IS DISTINCT FROM NEW.aluno_id) THEN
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

CREATE OR REPLACE FUNCTION r4_comprometer_credito_nova_aula() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    preco integer := r4_valor_aula_centavos(coalesce(NEW.duracao_minutos,100));
    ator text := coalesce(nullif(current_setting('r4.ator_agenda',true),''),'Agenda');
BEGIN
    IF NEW.modelo_cobranca = 'pre_pago' AND NEW.aluno_id IS NOT NULL
       AND NOT coalesce(NEW.acompanhamento,false) AND NEW.excluido_em IS NULL
       AND coalesce(NEW.status,'confirmado') IN ('agendado','confirmado','reservado','pendente')
       AND NEW.reserva_sem_cobertura_por IS NULL
       AND (NEW.modalidade_pagamento IS DISTINCT FROM 'pacote'
            OR r4_saldo_aluno(NEW.aluno_id,NEW.data) >= preco) THEN
        INSERT INTO r4_creditos_aula(aula_id,aluno_id,valor,estado)
        VALUES (NEW.id,NEW.aluno_id,preco,'reservado');
        INSERT INTO r4_creditos_movimentos(aluno_id,tipo,delta,valor,aula_id,operador)
        VALUES (NEW.aluno_id,'compromisso',-preco,preco,NEW.id,ator);
    END IF;
    RETURN NEW;
END;
$$;

-- As reservas direcionadas ao boleto não entram na geração de Pix do Portal.
CREATE OR REPLACE FUNCTION r4_pendencias_familia(conta integer, competencia date)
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
    AND a.modalidade_pagamento IS DISTINCT FROM 'pospago_boleto'
    AND coalesce(a.status,'confirmado') IN ('agendado','confirmado','reservado','pendente','realizado','concluido','desmarcado_com_cobranca')
    AND NOT EXISTS (SELECT 1 FROM r4_recepcao_registros r WHERE r.agendamento_id=a.id AND r.entrada IN ('baixado','isento'))
    AND NOT EXISTS (SELECT 1 FROM r4_cobranca_aulas item JOIN r4_cobrancas c ON c.id=item.cobranca_id
                    WHERE item.aula_id=a.id AND c.estado='pago')
$$;

COMMIT;
