BEGIN;

ALTER TABLE r4_pacotes_atendimento
    ADD COLUMN aluno_id integer REFERENCES alunos(id) ON DELETE SET NULL,
    ADD COLUMN tipo_pacote text CHECK (tipo_pacote IN ('pacote', 'avulso'));

-- Os lançamentos antigos só identificavam a carteira. Preserve o vínculo quando houver um único aluno.
UPDATE r4_pacotes_atendimento p SET aluno_id = f.aluno_id, tipo_pacote = 'pacote'
FROM (SELECT responsavel_id, min(id) AS aluno_id FROM alunos
    WHERE responsavel_id IS NOT NULL GROUP BY responsavel_id HAVING count(*) = 1) f
WHERE p.responsavel_id = f.responsavel_id AND p.aulas > 1 AND p.tipo_pacote IS NULL;

CREATE INDEX r4_pacotes_atendimento_aluno_competencia
    ON r4_pacotes_atendimento(aluno_id, competencia) WHERE tipo_pacote = 'pacote';
CREATE INDEX r4_pacotes_agendamentos_aluno_data
    ON agendamentos(aluno_id, data)
    WHERE excluido_em IS NULL AND NOT coalesce(acompanhamento, false);

CREATE FUNCTION r4_saldo_pacote_aulas(p_aluno integer, p_dia date)
RETURNS TABLE(total integer, realizadas integer, agendadas integer)
LANGUAGE sql STABLE AS $$
    WITH ciclo AS (
        SELECT r4_mes_carteira(p_dia) AS inicio
    ), pacote AS (
        SELECT coalesce(sum(p.aulas), 0)::integer AS total
        FROM r4_pacotes_atendimento p JOIN ciclo c ON p.competencia = c.inicio
        WHERE p.aluno_id = p_aluno AND p.tipo_pacote = 'pacote'
    ), uso AS (
        SELECT regexp_replace(translate(lower(trim(a.status)), 'ç', 'c'), '[^a-z]+', '_', 'g') AS status
        FROM agendamentos a CROSS JOIN ciclo c CROSS JOIN pacote p
        WHERE p.total > 0 AND a.aluno_id = p_aluno AND a.excluido_em IS NULL
          AND NOT coalesce(a.acompanhamento, false)
          AND a.data >= c.inicio AND a.data < c.inicio + interval '1 month'
    )
    SELECT p.total,
        (SELECT count(*)::integer FROM uso WHERE status IN ('realizado', 'realizada', 'concluido', 'desmarcado_com_cobranca', 'desmarcado_c_cobranca')),
        (SELECT count(*)::integer FROM uso WHERE status IN ('agendado', 'confirmado', 'pendente', 'reservado'))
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
    mapa_com_pacote boolean := current_setting('r4.usar_pacote_mapa', true) IS NOT DISTINCT FROM 'true';
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.aluno_id IS NOT NULL THEN PERFORM r4_travar_carteira(NEW.aluno_id); END IF;
        NEW.modelo_cobranca := coalesce((SELECT modelo_cobranca FROM alunos WHERE id=NEW.aluno_id),'pos_pago');
        -- O Mapa do Dia identifica sua criação direta pela configuração da reserva administrativa.
        IF NOT mapa_com_pacote AND ator ~ ' · Conta [0-9]+$' AND current_setting('r4.reserva_sem_cobertura',true) IN ('true','false') THEN
            NEW.modelo_cobranca := 'pos_pago';
        END IF;
        IF mapa_com_pacote AND NEW.aluno_id IS NOT NULL AND NOT coalesce(NEW.acompanhamento, false)
           AND novo_status IN ('agendado', 'confirmado', 'reservado', 'pendente') THEN
            SELECT * INTO pacote FROM r4_saldo_pacote_aulas(NEW.aluno_id, NEW.data);
            permite_reserva := current_setting('r4.reserva_sem_cobertura', true) IS NOT DISTINCT FROM 'true'
                AND current_setting('r4.aluno_reserva_mapa', true) IS NOT DISTINCT FROM NEW.aluno_id::text;
            IF pacote.total > 0 THEN NEW.modelo_cobranca := 'pre_pago'; END IF;
            IF NEW.modelo_cobranca = 'pre_pago' AND pacote.total <= pacote.realizadas + pacote.agendadas THEN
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

COMMIT;
