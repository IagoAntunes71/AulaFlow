import { sql } from '@/lib/db';
import { buscarFamiliaPorTelefone, lerSessaoCliente } from '@/lib/cliente-auth';

export async function contaPushAluno() {
    const sessao = await lerSessaoCliente();
    return sessao ? (await buscarFamiliaPorTelefone(sessao.telefone)).responsavelId : null;
}

export async function avisoCoordenacaoPendente(conta: number) {
    const [aviso] = await sql`WITH ultimo AS (
        SELECT id,titulo,mensagem, to_jsonb(a)->>'imagem' = 'true' AS imagem,
            (to_jsonb(a)->>'valido_ate')::date AS valido_ate
        FROM r4_avisos_coordenacao a
        WHERE (a.publico='portal' OR (a.publico='especificos' AND ${conta}=ANY(a.contas_alunos)))
        ORDER BY criado_em DESC,id DESC LIMIT 1
    ) SELECT id,titulo,mensagem,imagem FROM ultimo u
        WHERE (u.valido_ate IS NULL OR u.valido_ate >= (now() AT TIME ZONE 'America/Bahia')::date)
        AND NOT EXISTS (SELECT 1 FROM r4_avisos_coordenacao_lidos l WHERE l.responsavel_id=${conta} AND l.aviso_id=u.id)`;
    return aviso ?? null;
}

// Limita as conexões de saída aos serviços de entrega usados pelos navegadores.
export function endpointPushAlunoValido(valor: unknown): valor is string {
    if (typeof valor !== 'string' || valor.length > 2048) return false;
    try {
        const url = new URL(valor);
        const host = url.hostname;
        return url.protocol === 'https:' && !url.username && !url.password && !url.port && !url.hash &&
            (host === 'fcm.googleapis.com' || host === 'updates.push.services.mozilla.com' ||
            host === 'web.push.apple.com' || host.endsWith('.push.apple.com') ||
            host.endsWith('.notify.windows.com'));
    } catch {
        return false;
    }
}
