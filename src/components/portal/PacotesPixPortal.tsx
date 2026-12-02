'use client';
import { useState } from 'react';
import { QrCode } from 'lucide-react';
import { acaoPortal, FolhaPortal } from './NavegacaoPortal';
import { pacotesPix } from '@/services/pixWalletService';

export default function PacotesPixPortal() {
    const [pacote, setPacote] = useState(pacotesPix[0]);
    const [aberto, setAberto] = useState(false);
    const [creditosTeste, setCreditosTeste] = useState(0);
    const [aprovado, setAprovado] = useState(false);
    const [copiado, setCopiado] = useState(false);
    const desenvolvimento = process.env.NODE_ENV === 'development';
    const codigoTeste = 'R4-PIX-DEMOSTRACAO-' + pacote.aulas;
    return <section className="grid gap-3 rounded-2xl border border-slate-500/30 p-4">
        <h3 className="font-bold">Comprar Pacote de Aulas (Pix)</h3>
        <div className="grid grid-cols-2 gap-2">
            {pacotesPix.map((item) => <button key={item.aulas} type="button" aria-pressed={pacote.aulas === item.aulas}
                className={acaoPortal + ' aria-pressed:bg-sky-500/15'} onClick={() => setPacote(item)}>{item.titulo}</button>)}
        </div>
        {desenvolvimento && creditosTeste > 0 && <p role="status" className="text-sm">Créditos de teste disponíveis: {creditosTeste}</p>}
        <button type="button" className={acaoPortal + ' r4-acao hover:brightness-110'} onClick={() => {
            setAprovado(false); setCopiado(false); setAberto(true);
        }}>Gerar Pix</button>
        {aberto && <FolhaPortal titulo={pacote.titulo} fechar={() => setAberto(false)}>
            <div className="grid gap-3">
                <p className="text-sm">{desenvolvimento ? 'Valor demonstrativo: R$ 0,00' : 'Valor disponível após a integração do Pix.'}</p>
                <div className="mx-auto grid size-28 place-items-center rounded-xl border border-dashed border-slate-500/50">
                    <QrCode aria-hidden="true" size={64} />
                    <span className="sr-only">Espaço reservado para o QR Code</span>
                </div>
                <p className="text-sm"><strong>Pix Copia e Cola</strong><br />{desenvolvimento ? codigoTeste : 'Indisponível até a ativação do gateway.'}</p>
                <button type="button" disabled={!desenvolvimento} className={acaoPortal + ' disabled:opacity-50'} onClick={async () => {
                    try { await navigator.clipboard.writeText(codigoTeste); setCopiado(true); } catch { setCopiado(false); }
                }}>{copiado ? 'Copiado' : 'Copiar código'}</button>
                <p role="status" className="text-sm">{aprovado ? 'Pagamento de teste aprovado.' : desenvolvimento ? 'Aguardando confirmação do pagamento… (simulação)' : 'Prévia. Nenhuma cobrança foi gerada.'}</p>
                {desenvolvimento && <button type="button" disabled={aprovado} className={acaoPortal + ' disabled:opacity-50'} onClick={() => {
                    if (aprovado) return;
                    setAprovado(true); setCreditosTeste((total) => total + pacote.aulas);
                }}>Simular Aprovação Pix</button>}
            </div>
        </FolhaPortal>}
    </section>;
}
