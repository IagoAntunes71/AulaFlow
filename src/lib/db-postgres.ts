import { Pool, type PoolClient, type QueryResultRow } from 'pg';

type Executor = Pool | PoolClient;

class Consulta implements Promise<QueryResultRow[]> {
    readonly [Symbol.toStringTag] = 'ConsultaPostgres';
    private resultado?: Promise<QueryResultRow[]>;

    constructor(
        private readonly pool: Pool,
        private readonly compilar: (parametros: unknown[]) => string,
    ) {}

    incluir(parametros: unknown[], pool: Pool): string {
        if (this.pool !== pool) throw new Error('Fragmento SQL de outra conexão.');
        return this.compilar(parametros);
    }

    async executar(executor: Executor): Promise<QueryResultRow[]> {
        const parametros: unknown[] = [];
        const text = this.compilar(parametros);
        const resultado = await executor.query({ text, values: parametros });
        return resultado.rows;
    }

    then<T = QueryResultRow[], E = never>(
        sucesso?: ((rows: QueryResultRow[]) => T | PromiseLike<T>) | null,
        falha?: ((reason: unknown) => E | PromiseLike<E>) | null,
    ) {
        this.resultado ??= this.executar(this.pool);
        return this.resultado.then(sucesso, falha);
    }

    catch<E = never>(falha?: ((reason: unknown) => E | PromiseLike<E>) | null) {
        return this.then(undefined, falha);
    }

    finally(aoConcluir?: (() => void) | null) {
        this.resultado ??= this.executar(this.pool);
        return this.resultado.finally(aoConcluir);
    }
}

export function criarSql(connectionString: string) {
    const uri = new URL(connectionString);
    const hostLocal = ['localhost', '127.0.0.1', '[::1]'].includes(uri.hostname);
    const tlsRemoto = !hostLocal;
    const negociacaoDireta = tlsRemoto && uri.searchParams.get('sslnegotiation') === 'direct';
    if (tlsRemoto) {
        // O pg prioriza as opções TLS presentes na URI sobre o objeto ssl.
        for (const parametro of ['ssl', 'sslmode', 'sslcert', 'sslkey', 'sslrootcert']) {
            uri.searchParams.delete(parametro);
        }
        if (negociacaoDireta) uri.searchParams.delete('sslnegotiation');
    }
    const pool = new Pool({
        connectionString: uri.toString(),
        ssl: tlsRemoto ? { rejectUnauthorized: false } : undefined,
        sslnegotiation: negociacaoDireta ? 'direct' : undefined,
        max: 5,
        allowExitOnIdle: true,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 10_000,
        enableChannelBinding: true,
    });
    pool.on('error', erro => console.error('Conexão ociosa do PostgreSQL encerrada.', (erro as NodeJS.ErrnoException).code));

    function sql(partes: TemplateStringsArray, ...valores: unknown[]) {
        return new Consulta(pool, parametros => {
            let texto = partes[0];
            for (const [i, valor] of valores.entries()) {
                texto += valor instanceof Consulta ? valor.incluir(parametros, pool) : '$' + parametros.push(valor);
                texto += partes[i + 1];
            }
            return texto;
        });
    }

    sql.query = async (text: string, values?: unknown[]) => (await pool.query({ text, values })).rows;
    sql.transaction = async (consultas: readonly Consulta[]) => {
        const cliente = await pool.connect();
        let descartar = false;
        try {
            await cliente.query('BEGIN');
            const resultados: QueryResultRow[][] = [];
            for (const consulta of consultas) resultados.push(await consulta.executar(cliente));
            await cliente.query('COMMIT');
            return resultados;
        } catch (erro) {
            try { await cliente.query('ROLLBACK'); }
            catch { descartar = true; }
            throw erro;
        } finally {
            cliente.release(descartar);
        }
    };
    return sql;
}

export type SqlPostgres = ReturnType<typeof criarSql>;
