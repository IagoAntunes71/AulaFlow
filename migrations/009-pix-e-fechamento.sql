BEGIN;

ALTER TABLE alunos ADD COLUMN IF NOT EXISTS modelo_cobranca text NOT NULL DEFAULT 'pos_pago'
    CHECK (modelo_cobranca IN ('pre_pago','pos_pago'));
ALTER TABLE agendamentos ADD COLUMN IF NOT EXISTS reserva_sem_cobertura_por text;
ALTER TABLE agendamentos ADD COLUMN IF NOT EXISTS modelo_cobranca text NOT NULL DEFAULT 'pos_pago'
    CHECK (modelo_cobranca IN ('pre_pago','pos_pago'));

CREATE TABLE IF NOT EXISTS r4_recepcao_registros (
    agendamento_id bigint PRIMARY KEY,
    categoria text NOT NULL DEFAULT '', convenio text NOT NULL DEFAULT '', evento text NOT NULL DEFAULT '',
    entrada text NOT NULL DEFAULT 'pendente', saida text NOT NULL DEFAULT 'pendente',
    atualizado_por text NOT NULL, atualizado_em timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS r4_cobrancas (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    aluno_id integer NOT NULL REFERENCES alunos(id) ON DELETE RESTRICT,
    modelo text NOT NULL CHECK (modelo IN ('pre_pago','pos_pago')),
    competencia date NOT NULL,
    vencimento date NOT NULL,
    estado text NOT NULL DEFAULT 'pendente' CHECK (estado IN ('pendente','pago','cancelado')),
    total integer NOT NULL CHECK (total > 0),
    referencia text,
    pago_em timestamptz,
    data_pagamento date,
    operador text,
    UNIQUE (referencia)
);
CREATE UNIQUE INDEX IF NOT EXISTS r4_fechamento_mensal
    ON r4_cobrancas (aluno_id, competencia) WHERE modelo = 'pos_pago' AND estado <> 'cancelado';
CREATE TABLE IF NOT EXISTS r4_cobranca_aulas (
    cobranca_id bigint NOT NULL REFERENCES r4_cobrancas(id),
    aula_id bigint NOT NULL REFERENCES agendamentos(id) ON DELETE RESTRICT,
    avulso integer NOT NULL CHECK (avulso > 0),
    valor integer NOT NULL CHECK (valor > 0),
    PRIMARY KEY (cobranca_id, aula_id)
);
CREATE INDEX IF NOT EXISTS r4_cobranca_aulas_id ON r4_cobranca_aulas (aula_id);
CREATE TABLE IF NOT EXISTS r4_creditos_aula (
    aula_id bigint PRIMARY KEY REFERENCES agendamentos(id) ON DELETE RESTRICT,
    aluno_id integer NOT NULL REFERENCES alunos(id) ON DELETE RESTRICT,
    valor integer NOT NULL CHECK (valor > 0),
    estado text NOT NULL CHECK (estado IN ('reservado','consumido','revisao'))
);
CREATE TABLE IF NOT EXISTS r4_creditos_movimentos (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    aluno_id integer NOT NULL REFERENCES alunos(id) ON DELETE RESTRICT,
    tipo text NOT NULL CHECK (tipo IN ('recarga','compromisso','consumo','liberacao','estorno','reembolso','correcao')),
    delta integer NOT NULL,
    valor integer NOT NULL CHECK (valor > 0),
    aula_id bigint REFERENCES agendamentos(id) ON DELETE RESTRICT,
    operador text NOT NULL,
    referencia text UNIQUE,
    nota text NOT NULL DEFAULT '',
    criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS r4_creditos_aluno ON r4_creditos_movimentos (aluno_id,id DESC);
CREATE TABLE IF NOT EXISTS r4_creditos_reposicoes (
    movimento_id bigint PRIMARY KEY REFERENCES r4_creditos_movimentos(id),
    aula_id bigint NOT NULL REFERENCES agendamentos(id) ON DELETE RESTRICT,
    autorizado_por text NOT NULL,
    criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS r4_creditos_avisos (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    aula_id bigint NOT NULL REFERENCES agendamentos(id) ON DELETE RESTRICT,
    aluno_id integer NOT NULL REFERENCES alunos(id) ON DELETE RESTRICT,
    mensagem text NOT NULL,
    criado_em timestamptz NOT NULL DEFAULT now(),
    lido_em timestamptz
);

CREATE OR REPLACE FUNCTION r4_valor_aula_centavos(duracao integer) RETURNS integer
LANGUAGE sql IMMUTABLE AS $$ SELECT CASE WHEN duracao >= 100 THEN 20000 ELSE 10000 END $$;

CREATE OR REPLACE FUNCTION r4_saldo_aluno(aluno integer) RETURNS bigint
LANGUAGE sql AS $$ SELECT coalesce(sum(delta),0) FROM r4_creditos_movimentos WHERE aluno_id=aluno $$;

CREATE OR REPLACE FUNCTION r4_travar_carteira(aluno integer) RETURNS void
LANGUAGE sql AS $$ SELECT pg_advisory_xact_lock(51939, aluno) $$;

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

DROP TRIGGER IF EXISTS r4_creditos_agenda ON agendamentos;
CREATE TRIGGER r4_creditos_agenda BEFORE INSERT OR UPDATE ON agendamentos
FOR EACH ROW EXECUTE FUNCTION r4_creditos_agenda();

CREATE OR REPLACE FUNCTION r4_proteger_baixa_recepcao() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    aula record;
BEGIN
    IF TG_OP='UPDATE' THEN
        IF OLD.entrada IS NOT DISTINCT FROM NEW.entrada THEN RETURN NEW; END IF;
    ELSIF NEW.entrada='pendente' THEN
        RETURN NEW;
    END IF;
    SELECT aluno_id,modelo_cobranca INTO aula FROM agendamentos WHERE id=NEW.agendamento_id;
    IF aula.aluno_id IS NOT NULL THEN PERFORM r4_travar_carteira(aula.aluno_id); END IF;
    IF aula.modelo_cobranca='pre_pago' OR EXISTS (
        SELECT 1 FROM r4_cobranca_aulas i JOIN r4_cobrancas c ON c.id=i.cobranca_id
        WHERE i.aula_id=NEW.agendamento_id AND c.modelo='pos_pago' AND c.estado <> 'cancelado'
            AND NOT (c.estado='pago' AND NEW.entrada='baixado')
    ) THEN
        RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='R4_BAIXA_VINCULADA';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS r4_proteger_baixa_recepcao ON r4_recepcao_registros;
CREATE TRIGGER r4_proteger_baixa_recepcao AFTER INSERT OR UPDATE OF entrada ON r4_recepcao_registros
FOR EACH ROW EXECUTE FUNCTION r4_proteger_baixa_recepcao();

CREATE OR REPLACE FUNCTION r4_criar_cobranca(aluno integer, tipo text, mes date, venc date, aulas bigint[], ator text)
RETURNS bigint LANGUAGE plpgsql AS $$
DECLARE
    cobranca bigint;
    base integer;
    quantidade integer;
BEGIN
    IF venc < (now() AT TIME ZONE 'America/Bahia')::date OR extract(day FROM mes) <> 1
        OR (tipo='pos_pago' AND mes >= date_trunc('month', now() AT TIME ZONE 'America/Bahia')::date) THEN
        RAISE EXCEPTION 'Informe uma competência encerrada para pós-pago e um vencimento válido.';
    END IF;
    PERFORM r4_travar_carteira(aluno);
    INSERT INTO r4_cobrancas(aluno_id,modelo,competencia,vencimento,total,operador)
        VALUES (aluno,tipo,mes,venc,1,ator) RETURNING id INTO cobranca;
    INSERT INTO r4_cobranca_aulas(cobranca_id,aula_id,avulso,valor)
        SELECT cobranca,a.id,p.valor,p.valor
        FROM agendamentos a
        CROSS JOIN LATERAL (SELECT r4_valor_aula_centavos(coalesce(
            nullif(extract(epoch FROM (a.hora_fim-coalesce(a.hora_inicio,a.horario)))/60,0)::int,a.duracao_minutos,100)) AS valor) p
        WHERE a.aluno_id=aluno AND a.modelo_cobranca=tipo AND a.data >= mes AND a.data < mes + interval '1 month'
            AND a.excluido_em IS NULL AND NOT coalesce(a.acompanhamento,false)
            AND (tipo='pos_pago' OR a.id=ANY(aulas))
            AND (CASE WHEN tipo='pos_pago' THEN a.status IN ('realizado','concluido','desmarcado_com_cobranca')
                ELSE coalesce(a.status,'confirmado') IN ('agendado','confirmado','reservado','pendente','realizado','concluido','desmarcado_com_cobranca') END)
            AND NOT EXISTS (SELECT 1 FROM r4_creditos_aula ca WHERE ca.aula_id=a.id)
            AND NOT EXISTS (SELECT 1 FROM r4_cobranca_aulas i JOIN r4_cobrancas c ON c.id=i.cobranca_id
                WHERE i.aula_id=a.id AND c.estado='pendente')
            AND (tipo <> 'pos_pago' OR NOT EXISTS (SELECT 1 FROM r4_recepcao_registros r
                WHERE r.agendamento_id=a.id AND r.entrada IN ('baixado','isento')));
    GET DIAGNOSTICS quantidade = ROW_COUNT;
    IF quantidade=0 OR (tipo='pre_pago' AND quantidade <> cardinality(aulas)) THEN
        RAISE EXCEPTION 'Confira as aulas do mês. Algumas podem já estar cobertas ou em outra cobrança.';
    END IF;
    IF tipo='pre_pago' THEN
        UPDATE r4_cobranca_aulas SET valor=avulso * (CASE WHEN quantidade>=8 THEN 85 WHEN quantidade>=4 THEN 90 ELSE 100 END)/100
            WHERE cobranca_id=cobranca;
    END IF;
    SELECT sum(valor) INTO base FROM r4_cobranca_aulas WHERE cobranca_id=cobranca;
    UPDATE r4_cobrancas SET total=base WHERE id=cobranca;
    RETURN cobranca;
END;
$$;

CREATE OR REPLACE FUNCTION r4_confirmar_cobranca(codigo bigint, pago integer, referencia_pix text, ator text, data_pagamento date)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
    c r4_cobrancas%ROWTYPE;
    item record;
    valor_esperado integer;
    destino text;
BEGIN
    SELECT * INTO c FROM r4_cobrancas WHERE id=codigo;
    IF NOT FOUND THEN RAISE EXCEPTION 'Cobrança indisponível.'; END IF;
    PERFORM r4_travar_carteira(c.aluno_id);
    SELECT * INTO c FROM r4_cobrancas WHERE id=codigo FOR UPDATE;
    IF c.estado='pago' AND c.referencia=referencia_pix AND c.total=pago THEN RETURN; END IF;
    IF c.estado <> 'pendente' THEN RAISE EXCEPTION 'Cobrança já encerrada.'; END IF;
    IF data_pagamento > (now() AT TIME ZONE 'America/Bahia')::date THEN RAISE EXCEPTION 'Informe a data efetiva do pagamento.'; END IF;
    IF c.modelo='pre_pago' AND data_pagamento > c.vencimento THEN
        UPDATE r4_cobranca_aulas SET valor=avulso WHERE cobranca_id=c.id;
    END IF;
    SELECT sum(valor) INTO valor_esperado FROM r4_cobranca_aulas WHERE cobranca_id=c.id;
    IF pago <> valor_esperado THEN
        RAISE EXCEPTION 'O valor conferido deve ser de R$ %.', to_char(valor_esperado/100.0,'FM999999990D00');
    END IF;
    UPDATE r4_cobrancas SET estado='pago',referencia=referencia_pix,total=pago,pago_em=now(),data_pagamento=r4_confirmar_cobranca.data_pagamento,operador=ator WHERE id=c.id;
    IF c.modelo='pos_pago' THEN
        INSERT INTO r4_recepcao_registros(agendamento_id,entrada,atualizado_por)
            SELECT aula_id,'baixado',ator FROM r4_cobranca_aulas WHERE cobranca_id=c.id
            ON CONFLICT(agendamento_id) DO UPDATE SET entrada='baixado',atualizado_por=excluded.atualizado_por,atualizado_em=now();
        RETURN;
    END IF;
    INSERT INTO r4_creditos_movimentos(aluno_id,tipo,delta,valor,operador,nota)
        VALUES (c.aluno_id,'recarga',pago,pago,ator,'Cobrança #' || c.id);
    FOR item IN
        SELECT i.aula_id,i.valor,a.status FROM r4_cobranca_aulas i JOIN agendamentos a ON a.id=i.aula_id
        WHERE i.cobranca_id=c.id AND a.aluno_id=c.aluno_id AND a.modelo_cobranca='pre_pago' AND a.excluido_em IS NULL
            AND a.data >= c.competencia AND a.data < c.competencia + interval '1 month' AND NOT coalesce(a.acompanhamento,false)
            AND coalesce(a.status,'confirmado') IN ('agendado','confirmado','reservado','pendente','realizado','concluido','desmarcado_com_cobranca')
            AND i.avulso=r4_valor_aula_centavos(coalesce(nullif(extract(epoch FROM (a.hora_fim-coalesce(a.hora_inicio,a.horario)))/60,0)::int,a.duracao_minutos,100))
        ORDER BY a.data,a.id
    LOOP
        destino := CASE WHEN item.status IN ('realizado','concluido','desmarcado_com_cobranca') THEN 'consumido' ELSE 'reservado' END;
        INSERT INTO r4_creditos_aula VALUES (item.aula_id,c.aluno_id,item.valor,destino) ON CONFLICT DO NOTHING;
        IF FOUND THEN
            INSERT INTO r4_creditos_movimentos(aluno_id,tipo,delta,valor,aula_id,operador)
                VALUES (c.aluno_id,'compromisso',-item.valor,item.valor,item.aula_id,ator);
            IF destino='consumido' THEN
                INSERT INTO r4_creditos_movimentos(aluno_id,tipo,delta,valor,aula_id,operador)
                    VALUES (c.aluno_id,'consumo',0,item.valor,item.aula_id,ator);
            END IF;
        END IF;
    END LOOP;
END;
$$;

COMMIT;
