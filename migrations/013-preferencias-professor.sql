BEGIN;

ALTER TABLE admins_sistema
    ADD COLUMN IF NOT EXISTS preferencias_notificacoes jsonb NOT NULL DEFAULT '{}';

ALTER TABLE r4_push_avisos
    DROP CONSTRAINT IF EXISTS r4_push_avisos_tipo_check;
ALTER TABLE r4_push_avisos
    ADD CONSTRAINT r4_push_avisos_tipo_check
    CHECK (tipo IN ('marcada', 'remarcada', 'cancelada', 'chegada', 'lembrete_aula'));

COMMIT;
