'use client';

import { motion } from 'motion/react';
import { Check, Copy } from 'lucide-react';
import { NumeroInicio } from './InicioMotion';
import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { acaoPortal } from './NavegacaoPortal';
import { ModalCarteira } from './ModalCarteira';

type Cobranca = {
    id: string; tipo: 'pacote' | 'pendencias'; aulas: number; valor_centavos: number;
    competencia: string; criado_em: string; pago_em: string | null; br_code: string | null;
};
const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const data = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Bahia' });
const titulo = (c: Cobranca) => c.tipo === 'pacote' ? `Pacote de ${c.aulas} ${c.aulas === 1 ? 'aula' : 'aulas'}` : 'Pendências pós-pagas';
const status = (c: Cobranca) => c.pago_em ? 'Aprovada' : 'Aguardando conferência';

export default function HistoricoPix({ escuro, responsavel, fechar }: { escuro: boolean; responsavel?: string; fechar: () => void }) {
    const [id, selecionar] = useState<string | null>(null);
    const [resultado, setResultado] = useState<{ id: string | null; cobrancas: Cobranca[] } | null>(null);
    const [erro, setErro] = useState('');
    const [copia, setCopia] = useState('');
    const itens = resultado?.id === id ? resultado?.cobrancas : undefined;
    const detalhe = id ? itens?.[0] : undefined;
    const numero = process.env.NEXT_PUBLIC_R4_WHATSAPP?.replace(/\D/g, '');

    useEffect(() => {
        const controle = new AbortController();
        let timer: ReturnType<typeof setTimeout>;
        async function buscar() {
            try {
                const res = await fetch('/api/financeiro-r4/historico-pix' + (id ? '?id=' + encodeURIComponent(id) : ''),
                    { cache: 'no-store', signal: controle.signal });
                const json = await res.json();
                if (!res.ok) throw new Error(json.error);
                if (!controle.signal.aborted) {
                    setResultado({ id, cobrancas: json.cobrancas });
                    setErro('');
                }
            } catch (falha) {
                if (!controle.signal.aborted) setErro(falha instanceof Error ? falha.message : 'Histórico indisponível.');
            }
            if (!controle.signal.aborted) timer = setTimeout(buscar, 10000);
        }
        void buscar();
        return () => { controle.abort(); clearTimeout(timer); };
    }, [id]);

    function abrir(codigo: string | null) {
        setErro('');
        setCopia('');
        selecionar(codigo);
    }

    return <ModalCarteira titulo={id ? 'Detalhes da cobrança Pix' : 'Acompanhar Pix'} escuro={escuro} fechar={fechar}>
        {id && <button type="button" className={acaoPortal + ' justify-self-start'} onClick={() => abrir(null)}>Voltar ao histórico</button>}
        {erro && <p role="alert" className="text-sm">{erro}</p>}
        {!itens && !erro && <p role="status" className="text-sm">Consultando cobranças…</p>}
        {detalhe ? <div className="grid min-w-0 gap-3 text-sm">
            <div className="grid gap-1 rounded-xl border border-slate-500/30 p-3">
                <strong>{titulo(detalhe)} · {moeda.format(detalhe.valor_centavos / 100)}</strong>
                <span role="status">{status(detalhe)}</span>
                <span>Competência: {detalhe.competencia.slice(5, 7)}/{detalhe.competencia.slice(0, 4)}</span>
                <span className="break-all">Código: <code>{detalhe.id}</code></span>
                {detalhe.pago_em && <span>Aprovada em {data.format(new Date(detalhe.pago_em))}</span>}
            </div>
            {!detalhe.pago_em && <>
                {detalhe.br_code ? <>
                    <QRCodeSVG value={detalhe.br_code} size={208} marginSize={4} title="QR Code Pix da cobrança original" className="mx-auto max-w-full" />
                    <textarea aria-label="Pix Copia e Cola" readOnly rows={2} value={detalhe.br_code} className="rounded-lg border border-slate-500/30 bg-transparent p-2 text-xs" />
                    <button type="button" className={acaoPortal} onClick={async () => {
                        try { await navigator.clipboard.writeText(detalhe.br_code!); setCopia('Código Pix copiado!'); }
                        catch { setCopia('Selecione o código no campo acima.'); }
                    }}>Copiar código Pix</button>
                    {copia && <p role="status">{copia}</p>}
                </> : <p>O QR Code original desta cobrança antiga não foi armazenado. Informe o código à secretaria.</p>}
                {numero && <a target="_blank" rel="noopener noreferrer" className={acaoPortal + ' r4-acao text-center hover:brightness-110'}
                    href={`https://wa.me/${numero}?text=${encodeURIComponent(
                        `Olá! Segue o comprovante Pix. Responsável: ${responsavel || 'titular da carteira'}. ${titulo(detalhe)}. Valor: ${moeda.format(detalhe.valor_centavos / 100)}. Código: ${detalhe.id}.`
                    )}`}>Reenviar comprovante pelo WhatsApp</a>}
                <p className="text-xs">Já pagou? Anexe o comprovante à mensagem para a equipe conferir.</p>
            </>}
        </div> : !id && itens && (itens.length ? <>
            <div className="grid grid-cols-2 gap-2 text-sm">
                <div className="rounded-xl bg-amber-500/10 p-3"><p>Aguardando conferência</p><strong><NumeroInicio valor={itens.filter(c => !c.pago_em).length} /></strong></div>
                <div className="rounded-xl bg-emerald-500/10 p-3"><p>Aprovado</p><strong><NumeroInicio valor={itens.filter(c => c.pago_em).length} /></strong></div>
            </div>
            <ul className="grid gap-3 pb-10">{itens.map(c => <li key={c.id} className="grid gap-2 rounded-2xl border border-slate-500/20 p-3">
                <button type="button" className="grid gap-2 text-left" onClick={() => abrir(c.id)}>
                    <span className="flex justify-between gap-2"><strong>{titulo(c)}</strong><strong className="whitespace-nowrap tabular-nums">{moeda.format(c.valor_centavos / 100)}</strong></span>
                    <span className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 ${c.pago_em ? 'bg-emerald-500/15' : 'bg-amber-500/15'}`}>
                            {c.pago_em ? <Check size={13} /> : <span className="size-1.5 rounded-full bg-amber-500 motion-safe:animate-pulse" />}{status(c)}
                        </span>{data.format(new Date(c.criado_em))}
                    </span>
                </button>
                <div className="flex items-center justify-between gap-2 text-xs">
                    <code title={c.id}>#{c.id.length > 12 ? c.id.slice(0, 5) + '…' + c.id.slice(-4) : c.id}</code>
                    <motion.button type="button" whileTap={{ scale: 0.92 }} className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2"
                        onClick={async () => {
                            try { await navigator.clipboard.writeText(c.id); setCopia(c.id); }
                            catch { setCopia('falha'); }
                        }}><Copy size={13} /> {copia === c.id ? 'Copiado' : 'Copiar código'}</motion.button>
                </div>
            </li>)}</ul>
            <span role="status" className="sr-only">{copia === 'falha' ? 'Não foi possível copiar.' : copia ? 'Código copiado.' : ''}</span>
        </> : <p className="text-sm">Nenhuma cobrança Pix registrada.</p>)}
    </ModalCarteira>;
}
