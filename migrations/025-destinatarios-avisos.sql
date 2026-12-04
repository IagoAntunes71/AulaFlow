BEGIN;
ALTER TABLE r4_avisos_coordenacao
    ADD COLUMN IF NOT EXISTS publico text NOT NULL DEFAULT 'portal'
        CHECK (publico IN ('portal','professores','especificos')),
    ADD COLUMN IF NOT EXISTS contas_alunos integer[] NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS contas_professores integer[] NOT NULL DEFAULT '{}';

CREATE TABLE IF NOT EXISTS r4_avisos_professores_lidos (
    conta_id integer NOT NULL REFERENCES admins_sistema(id) ON DELETE CASCADE,
    aviso_id uuid NOT NULL REFERENCES r4_avisos_coordenacao(id) ON DELETE CASCADE,
    PRIMARY KEY (conta_id,aviso_id)
);

CREATE OR REPLACE FUNCTION r4_enfileirar_comunicado() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.publico = 'portal' THEN
        INSERT INTO r4_push_aluno_fila(chave,tipo,titulo,mensagem)
        VALUES ('coordenacao:'||NEW.id,'coordenacao','COMUNICADO DA COORDENAÇÃO','');
    ELSIF NEW.publico = 'especificos' THEN
        INSERT INTO r4_push_aluno_fila(chave,responsavel_id,tipo,titulo,mensagem)
        SELECT 'coordenacao:'||NEW.id||':'||id,id,'coordenacao','COMUNICADO DA COORDENAÇÃO',''
        FROM unnest(NEW.contas_alunos) AS conta(id);
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS r4_push_aluno_coordenacao ON r4_avisos_coordenacao;
CREATE TRIGGER r4_push_aluno_coordenacao AFTER INSERT ON r4_avisos_coordenacao
    FOR EACH ROW EXECUTE FUNCTION r4_enfileirar_comunicado();

UPDATE r4_push_aluno_fila SET titulo='COMUNICADO DA COORDENAÇÃO', mensagem=''
WHERE tipo='coordenacao' AND (titulo <> 'COMUNICADO DA COORDENAÇÃO' OR mensagem <> '');
COMMIT;
