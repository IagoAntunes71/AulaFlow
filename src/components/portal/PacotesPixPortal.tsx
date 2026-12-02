'use client';

import { useEffect, useRef, useState } from 'react';
import { simularAvisoCredito } from '@/services/pushNotificationService';
import { Wallet } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { acaoPortal, FolhaPortal } from './NavegacaoPortal';
import { cotarPacote, pacotesPix, pixWalletService, type CobrancaPix } from '@/services/pixWalletService';

export default function PacotesPixPortal({ destino, fechar, formatar, avulso, onCredito, onCreditoTeste }: {
    destino: string; fechar: () => void; formatar: (valor: number) => string; avulso: number;
    onCredito: () => void; onCreditoTeste: (valor: number) => void;
}) {
    const [pacote, setPacote] = useState(pacotesPix[0]);
    const [cobranca, setCobranca] = useState<CobrancaPix | null>(null);
    const [gerando, setGerando] = useState(false);
    const [aprovado, setAprovado] = useState(false);
    const [copia, setCopia] = useState('');
    const [erro, setErro] = useState('');
    const pedido = useRef<AbortController | null>(null);
    const aoCreditar = useRef(onCredito);
    useEffect(() => { aoCreditar.current = onCredito; }, [onCredito]);
    useEffect(() => () => pedido.current?.abort(), []);
    useEffect(() => {
        if (!cobranca || cobranca.simulacao || aprovado) return;
        const controle = new AbortController();
        let timer: ReturnType<typeof setTimeout>;
        const consultar = async () => {
            try {
                const { status } = await pixWalletService.consultarStatus(cobranca.id, controle.signal);
                if (controle.signal.aborted) return;
                if (status === 'aprovado') {
                    setAprovado(true);
                    setErro('');
                    aoCreditar.current();
                    return;
                }
                setErro('');
            } catch {
                if (!controle.signal.aborted) setErro('Consulta temporariamente indisponível. Tentando novamente…');
            }
            if (!controle.signal.aborted) timer = setTimeout(consultar, 5000);
        };
        timer = setTimeout(consultar, 5000);
        return () => { controle.abort(); clearTimeout(timer); };
    }, [cobranca, aprovado]);

    async function gerar() {
        if (pedido.current) return;
        const controle = new AbortController();
        pedido.current = controle;
        setGerando(true);
        setErro('');
        try {
            const resultado = await pixWalletService.criarCobranca(pacote, controle.signal);
            if (!controle.signal.aborted) setCobranca(resultado);
        } catch (falha) {
            if (!controle.signal.aborted) setErro(falha instanceof Error ? falha.message : 'Não foi possível gerar o Pix.');
        } finally {
            pedido.current = null;
            if (!controle.signal.aborted) setGerando(false);
        }
    }

    const cotacao = cotarPacote(pacote.aulas, avulso);
    const total = cobranca?.valorCentavos ?? cotacao.total;
    const unitario = total / pacote.aulas;
    const whatsapp = process.env.NEXT_PUBLIC_R4_WHATSAPP?.replace(/\D/g, '');
    const mensagem = cobranca ? `Olá! Segue o comprovante do Pix do AulaFlow. Responsável: ${destino}. Pacote: ${pacote.titulo}. Valor: ${formatar(total)}. Código da cobrança: ${cobranca.id}.` : '';
    const economia = (cobranca?.creditoCentavos ?? avulso * pacote.aulas) - total;

    return <FolhaPortal titulo="Comprar Créditos via Pix" fechar={fechar}>
        <div className="grid gap-4">
            <div className="flex items-center gap-3 rounded-xl border border-slate-500/30 p-3">
                <Wallet size={20} className="shrink-0 text-sky-500" />
                <div><strong className="text-sm">Carteira Unificada da Família • Responsável: {destino}</strong>
                    <p className="text-xs opacity-80">Créditos válidos para todos os alunos vinculados</p></div>
            </div>
            <div className="rounded-2xl bg-sky-500/10 p-4 text-center">
                <strong className="block text-2xl font-black tabular-nums">Você paga {formatar(total)} por {pacote.aulas} {pacote.aulas === 1 ? 'aula' : 'aulas'}</strong>
                <p className="text-sm">{pacote.aulas} {pacote.aulas === 1 ? 'aula' : 'aulas'} · {formatar(unitario)} por aula</p>
                {economia > 0 && <p className="mt-1 text-xs">Economia de {formatar(economia)}</p>}
            </div>
            {erro && <p role="status" className="text-sm">{erro}</p>}
            {!cobranca ? <>
                <div role="group" aria-label="Pacote de aulas" className="grid grid-cols-2 gap-2">
                    {pacotesPix.map((item) => <button key={item.aulas} type="button" aria-pressed={pacote.aulas === item.aulas}
                        className={acaoPortal + ' transition-colors duration-200 aria-pressed:border-sky-500 aria-pressed:bg-sky-500/15'}
                        disabled={gerando} onClick={() => setPacote(item)}>{item.titulo}</button>)}
                </div>
                <button type="button" className={acaoPortal + ' r4-acao hover:brightness-110'} disabled={gerando} onClick={() => void gerar()}>{gerando ? 'Gerando…' : 'Gerar QR Code Pix'}</button>
            </> : <>
                {cobranca.brCode && !aprovado && <>
                    <QRCodeSVG value={cobranca.brCode} size={208} marginSize={4} level="M"
                        title="QR Code para pagamento Pix" className="mx-auto h-auto max-w-full rounded-xl" />
                    <code className="truncate text-xs" aria-hidden="true">{cobranca.brCode}</code>
                    <button type="button" className={acaoPortal + ' r4-acao hover:brightness-110'} onClick={async () => {
                        try { await navigator.clipboard.writeText(cobranca.brCode); setCopia('Código Pix copiado!'); }
                        catch { setCopia('Não foi possível copiar. Selecione o código abaixo.'); }
                    }}>Copiar Código Pix (Copia e Cola)</button>
                    <textarea readOnly aria-label="Código Pix completo" className="rounded-xl border border-slate-500/30 bg-transparent p-2 text-xs" value={cobranca.brCode} rows={2} />
                    {copia && <p role="status" className="text-xs">{copia}</p>}
                </>}
                {!cobranca.simulacao && !aprovado && <div className="grid gap-2 rounded-xl border border-sky-500/25 bg-sky-500/10 p-3 text-sm">
                    <strong>Já pagou? Envie o comprovante pelo WhatsApp.</strong>
                    <p>Anexe o comprovante à mensagem. A equipe R4 vai conferir o Pix e avisar pelo sino do portal quando o crédito for liberado.</p>
                    <p>Código da cobrança: <code className="break-all">{cobranca.id}</code></p>
                    {whatsapp ? <a href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(mensagem)}`} target="_blank" rel="noopener noreferrer"
                        className={acaoPortal + ' r4-acao text-center hover:brightness-110'}>Enviar comprovante pelo WhatsApp</a>
                        : <p>Procure o atendimento da R4 e informe o código da cobrança.</p>}
                </div>}
                <p role="status" className="text-sm">{aprovado ? (cobranca.simulacao ? 'Créditos de teste adicionados.' : 'Pagamento confirmado. Créditos disponíveis na carteira.')
                    : cobranca.simulacao ? 'Modo de desenvolvimento. Use a simulação para testar o crédito.' : 'Aguardando conferência do pagamento.'}</p>
                {cobranca.simulacao && !aprovado && process.env.NODE_ENV === 'development' &&
                    <button type="button" className={acaoPortal} onClick={() => {
                        setAprovado(true);
                        onCreditoTeste(cobranca.creditoCentavos);
                        simularAvisoCredito(pacote.aulas);
                    }}>Simular Aprovação Pix</button>}
                <button type="button" className={acaoPortal} onClick={() => { setCobranca(null); setAprovado(false); setCopia(''); setErro(''); }}>Voltar aos pacotes</button>
            </>}
        </div>
    </FolhaPortal>;
}
