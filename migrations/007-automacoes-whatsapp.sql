CREATE TABLE IF NOT EXISTS r4_modelos_whatsapp (
    evento text PRIMARY KEY CHECK (evento IN ('confirmacao','lembrete','evolucao')),
    modelo text NOT NULL,
    modo text NOT NULL CHECK (modo IN ('padrao','piloto','ativo')),
    telefone_piloto text NOT NULL DEFAULT '',
    antecedencia integer NOT NULL DEFAULT 24 CHECK (antecedencia BETWEEN 2 AND 168),
    pausado boolean NOT NULL DEFAULT false,
    atualizado_em timestamptz NOT NULL DEFAULT now()
);
