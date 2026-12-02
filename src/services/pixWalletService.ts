export type PacotePix = { aulas: number; titulo: string };
export type CobrancaPix = {
    id: string;
    valorCentavos: number;
    brCode: string;
    qrImageUrl: string;
};
export type StatusPix = 'aguardando' | 'aprovado' | 'expirado';

/** O servidor deverá criar a cobrança e aplicar o crédito uma única vez pelo webhook.
 * consultarStatus só deve devolver aprovado após a liberação persistida na carteira.
 * onCreditoLiberado serve para recarregar o saldo confirmado, sem calcular crédito no cliente.
 */
export interface PixWalletService {
    criarCobranca(alunoId: number, pacote: PacotePix): Promise<CobrancaPix>;
    consultarStatus(id: string, signal: AbortSignal): Promise<StatusPix>;
}

export async function acompanharPix(servico: PixWalletService, id: string, signal: AbortSignal,
    onCreditoLiberado: () => void | Promise<void>): Promise<StatusPix> {
    const status = await servico.consultarStatus(id, signal);
    if (!signal.aborted && status === 'aprovado') await onCreditoLiberado();
    return status;
}

export const pacotesPix: PacotePix[] = [1, 4, 8, 12].map((aulas) => ({
    aulas, titulo: aulas === 1 ? 'Aula Avulsa' : 'Pacote ' + aulas + ' Aulas',
}));
