BEGIN;

-- O novo padrão se aplica ao cadastro e às novas aulas. Preserve o histórico das aulas.
ALTER TABLE alunos ALTER COLUMN modelo_cobranca SET DEFAULT 'pre_pago';
ALTER TABLE agendamentos ALTER COLUMN modelo_cobranca SET DEFAULT 'pre_pago';
UPDATE alunos SET modelo_cobranca = 'pre_pago' WHERE modelo_cobranca IS DISTINCT FROM 'pre_pago';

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
    venda jsonb;
    venda_id uuid;
    conta integer;
    mes date;
    quantidade integer;
    valor integer;
    preco_base integer;
    plano jsonb := coalesce(nullif(current_setting('r4.plano_antecipado',true),'')::jsonb,'[]'::jsonb);
    minutos integer;
    mapa_com_pacote boolean := current_setting('r4.usar_pacote_mapa', true) IS NOT DISTINCT FROM 'true';
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.aluno_id IS NOT NULL THEN PERFORM r4_travar_carteira(NEW.aluno_id); END IF;
        NEW.modelo_cobranca := coalesce((SELECT modelo_cobranca FROM alunos WHERE id=NEW.aluno_id),'pre_pago');
        -- O cadastro determina o modelo antes da análise de pacote ou de saldo.
        IF NEW.aluno_id IS NOT NULL AND NOT coalesce(NEW.acompanhamento,false)
           AND NEW.modelo_cobranca = 'pos_pago' THEN
            NEW.modalidade_pagamento := 'pospago_boleto';
            RETURN NEW;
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
            ELSIF modalidade_pedida = 'antecipado' THEN
                mes := r4_mes_carteira(NEW.data);
                SELECT item INTO venda FROM jsonb_array_elements(plano) item
                WHERE (item->>'aluno')::int = NEW.aluno_id AND item->>'mes' = to_char(mes,'YYYY-MM');
                SELECT responsavel_id INTO conta FROM alunos WHERE id = NEW.aluno_id AND ativo;
                IF venda IS NULL OR conta IS NULL THEN
                    RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='R4_ANTECIPADO_DIVERGENTE';
                END IF;
                venda_id := gen_random_uuid();
                IF venda->>'tipo' = 'pacote' THEN
                    quantidade := (venda->>'aulas')::int;
                    preco_base := r4_valor_aula_centavos(100);
                    valor := quantidade * round(preco_base * CASE WHEN quantidade >= 8 THEN .85
                        WHEN quantidade >= 4 THEN .90 ELSE 1 END)::int;
                    INSERT INTO r4_pacotes_atendimento(id,responsavel_id,competencia,aulas,pago_centavos,forma,observacao,operador,aluno_id,tipo_pacote)
                    VALUES (venda_id,conta,mes,quantidade,valor,venda->>'forma','Compra no Novo Agendamento',ator,NEW.aluno_id,'pacote');
                    INSERT INTO r4_creditos_movimentos(responsavel_id,competencia,tipo,delta,valor,operador,referencia,nota)
                    VALUES (conta,mes,'recarga',quantidade*preco_base,quantidade*preco_base,ator,
                        'pacote-atendimento:' || venda_id,'Pacote creditado no Novo Agendamento');
                    NEW.modalidade_pagamento := 'pacote';
                ELSE
                    quantidade := 1;
                    NEW.minutos_avulsos := minutos - restantes;
                    valor := round(r4_valor_aula_centavos(minutos)::numeric * NEW.minutos_avulsos / minutos)::int;
                    INSERT INTO r4_pacotes_atendimento(id,responsavel_id,competencia,aulas,pago_centavos,forma,observacao,operador,aluno_id,tipo_pacote)
                    VALUES (venda_id,conta,mes,quantidade,valor,venda->>'forma','Aula avulsa no Novo Agendamento',ator,NEW.aluno_id,'avulso');
                    NEW.modalidade_pagamento := 'avulsa_antecipada';
                END IF;
                NEW.pagamento_antecipado_id := venda_id;
                NEW.modelo_cobranca := 'pre_pago';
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
    IF OLD.modalidade_pagamento = 'avulsa_antecipada' AND
       (OLD.duracao_minutos IS DISTINCT FROM NEW.duracao_minutos
        OR r4_mes_carteira(OLD.data) IS DISTINCT FROM r4_mes_carteira(NEW.data)) THEN
        RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='R4_AVULSA_PAGA';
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

COMMIT;
