'use client';

import { useRef, useState } from 'react';
import { QrCode, Wallet } from 'lucide-react';
import { acaoPortal, FolhaPortal } from './NavegacaoPortal';
import { acompanharPix, cotarPacoteDemo, pacotesPix, type PixWalletService } from '@/services/pixWalletService';

export default function PacotesPixPortal({ destino, fechar, formatar, onCreditoTeste }: {
    destino: string; fechar: () => void; formatar: (valor: number) => string; onCreditoTeste: (aulas: number) => void;
}) {
    const [pacote, setPacote] = useState(pacotesPix[0]);
    const [pagamento, setPagamento] = useState(false);
    const [aprovado, setAprovado] = useState(false);
    const [copia, setCopia] = useState('');
    const simulacaoConfirmada = useRef(false);
    const dev = process.env.NODE_ENV === 'development';
    const codigo = 'R4-PIX-DEMOSTRACAO-' + pacote.aulas;
    const { unitario, total, economia } = cotarPacoteDemo(pacote.aulas);
    async function simularAprovacao() {
        if (!dev || simulacaoConfirmada.current) return;
        simulacaoConfirmada.current = true;
        const simulador: PixWalletService = {
            criarCobranca: async () => ({ id: codigo, brCode: codigo, qrImageUrl: '', valorCentavos: total }),
            consultarStatus: async () => 'aprovado',
        };
        const cobranca = await simulador.criarCobranca(0, pacote);
        const status = await acompanharPix(simulador, cobranca.id, new AbortController().signal,
            () => onCreditoTeste(pacote.aulas));
        setAprovado(status === 'aprovado');
    }
    return <FolhaPortal titulo="Comprar Créditos via Pix" fechar={fechar}>
        <div className="grid gap-4">
            <div className="flex items-center gap-3 rounded-xl border border-slate-500/30 p-3">
                <Wallet size={20} className="shrink-0 text-sky-500" />
                <div><p className="text-xs">Carteira de destino</p><strong className="text-sm">{destino}</strong></div>
            </div>
            <div className="rounded-2xl bg-sky-500/10 p-4 text-center">
                <p className="text-xs">Valor ilustrativo</p>
                <strong className="block text-3xl font-black tabular-nums">{formatar(total)}</strong>
                <p className="text-sm">{pacote.aulas} {pacote.aulas === 1 ? 'aula' : 'aulas'} · {formatar(unitario)} por aula</p>
                {economia > 0 && <p className="mt-1 text-xs">Economia ilustrativa de {formatar(economia)}</p>}
            </div>
            {!pagamento ? <>
                <div role="group" aria-label="Pacote de aulas" className="grid grid-cols-2 gap-2">
                    {pacotesPix.map((item) => <button key={item.aulas} type="button" aria-pressed={pacote.aulas === item.aulas}
                        className={acaoPortal + ' transition-colors duration-200 aria-pressed:border-sky-500 aria-pressed:bg-sky-500/15'}
                        onClick={() => setPacote(item)}>{item.titulo}</button>)}
                </div>
                <button type="button" className={acaoPortal + ' r4-acao hover:brightness-110'} onClick={() => setPagamento(true)}>Gerar QR Code Pix</button>
            </> : <>
                <div className="mx-auto grid size-28 place-items-center rounded-xl border border-dashed border-slate-500/60">
                    <QrCode aria-label="QR Code ilustrativo" size={64} />
                </div>
                <p role="status" className="text-sm">{aprovado ? 'Pagamento de teste aprovado.' : dev ? 'Aguardando confirmação do pagamento de teste…' : 'Prévia do Pix. A emissão ainda depende do gateway.'}</p>
                {dev && <code className="break-all text-xs">{codigo}</code>}
                <button type="button" disabled={!dev} className={acaoPortal + ' disabled:opacity-50'} onClick={async () => {
                    try { await navigator.clipboard.writeText(codigo); setCopia('Código copiado.'); }
                    catch { setCopia('Não foi possível copiar o código.'); }
                }}>Pix Copia e Cola</button>
                {copia && <p role="status" className="text-xs">{copia}</p>}
                {dev && <button type="button" disabled={aprovado} className={acaoPortal + ' disabled:opacity-50'} onClick={() => void simularAprovacao()}>Simular Aprovação Pix</button>}
                <button type="button" className={acaoPortal} onClick={() => { setPagamento(false); simulacaoConfirmada.current = false; setAprovado(false); setCopia(''); }}>Voltar aos pacotes</button>
            </>}
        </div>
    </FolhaPortal>;
}
