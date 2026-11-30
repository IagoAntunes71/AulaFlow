BEGIN;

CREATE TABLE IF NOT EXISTS r4_auditoria (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    entidade text NOT NULL,
    registro_id text NOT NULL,
    acao text NOT NULL,
    ator text NOT NULL,
    ocorrido_em timestamptz NOT NULL DEFAULT clock_timestamp(),
    anterior jsonb,
    atual jsonb
);
CREATE INDEX IF NOT EXISTS r4_auditoria_registro ON r4_auditoria (entidade, registro_id, id DESC);

CREATE OR REPLACE FUNCTION r4_registrar_auditoria() RETURNS trigger LANGUAGE plpgsql AS $r4$
DECLARE
    antes jsonb;
    depois jsonb;
    campos text[];
    campo_id text := split_part(TG_ARGV[0], ',', 1);
    chave text;
    evento text := lower(TG_OP);
    ator text := nullif(current_setting('r4.ator_agenda', true), '');
BEGIN
    IF TG_OP <> 'INSERT' THEN antes := to_jsonb(OLD); END IF;
    IF TG_OP <> 'DELETE' THEN depois := to_jsonb(NEW); END IF;
    chave := coalesce(depois->>campo_id, antes->>campo_id);
    ator := coalesce(ator, nullif(depois->>'operador',''), nullif(depois->>'autorizado_por',''),
        nullif(depois->>'decidido_nome',''), nullif(depois->>'solicitado_por',''),
        nullif(depois->>'atualizado_por',''),
        CASE WHEN TG_OP = 'INSERT' THEN nullif(depois->>'criado_por_nome','') END,
        'Sistema / integração');

    SELECT array_agg(campo) INTO campos
    FROM unnest(string_to_array(TG_ARGV[0], ',')) AS lista(campo)
    WHERE campo <> campo_id AND (TG_OP <> 'UPDATE' OR antes->campo IS DISTINCT FROM depois->campo);
    IF campos IS NULL THEN RETURN NULL; END IF;

    IF TG_TABLE_NAME = 'agendamentos' AND TG_OP = 'UPDATE' THEN
        evento := CASE
            WHEN 'excluido_em' = ANY(campos) AND depois->>'excluido_em' IS NOT NULL THEN 'exclusao'
            WHEN 'status' = ANY(campos) AND depois->>'status' IN (
                'cancelado','desmarcado','desmarcado_sem_cobranca','desmarcado_com_cobranca'
            ) THEN 'cancelamento'
            WHEN campos && ARRAY['professor_id','unidade_id','data','hora_inicio','horario','hora_fim','sala','sala_id']
                THEN 'remanejamento'
            ELSE 'edicao'
        END;
    END IF;

    INSERT INTO r4_auditoria (entidade, registro_id, acao, ator, anterior, atual)
    VALUES (TG_TABLE_NAME, chave, evento, ator,
        (SELECT jsonb_object_agg(key,value) FROM jsonb_each(antes) WHERE key = ANY(campos)),
        (SELECT jsonb_object_agg(key,value) FROM jsonb_each(depois) WHERE key = ANY(campos)));
    RETURN NULL;
END;
$r4$;

DROP TRIGGER IF EXISTS r4_auditoria_evento ON agendamentos;
CREATE TRIGGER r4_auditoria_evento AFTER INSERT OR UPDATE OR DELETE ON agendamentos FOR EACH ROW
EXECUTE FUNCTION r4_registrar_auditoria('id,aluno_id,aluno_nome,colegio_nome,serie,professor_id,unidade_id,sala,sala_id,materia,data,hora_inicio,horario,hora_fim,duracao_minutos,modalidade,observacoes,feedback_professor,feedback_evolucao,aula_iniciada_em,aula_iniciada_por,status,excluido_em,modelo_cobranca,reserva_sem_cobertura_por,categoria,convenio,evento');

DROP TRIGGER IF EXISTS r4_auditoria_evento ON r4_bloqueios_agenda;
CREATE TRIGGER r4_auditoria_evento AFTER INSERT OR UPDATE OR DELETE ON r4_bloqueios_agenda FOR EACH ROW
EXECUTE FUNCTION r4_registrar_auditoria('id,professor_id,unidade_id,data,hora_inicio,hora_fim,motivo,descricao,origem');

DROP TRIGGER IF EXISTS r4_auditoria_evento ON r4_excecoes_bloqueio;
CREATE TRIGGER r4_auditoria_evento AFTER INSERT OR UPDATE ON r4_excecoes_bloqueio FOR EACH ROW
EXECUTE FUNCTION r4_registrar_auditoria('id,professor_id,solicitado_por,datas,inicio,fim,motivo,descricao,estado,decidido_por,decidido_em');

DROP TRIGGER IF EXISTS r4_auditoria_evento ON r4_cobrancas;
CREATE TRIGGER r4_auditoria_evento AFTER INSERT OR UPDATE ON r4_cobrancas FOR EACH ROW
EXECUTE FUNCTION r4_registrar_auditoria('id,aluno_id,modelo,competencia,vencimento,total,estado,referencia,pago_em,data_pagamento');

DROP TRIGGER IF EXISTS r4_auditoria_evento ON r4_creditos_movimentos;
CREATE TRIGGER r4_auditoria_evento AFTER INSERT ON r4_creditos_movimentos FOR EACH ROW
EXECUTE FUNCTION r4_registrar_auditoria('id,aluno_id,tipo,delta,valor,aula_id,referencia,nota');

DROP TRIGGER IF EXISTS r4_auditoria_evento ON r4_creditos_reposicoes;
CREATE TRIGGER r4_auditoria_evento AFTER INSERT ON r4_creditos_reposicoes FOR EACH ROW
EXECUTE FUNCTION r4_registrar_auditoria('movimento_id,aula_id,autorizado_por');

DROP TRIGGER IF EXISTS r4_auditoria_evento ON alunos;
CREATE TRIGGER r4_auditoria_evento AFTER UPDATE OF modelo_cobranca ON alunos FOR EACH ROW
EXECUTE FUNCTION r4_registrar_auditoria('id,modelo_cobranca');

DROP TRIGGER IF EXISTS r4_auditoria_evento ON r4_recepcao_registros;
CREATE TRIGGER r4_auditoria_evento AFTER INSERT OR UPDATE ON r4_recepcao_registros FOR EACH ROW
EXECUTE FUNCTION r4_registrar_auditoria('agendamento_id,categoria,convenio,evento,entrada,saida');

COMMIT;
