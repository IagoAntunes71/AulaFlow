import { sql } from '@/lib/db';

export const avisoIdValido = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export const limiteImagemAviso = 750_000;

let preparo: Promise<unknown> | undefined;
export function prepararImagemAviso() {
    preparo ??= sql`ALTER TABLE r4_avisos_coordenacao
        ADD COLUMN IF NOT EXISTS imagem boolean NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS valido_ate date`
        .catch(erro => { preparo = undefined; throw erro; });
    return preparo;
}

export function storageAviso(id: string, metodo: 'POST' | 'GET' | 'DELETE', imagem?: ArrayBuffer) {
    const url = process.env.SUPABASE_URL;
    const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !chave) throw new Error('Configure SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY.');
    const nome = id + '.webp';
    const destino = new URL('/storage/v1/object/' + (metodo === 'GET' ? 'authenticated/' : '') +
        'comunicados-coordenacao' + (metodo === 'DELETE' ? '' : '/' + nome), url);
    const tipo = imagem ? 'image/webp' : metodo === 'DELETE' ? 'application/json' : undefined;
    return fetch(destino, {
        method: metodo, cache: 'no-store', signal: AbortSignal.timeout(12000),
        headers: { Authorization: 'Bearer ' + chave, apikey: chave, ...(tipo ? { 'Content-Type': tipo } : {}) },
        body: metodo === 'DELETE' ? JSON.stringify({ prefixes: [nome] }) : imagem,
    });
}
