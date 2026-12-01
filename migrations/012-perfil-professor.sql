-- Dados pessoais da conta do professor. Os vínculos com a agenda continuam por ID.
ALTER TABLE admins_sistema
    ADD COLUMN IF NOT EXISTS data_nascimento date,
    ADD COLUMN IF NOT EXISTS telefone text,
    ADD COLUMN IF NOT EXISTS cpf text;
