export type PacotePix = { aulas: number; titulo: string };
export type CobrancaPix = { id: string; valorCentavos: number; creditoCentavos: number; brCode: string; simulacao: boolean };
export type StatusPix = 'aguardando' | 'aprovado';

export const pacotesPix: PacotePix[] = [1, 4, 8, 12].map((aulas) => ({
    aulas, titulo: aulas === 1 ? 'Aula Avulsa' : 'Pacote ' + aulas + ' Aulas',
}));

export function cotarPacote(aulas: number, avulso: number) {
    const desconto = aulas >= 8 ? 15 : aulas >= 4 ? 10 : 0;
    const unitario = Math.round(avulso * (100 - desconto) / 100);
    return { unitario, total: unitario * aulas, economia: (avulso - unitario) * aulas };
}

const rota = '/api/financeiro-r4/pacotes';

async function resposta<T>(res: Response): Promise<T> {
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Não foi possível consultar o Pix.');
    return json;
}

export const pixWalletService = {
    criarCobranca: async (pacote: PacotePix, mes: string, signal: AbortSignal) => resposta<CobrancaPix>(await fetch(rota, {
        method: 'POST', signal, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ aulas: pacote.aulas, mes }),
    })),
    // O webhook futuro deve validar a notificação no PSP antes de chamar r4_confirmar_pix_pacote.
    // O status só muda depois de a recarga ser registrada na mesma transação.
    consultarStatus: async (id: string, signal: AbortSignal) =>
        resposta<{ status: StatusPix }>(await fetch(rota + '?id=' + encodeURIComponent(id), { signal, cache: 'no-store' })),
};
