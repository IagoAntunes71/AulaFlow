import { readFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { parse } from 'dotenv';
import pg from 'pg';

const ident = value => '"' + value.replaceAll('"', '""') + '"';
const literal = value => "'" + value.replaceAll("'", "''") + "'";
const qualified = row => ident(row.schema) + '.' + ident(row.name);
const userSchema = "n.nspname = 'public'";
const standalone = (catalog, alias) => `NOT EXISTS (SELECT FROM pg_depend
    WHERE classid='${catalog}'::regclass AND objid=${alias}.oid AND deptype='e')`;
let phase = 'Conexão';
const retryable = new Set(['ECONNRESET', 'ETIMEDOUT', 'EPIPE', 'ECONNREFUSED', '08006', '57P01']);

function client(value, allowedHost, label) {
    const url = new URL(value);
    if (!['postgres:', 'postgresql:'].includes(url.protocol) || !allowedHost.test(url.hostname)) {
        throw new Error('Use a URI do Neon como origem e a URI do Supabase como destino.');
    }
    const direct = url.searchParams.get('sslnegotiation') === 'direct';
    for (const key of ['ssl', 'sslmode', 'sslcert', 'sslkey', 'sslrootcert', 'sslnegotiation']) {
        url.searchParams.delete(key);
    }
    const db = new pg.Client({
        connectionString: url.href,
        ssl: { rejectUnauthorized: false },
        sslnegotiation: direct ? 'direct' : undefined,
        connectionTimeoutMillis: 15_000,
        keepAlive: true,
        keepAliveInitialDelayMillis: 10_000,
    });
    let connectionError;
    db.on('error', error => {
        connectionError ??= error;
        connectionError.migrationContext ??= `${label} · ${phase} · conexão interrompida`;
    });
    const query = db.query.bind(db);
    db.query = async (sql, args) => {
        if (connectionError) throw connectionError;
        try {
            return await query(sql, args);
        } catch (error) {
            if (connectionError) throw connectionError;
            const command = /^\s*(CREATE(?: OR REPLACE)?(?: UNIQUE)? (?:FUNCTION|PROCEDURE|TABLE|TYPE|SEQUENCE|INDEX|TRIGGER|POLICY|VIEW|SCHEMA)|ALTER TABLE|ALTER SEQUENCE|DROP TRIGGER|INSERT INTO|LOCK TABLE|DECLARE|FETCH|CLOSE|SELECT|BEGIN|SET|COMMIT|ROLLBACK)\b/i.exec(sql);
            const line = new Error().stack?.match(/migrar-supabase\.mjs:(\d+):\d+\)?\s*(?:\n|$)/g)?.at(1);
            const position = Number(error.position);
            const token = Number.isInteger(position) && position > 0
                ? sql.slice(position - 1).match(/^(?:[(),.;]|[a-z_]+)/i)?.[0]
                : undefined;
            const sqlKeywords = /^(?:[(),.;]|AS|ADD|ALTER|ALWAYS|CHECK|CREATE|DEFAULT|EXISTS|FROM|GENERATED|IDENTITY|INDEX|INTO|NOT|NULL|ON|OR|SELECT|SET|TABLE|TO|VALUES|VIRTUAL|WITH|WHERE)$/i;
            error.migrationContext = [
                label,
                phase,
                command?.[1].toUpperCase(),
                line?.match(/:(\d+):\d+/)?.[1] && `linha ${line.match(/:(\d+):\d+/)[1]}`,
                position > 0 && `posição SQL ${position}`,
                token && sqlKeywords.test(token) && `próximo de ${token.toUpperCase()}`,
            ].filter(Boolean).join(' · ');
            throw error;
        }
    };
    return db;
}

async function rows(db, sql, args) {
    return (await db.query(sql, args)).rows;
}

async function migrate(source, target) {
    phase = 'Listar objetos de public';
    const relations = await rows(source, `
        SELECT c.oid, n.nspname AS schema, c.relname AS name, c.relkind,
            c.relrowsecurity, c.relforcerowsecurity, c.reloptions
        FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
        WHERE ${userSchema} AND c.relkind IN ('r','p','v','m','f')
            AND ${standalone('pg_class', 'c')} ORDER BY 2,3`);
    const tables = relations.filter(relation => relation.relkind === 'r');
    const views = relations.filter(relation => relation.relkind === 'v');
    if (!tables.length) throw new Error('Nenhuma tabela encontrada na origem.');
    const [unsupported] = await rows(source, `SELECT
        EXISTS (SELECT FROM pg_inherits i JOIN pg_class c ON c.oid=i.inhrelid
            WHERE c.relnamespace='public'::regnamespace) AS inheritance,
        EXISTS (SELECT FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
            WHERE ${userSchema} AND p.prokind='a' AND ${standalone('pg_proc', 'p')}) AS aggregates,
        EXISTS (SELECT FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace
            WHERE ${userSchema} AND ${standalone('pg_type', 't')}
            AND (t.typtype IN ('d','r','m','b') AND NOT EXISTS
                (SELECT FROM pg_type element WHERE element.typarray=t.oid)
                OR EXISTS (SELECT FROM pg_class c WHERE c.oid=t.typrelid AND c.relkind='c'))) AS custom_types`);
    const unsupportedKinds = Object.keys(unsupported).filter(key => unsupported[key]);
    const unsupportedTables = relations.filter(relation => !['r', 'v'].includes(relation.relkind)).map(qualified);
    if (unsupportedKinds.length || unsupportedTables.length) {
        throw new Error(`Objetos de public sem suporte: ${[...unsupportedKinds, ...unsupportedTables].join(', ')}.`);
    }
    await target.query('CREATE SCHEMA IF NOT EXISTS public');
    phase = 'Restaurar enums';
    for (const type of await rows(source, `SELECT n.nspname AS schema,t.typname AS name,
        array_agg(e.enumlabel::text ORDER BY e.enumsortorder) AS labels
        FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace JOIN pg_enum e ON e.enumtypid=t.oid
        WHERE ${userSchema} AND ${standalone('pg_type', 't')} GROUP BY 1,2`)) {
        phase = `Restaurar enum ${qualified(type)}`;
        const existing = await rows(target, `SELECT e.enumlabel::text AS label FROM pg_enum e
            WHERE e.enumtypid=to_regtype($1) ORDER BY e.enumsortorder`, [qualified(type)]);
        if (existing.length) {
            if (JSON.stringify(existing.map(row => row.label)) !== JSON.stringify(type.labels)) {
                throw new Error(`Enum incompatível no destino: ${qualified(type)}.`);
            }
            continue;
        }
        await target.query(`CREATE TYPE ${qualified(type)} AS ENUM (${type.labels.map(literal).join(', ')})`);
    }
    phase = 'Listar sequências';
    const sequences = await rows(source, `SELECT n.nspname AS schema,c.relname AS name,
        format_type(s.seqtypid,NULL) AS type,s.seqstart,s.seqincrement,s.seqmin,s.seqmax,s.seqcache,s.seqcycle,
        d.refobjid AS owner_oid,a.attname AS owner_column,d.deptype
        FROM pg_sequence s JOIN pg_class c ON c.oid=s.seqrelid JOIN pg_namespace n ON n.oid=c.relnamespace
        LEFT JOIN pg_depend d ON d.classid='pg_class'::regclass AND d.objid=c.oid
            AND d.refclassid='pg_class'::regclass AND d.refobjsubid>0 AND d.deptype IN ('a','i')
        LEFT JOIN pg_attribute a ON a.attrelid=d.refobjid AND a.attnum=d.refobjsubid
        WHERE ${userSchema} AND ${standalone('pg_class', 'c')}`);
    const sequenceOptions = seq => `INCREMENT BY ${seq.seqincrement} MINVALUE ${seq.seqmin}
        MAXVALUE ${seq.seqmax} START WITH ${seq.seqstart} CACHE ${seq.seqcache}
        ${seq.seqcycle ? 'CYCLE' : 'NO CYCLE'}`;
    for (const seq of sequences.filter(s => s.deptype !== 'i')) {
        phase = `Criar sequência ${qualified(seq)}`;
        await target.query(`CREATE SEQUENCE IF NOT EXISTS ${qualified(seq)} AS ${seq.type} ${sequenceOptions(seq)}`);
    }
    for (const table of tables) {
        phase = `Criar ou conferir tabela ${qualified(table)}`;
        const columnQuery = `SELECT a.attname,format_type(a.atttypid,a.atttypmod) AS type,
            a.attnotnull,a.attidentity,a.attgenerated,pg_get_expr(d.adbin,d.adrelid) AS expression,
            CASE WHEN a.attcollation<>t.typcollation THEN
                quote_ident(n.nspname)||'.'||quote_ident(c.collname) END AS collation
            FROM pg_attribute a JOIN pg_type t ON t.oid=a.atttypid
            LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
            LEFT JOIN pg_collation c ON c.oid=a.attcollation LEFT JOIN pg_namespace n ON n.oid=c.collnamespace
            WHERE a.attrelid=$1 AND a.attnum>0 AND NOT a.attisdropped ORDER BY a.attnum`;
        table.columns = await rows(source, columnQuery, [table.oid]);
        const [existing] = await rows(target, `SELECT c.oid, c.relkind FROM pg_class c
            WHERE c.oid=to_regclass($1)`, [qualified(table)]);
        if (existing) {
            if (existing.relkind !== 'r') throw new Error(`Objeto incompatível: ${qualified(table)}.`);
            await target.query(`LOCK TABLE ${qualified(table)} IN ACCESS EXCLUSIVE MODE`);
            const [state] = await rows(target, `SELECT EXISTS (SELECT FROM ${qualified(table)}) AS populated`);
            if (state.populated) throw new Error(`A tabela ${qualified(table)} já contém dados no destino.`);
            const existingColumns = await rows(target, columnQuery, [existing.oid]);
            if (JSON.stringify(existingColumns) !== JSON.stringify(table.columns)) {
                throw new Error(`Colunas incompatíveis no destino: ${qualified(table)}.`);
            }
            table.targetOid = existing.oid;
            continue;
        }
        const definitions = table.columns.map(c => `${ident(c.attname)} ${c.type}
            ${c.collation ? 'COLLATE ' + c.collation : ''} ${c.attnotnull ? 'NOT NULL' : ''}
            ${c.attgenerated ? 'GENERATED ALWAYS AS (' + c.expression + ') ' +
                (c.attgenerated === 's' ? 'STORED' : 'VIRTUAL') : ''}`);
        const storage = table.reloptions?.length ? ' WITH (' + table.reloptions.join(', ') + ')' : '';
        await target.query(`CREATE TABLE IF NOT EXISTS ${qualified(table)} (${definitions.join(',')})${storage}`);
    }
    phase = 'Listar funções e procedimentos';
    for (const { ddl, signature } of await rows(source, `SELECT pg_get_functiondef(p.oid) AS ddl,
        p.oid::regprocedure::text AS signature
        FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
        WHERE ${userSchema} AND p.prokind IN ('f','p','w') AND ${standalone('pg_proc', 'p')}`)) {
        phase = `Restaurar rotina ${signature}`;
        await target.query(ddl);
    }
    for (const table of tables) {
        if (table.targetOid) continue;
        for (const column of table.columns) {
            phase = `Restaurar default ou identidade de ${qualified(table)}.${ident(column.attname)}`;
            const prefix = `ALTER TABLE ${qualified(table)} ALTER COLUMN ${ident(column.attname)}`;
            if (column.attidentity) {
                const seq = sequences.find(s => s.owner_oid === table.oid && s.owner_column === column.attname);
                const mode = column.attidentity === 'a' ? 'ALWAYS' : 'BY DEFAULT';
                await target.query(`${prefix} ADD GENERATED ${mode} AS IDENTITY
                    (SEQUENCE NAME ${qualified(seq)} ${sequenceOptions(seq)})`);
            } else if (column.expression && !column.attgenerated) {
                await target.query(`${prefix} SET DEFAULT ${column.expression}`);
            }
        }
    }

    phase = 'Listar restrições';
    const oids = tables.map(t => t.oid);
    // NOT NULL is already restored from pg_attribute.attnotnull in the column definition.
    const constraints = await rows(source, `SELECT k.conrelid,k.confrelid,k.contype,k.conname,
        pg_get_constraintdef(k.oid) AS ddl FROM pg_constraint k
        WHERE k.conrelid=ANY($1::oid[]) AND k.contype <> 'n'
        ORDER BY k.oid`, [oids]);
    const foreign = constraints.filter(k => k.contype === 'f');
    const byOid = new Map(tables.map(t => [t.oid, t]));
    const existingKeys = new Set();
    const triggerStates = new Map();
    for (const table of tables.filter(row => row.targetOid)) {
        phase = `Conferir restrições e triggers de ${qualified(table)}`;
        const current = await rows(target, `SELECT contype,conname,pg_get_constraintdef(oid) AS ddl
            FROM pg_constraint WHERE conrelid=$1 AND contype <> 'n'`, [table.targetOid]);
        for (const key of current) {
            if (!constraints.some(sourceKey => sourceKey.conrelid === table.oid &&
                sourceKey.conname === key.conname && sourceKey.ddl === key.ddl)) {
                throw new Error(`Restrição incompatível em ${qualified(table)}: ${key.conname}.`);
            }
            if (key.contype === 'f') {
                await target.query(`ALTER TABLE ${qualified(table)} DROP CONSTRAINT ${ident(key.conname)}`);
            } else {
                existingKeys.add(JSON.stringify([table.oid, key.conname]));
            }
        }
        const triggers = await rows(target, `SELECT tgname,tgenabled FROM pg_trigger
            WHERE tgrelid=$1 AND NOT tgisinternal`, [table.targetOid]);
        triggerStates.set(table.oid, triggers);
        await target.query(`ALTER TABLE ${qualified(table)} DISABLE TRIGGER USER`);
    }
    const pending = new Map(tables.map(table => [table.oid, table]));
    while (pending.size) {
        const ready = [...pending.values()].filter(table => !foreign.some(key =>
            key.conrelid === table.oid && key.confrelid !== table.oid && pending.has(key.confrelid)));
        // Cycles are safe because all foreign keys are created after the copy.
        for (const table of ready.length ? ready : [[...pending.values()][0]]) {
            await copyTable(source, target, table);
            pending.delete(table.oid);
        }
    }

    const addConstraint = async key => {
        if (existingKeys.has(JSON.stringify([key.conrelid, key.conname]))) return;
        const table = qualified(byOid.get(key.conrelid));
        phase = `Restaurar restrição ${ident(key.conname)} em ${table}`;
        await target.query(`ALTER TABLE ${table} ADD CONSTRAINT ${ident(key.conname)} ${key.ddl}`);
    };
    for (const key of constraints.filter(k => k.contype !== 'f')) await addConstraint(key);
    phase = 'Listar índices';
    for (const { ddl, index_name } of await rows(source, `SELECT pg_get_indexdef(i.indexrelid) AS ddl,
        i.indexrelid::regclass::text AS index_name FROM pg_index i
        WHERE i.indrelid=ANY($1::oid[]) AND NOT EXISTS (SELECT FROM pg_constraint k
            WHERE k.conindid=i.indexrelid AND k.contype IN ('p','u','x'))`, [oids])) {
        phase = `Restaurar índice ${index_name}`;
        await target.query(ddl.replace(/^CREATE (UNIQUE )?INDEX /, 'CREATE $1INDEX IF NOT EXISTS '));
        const [restored] = await rows(target, 'SELECT pg_get_indexdef(to_regclass($1)) AS ddl', [index_name]);
        if (restored.ddl !== ddl) throw new Error(`Índice incompatível no destino: ${index_name}.`);
    }
    for (const key of foreign) await addConstraint(key);
    phase = 'Listar triggers';
    const triggerModes = { O: 'ENABLE', D: 'DISABLE', A: 'ENABLE ALWAYS', R: 'ENABLE REPLICA' };
    for (const trigger of await rows(source, `SELECT t.tgrelid,t.tgname,t.tgenabled,pg_get_triggerdef(t.oid) AS ddl
        FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgrelid=ANY($1::oid[])`, [oids])) {
        phase = `Restaurar trigger ${ident(trigger.tgname)} em ${qualified(byOid.get(trigger.tgrelid))}`;
        const existing = triggerStates.get(trigger.tgrelid)?.find(row => row.tgname === trigger.tgname);
        if (existing) {
            await target.query(`DROP TRIGGER ${ident(trigger.tgname)} ON ${qualified(byOid.get(trigger.tgrelid))}`);
            existing.restored = true;
        }
        await target.query(trigger.ddl);
        const mode = triggerModes[trigger.tgenabled];
        if (mode) await target.query(`ALTER TABLE ${qualified(byOid.get(trigger.tgrelid))}
            ${mode} TRIGGER ${ident(trigger.tgname)}`);
    }
    for (const [oid, triggers] of triggerStates) {
        for (const trigger of triggers.filter(row => !row.restored)) {
            await target.query(`ALTER TABLE ${qualified(byOid.get(oid))}
                ${triggerModes[trigger.tgenabled]} TRIGGER ${ident(trigger.tgname)}`);
        }
    }
    for (const table of tables) {
        phase = `Restaurar políticas de ${qualified(table)}`;
        const policyQuery = `SELECT p.polname,p.polcmd,p.polpermissive,
            ARRAY(SELECT CASE WHEN role_oid=0 THEN 'PUBLIC' ELSE quote_ident(pg_get_userbyid(role_oid)) END
                FROM unnest(p.polroles) AS roles(role_oid) ORDER BY 1) AS roles,
            pg_get_expr(p.polqual,p.polrelid) AS using_expression,
            pg_get_expr(p.polwithcheck,p.polrelid) AS check_expression
            FROM pg_policy p WHERE p.polrelid=$1 ORDER BY p.polname`;
        const policies = await rows(source, policyQuery, [table.oid]);
        const existingPolicies = table.targetOid ? await rows(target, policyQuery, [table.targetOid]) : [];
        for (const policy of existingPolicies) {
            if (!policies.some(original => JSON.stringify(original) === JSON.stringify(policy))) {
                throw new Error(`Política incompatível em ${qualified(table)}: ${policy.polname}.`);
            }
        }
        const commands = { '*': 'ALL', r: 'SELECT', a: 'INSERT', w: 'UPDATE', d: 'DELETE' };
        for (const policy of policies.filter(row => !existingPolicies.some(p => p.polname === row.polname))) {
            await target.query(`CREATE POLICY ${ident(policy.polname)} ON ${qualified(table)}
                AS ${policy.polpermissive ? 'PERMISSIVE' : 'RESTRICTIVE'} FOR ${commands[policy.polcmd]}
                TO ${policy.roles.join(', ')}
                ${policy.using_expression ? 'USING (' + policy.using_expression + ')' : ''}
                ${policy.check_expression ? 'WITH CHECK (' + policy.check_expression + ')' : ''}`);
        }
        if (table.relrowsecurity) await target.query(`ALTER TABLE ${qualified(table)} ENABLE ROW LEVEL SECURITY`);
        if (table.relforcerowsecurity) await target.query(`ALTER TABLE ${qualified(table)} FORCE ROW LEVEL SECURITY`);
    }
    for (const seq of sequences) {
        phase = `Ajustar sequência ${qualified(seq)}`;
        if (seq.deptype === 'a') {
            await target.query(`ALTER SEQUENCE ${qualified(seq)} OWNED BY
                ${qualified(byOid.get(seq.owner_oid))}.${ident(seq.owner_column)}`);
        }
        const [state] = await rows(source, `SELECT last_value::text,is_called FROM ${qualified(seq)}`);
        await target.query('SELECT setval($1::regclass,$2::bigint,$3::boolean)',
            [qualified(seq), state.last_value, state.is_called]);
    }

    await restoreViews(source, target, views);

    const comparison = [];
    for (const table of tables) {
        phase = `Conferir contagem de ${qualified(table)}`;
        const count = `SELECT count(*)::text AS total FROM ${qualified(table)}`;
        const [[neon], [supabase]] = await Promise.all([rows(source, count), rows(target, count)]);
        comparison.push({ Tabela: qualified(table), Neon: neon.total, Supabase: supabase.total,
            Igual: neon.total === supabase.total });
    }
    console.table(comparison);
    if (comparison.some(table => !table.Igual)) throw new Error('As contagens de linhas divergem.');
}

async function restoreViews(source, target, views) {
    if (!views.length) return;
    phase = 'Listar dependências das views';
    const oids = views.map(view => view.oid);
    const dependencies = await rows(source, `
        SELECT DISTINCT r.ev_class AS view_oid, d.refobjid AS dependency_oid
        FROM pg_rewrite r JOIN pg_depend d ON d.classid='pg_rewrite'::regclass AND d.objid=r.oid
        WHERE r.rulename='_RETURN' AND r.ev_class=ANY($1::oid[])
            AND d.refclassid='pg_class'::regclass AND d.refobjid=ANY($1::oid[])
            AND d.refobjid<>r.ev_class`, [oids]);
    const pending = new Map(views.map(view => [view.oid, view]));
    while (pending.size) {
        const ready = [...pending.values()].filter(view => !dependencies.some(dependency =>
            dependency.view_oid === view.oid && pending.has(dependency.dependency_oid)));
        if (!ready.length) throw new Error('Dependência circular entre views de public.');
        for (const view of ready) {
            phase = `Restaurar view ${qualified(view)}`;
            const [definition] = await rows(source, `SELECT pg_get_viewdef($1::oid) AS sql,
                ARRAY(SELECT attname::text FROM pg_attribute WHERE attrelid=$1::oid
                    AND attnum>0 AND NOT attisdropped ORDER BY attnum) AS columns`, [view.oid]);
            const columns = definition.columns.map(ident).join(', ');
            const options = view.reloptions?.length ? ` WITH (${view.reloptions.join(', ')})` : '';
            await target.query(`CREATE OR REPLACE VIEW ${qualified(view)} (${columns})${options} AS ${definition.sql}`);
            pending.delete(view.oid);
            console.log(`View recriada: ${qualified(view)}`);
        }
    }
}

async function copyTable(source, target, table) {
    phase = `Copiar linhas de ${qualified(table)}`;
    const columns = table.columns.filter(c => !c.attgenerated).map(c => ident(c.attname));
    const fields = columns.map(c => `${c}::text`).join(',');
    await source.query(`DECLARE migration_rows NO SCROLL CURSOR FOR
        SELECT ARRAY[${fields}]::text[] AS values FROM ${qualified(table)}`);
    const batchSize = Math.min(200, Math.floor(65_000 / Math.max(1, columns.length)));
    while (true) {
        const batch = await rows(source, `FETCH FORWARD ${batchSize} FROM migration_rows`);
        if (!batch.length) break;
        if (!columns.length) {
            for (let i = 0; i < batch.length; i++) {
                await target.query(`INSERT INTO ${qualified(table)} DEFAULT VALUES`);
            }
            continue;
        }
        // Text round-trips avoid converting bigint, numeric, timestamps or JSON through JS values.
        const params = [];
        const tuples = batch.map(row => '(' + row.values.map(value => '$' + params.push(value)).join(',') + ')');
        await target.query(`INSERT INTO ${qualified(table)} (${columns.join(',')}) OVERRIDING SYSTEM VALUE
            VALUES ${tuples.join(',')}`, params);
    }
    await source.query('CLOSE migration_rows');
}

async function main() {
    if (!process.argv[2]) throw new Error('Uso: node migrar-supabase.mjs "<URI do Supabase>"');
    const { DATABASE_URL } = parse(readFileSync(new URL('./.env.local', import.meta.url)));
    if (!DATABASE_URL) throw new Error('DATABASE_URL não encontrada em .env.local.');
    for (let attempt = 1; attempt <= 3; attempt++) {
        try {
            await runMigration(DATABASE_URL, process.argv[2]);
            return;
        } catch (error) {
            if (error.commitSent || !retryable.has(error.code) || attempt === 3) throw error;
            console.error(`Conexão interrompida (${error.code}) em ${error.migrationContext ?? phase}. Nova tentativa ${attempt + 1}/3.`);
            await delay(1_000 * attempt);
        }
    }
}

async function runMigration(from, to) {
    const source = client(from, /\.neon\.tech$/, 'Neon');
    const target = client(to, /\.supabase\.(com|co)$/, 'Supabase');
    const settings = `SET LOCAL search_path TO pg_catalog; SET LOCAL row_security TO off;
        SET LOCAL DateStyle TO 'ISO, YMD'; SET LOCAL IntervalStyle TO postgres;
        SET LOCAL standard_conforming_strings TO on; SET LOCAL extra_float_digits TO 3`;
    let transactionStarted = false;
    let commitSent = false;
    try {
        phase = 'Conectar ao Neon';
        await source.connect();
        phase = 'Conectar ao Supabase';
        await target.connect();
        phase = 'Configurar transações';
        await source.query(`BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; ${settings}`);
        await target.query('BEGIN');
        transactionStarted = true;
        await target.query(`${settings}; SET LOCAL check_function_bodies TO off`);
        await migrate(source, target);
        phase = 'Confirmar transação';
        commitSent = true;
        await target.query('COMMIT');
        console.log('Migração confirmada. As contagens conferem para todas as tabelas.');
    } catch (error) {
        error.commitSent = commitSent;
        error.migrationContext ??= phase;
        if (transactionStarted) await target.query('ROLLBACK').catch(() => {});
        throw error;
    } finally {
        await Promise.allSettled([source.end(), target.end()]);
    }
}

main().catch(error => {
    console.error(error.code === '42P07' || error.code === '42710'
        ? 'Já existem objetos com os mesmos nomes no destino. Use um destino sem o esquema da aplicação.'
        : error.code ? `Falha de conexão ou SQL (código ${error.code}).` : error.message);
    if (error.migrationContext) console.error(error.migrationContext);
    if (error.commitSent && retryable.has(error.code)) {
        console.error('A conexão caiu durante a confirmação. Confira as tabelas do destino antes de executar novamente.');
    }
    process.exitCode = 1;
});
