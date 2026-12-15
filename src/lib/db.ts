import { criarSql, type SqlPostgres } from './db-postgres';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('A variável DATABASE_URL não está definida.');

const cache = globalThis as typeof globalThis & { aulaFlowSql?: SqlPostgres };
export const sql = cache.aulaFlowSql ?? criarSql(url);
if (process.env.NODE_ENV !== 'production') cache.aulaFlowSql = sql;
