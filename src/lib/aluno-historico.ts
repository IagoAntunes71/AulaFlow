import { sql } from '@/lib/db';

let instalacao: Promise<unknown> | undefined;

export function garantirHistoricoAluno() {
    instalacao ??= sql.transaction([
        sql`SELECT pg_advisory_xact_lock(840424)`,
        sql`CREATE TABLE IF NOT EXISTS r4_aluno_historico (
            id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            aluno_id bigint NOT NULL,
            acao text NOT NULL,
            responsavel text NOT NULL,
            campos text[] NOT NULL,
            criado_em timestamptz NOT NULL DEFAULT now()
        )`,
        sql`CREATE INDEX IF NOT EXISTS r4_aluno_historico_ficha
            ON r4_aluno_historico (aluno_id, criado_em DESC, id DESC)`,
        sql`CREATE OR REPLACE FUNCTION r4_registrar_ficha_aluno() RETURNS trigger LANGUAGE plpgsql AS $r4$
        DECLARE
            anterior jsonb;
            atual jsonb;
            campos_alterados text[] := '{}';
            evento text;
            ficha bigint;
        BEGIN
            IF TG_OP <> 'INSERT' THEN anterior := to_jsonb(OLD); END IF;
            IF TG_OP <> 'DELETE' THEN atual := to_jsonb(NEW); END IF;
            IF TG_TABLE_NAME = 'alunos' THEN
                ficha := (atual->>'id')::bigint;
                IF TG_OP = 'INSERT' THEN
                    evento := 'Aluno cadastrado';
                ELSE
                    SELECT coalesce(array_agg(rotulo ORDER BY rotulo), '{}') INTO campos_alterados
                    FROM (VALUES ('nome_aluno','Nome'), ('nascimento','Nascimento'), ('foto_ficha','Foto'),
                        ('colegio_nome','Colégio'), ('serie','Série'), ('cor_agenda','Cor na agenda'),
                        ('unidade_preferencial_id','Unidade preferencial'), ('ativo','Situação'),
                        ('sexo','Sexo'), ('cpf','CPF'), ('responsavel_id','Conta vinculada'),
                        ('responsavel_nome','Responsável'), ('responsavel_cpf','CPF do responsável'),
                        ('responsavel_parentesco','Parentesco'), ('telefone','Telefone'),
                        ('contato_importado','Telefone cadastrado'), ('email','E-mail'), ('endereco','Endereço')
                    ) AS campos(chave,rotulo)
                    WHERE anterior->chave IS DISTINCT FROM atual->chave;
                    IF cardinality(campos_alterados) = 0 THEN RETURN NULL; END IF;
                    evento := CASE WHEN anterior->'ativo' IS NOT DISTINCT FROM atual->'ativo'
                        THEN 'Perfil atualizado' WHEN (atual->>'ativo')::boolean
                        THEN 'Aluno reativado' ELSE 'Aluno inativado' END;
                END IF;
            ELSE
                ficha := coalesce(atual->>'aluno_id', anterior->>'aluno_id')::bigint;
                IF TG_OP = 'UPDATE' THEN
                    SELECT coalesce(array_agg(rotulo ORDER BY rotulo), '{}') INTO campos_alterados
                    FROM (VALUES ('nome','Nome'), ('parentesco','Parentesco'), ('telefone','Telefone'),
                        ('email','E-mail'), ('cpf','CPF'), ('observacoes','Observações')) AS campos(chave,rotulo)
                    WHERE anterior->chave IS DISTINCT FROM atual->chave;
                    IF cardinality(campos_alterados) = 0 THEN RETURN NULL; END IF;
                END IF;
                evento := CASE TG_OP WHEN 'INSERT' THEN 'Responsável adicional vinculado'
                    WHEN 'DELETE' THEN 'Responsável adicional removido' ELSE 'Responsável adicional atualizado' END;
            END IF;
            INSERT INTO r4_aluno_historico (aluno_id, acao, responsavel, campos)
            VALUES (ficha, evento, coalesce(nullif(current_setting('r4.ator_aluno',true),''), 'Sistema / integração'), campos_alterados);
            RETURN NULL;
        END;
        $r4$`,
        sql`DROP TRIGGER IF EXISTS r4_auditar_ficha ON alunos`,
        sql`CREATE TRIGGER r4_auditar_ficha AFTER INSERT OR UPDATE ON alunos
            FOR EACH ROW EXECUTE FUNCTION r4_registrar_ficha_aluno()`,
        sql`DROP TRIGGER IF EXISTS r4_auditar_contatos ON r4_contatos_aluno`,
        sql`CREATE TRIGGER r4_auditar_contatos AFTER INSERT OR UPDATE OR DELETE ON r4_contatos_aluno
            FOR EACH ROW EXECUTE FUNCTION r4_registrar_ficha_aluno()`,
    ]).catch(erro => {
        instalacao = undefined;
        throw erro;
    });
    return instalacao;
}
