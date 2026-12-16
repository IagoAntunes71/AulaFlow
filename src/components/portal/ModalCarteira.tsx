'use client';

import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { NumeroInicio } from './InicioMotion';
import { Atom, BookOpen, Calculator, Microscope, Calendar, CircleCheck, Clock, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { descontoPosPago } from '@/utils/descontoPosPago';
import { acaoPortal } from './NavegacaoPortal';

type Aula = { id: number; aluno_nome?: string; materia: string; data: string; inicio?: string; fim?: string; status: string; modelo_cobranca: string; avulso: number; valor: number | null; pendente_centavos?: number | null };
const estados: Record<string,string> = { agendado: 'Agendada', confirmado: 'Confirmada', realizado: 'Realizada', concluido: 'Realizada', desmarcado_com_cobranca: 'Desmarcada c/ cobrança', cancelado: 'Cancelada', desmarcado_sem_cobranca: 'Desmarcada sem cobrança', pendente: 'Pendente', reservado: 'Reservada' };
const dinheiro = (valor: number) => (valor / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dataAula = (data: string) => {
    const instante = new Date(data + 'T12:00:00Z');
    return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeZone: 'UTC' })
        .formatToParts(instante).filter((parte) => parte.type !== 'literal').map((parte) => parte.value.replace('.', '')).join(' ');
};

export function ModalCarteira({ titulo, subtitulo, escuro, fechar, children, ocupado = false, rotuloFechar = 'Fechar', fecharArredondado = false, centralizado = false }: {
    titulo: string; subtitulo?: string; escuro: boolean; fechar: () => void; children: ReactNode | ((sair: () => void) => ReactNode); ocupado?: boolean; rotuloFechar?: string | null; fecharArredondado?: boolean; centralizado?: boolean;
}) {
    const reduzido = useReducedMotion();
    const ref = useRef<HTMLDialogElement>(null);
    const [aberto, abrir] = useState(false);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    useEffect(() => {
        const el = ref.current;
        el?.showModal();
        el?.focus({ preventScroll: true });
        el?.getBoundingClientRect();
        const quadro = requestAnimationFrame(() => abrir(true));
        return () => { cancelAnimationFrame(quadro); if (timer.current) clearTimeout(timer.current); el?.close(); };
    }, []);
    function sair() {
        if (timer.current || ocupado) return;
        abrir(false);
        timer.current = setTimeout(fechar, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 300);
    }
    return <dialog ref={ref} tabIndex={-1} aria-label={titulo}
        onCancel={(e) => { e.preventDefault(); sair(); }}
        onClick={(e) => { if (e.target === e.currentTarget) sair(); }}
        className={`outline-none fixed max-w-lg overflow-y-auto border border-slate-500/30 p-0 shadow-2xl transition-[translate,opacity] duration-300 motion-reduce:transition-none backdrop:bg-black/60 backdrop:backdrop-blur-[16px] ${centralizado ? 'inset-0 m-auto h-fit max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] rounded-[28px]' : 'inset-x-0 bottom-0 top-auto mx-auto mb-0 max-h-[90dvh] w-full rounded-t-[28px]'} ${aberto ? 'translate-y-0 opacity-100' : centralizado ? 'motion-safe:translate-y-2 opacity-0' : 'translate-y-full opacity-0'} ${escuro ? 'bg-[#151E32] text-slate-100' : 'bg-white text-slate-900'}`}>
        <div className="grid gap-4 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            {!centralizado && <motion.button type="button" aria-label="Fechar gaveta" disabled={ocupado} onClick={sair}
                drag={ocupado ? false : 'y'} dragConstraints={{ top: 0, bottom: 0 }}
                dragElastic={reduzido ? 0 : 0.2} dragMomentum={false}
                onDragEnd={(_, info) => { if (info.offset.y > 45) sair(); }}
                className="grid h-7 w-full touch-none place-items-center">
                <span className="h-1 w-10 rounded-full bg-current opacity-30" />
            </motion.button>}
            <header className="flex items-start justify-between gap-3">
                <div><h2 className="text-lg font-bold">{titulo}</h2>{subtitulo && <p className="text-sm opacity-80">{subtitulo}</p>}</div>
                <button type="button" aria-label="Fechar" className={acaoPortal + ' grid size-10 shrink-0 place-items-center rounded-full'} onClick={sair}><X size={18} /></button>
            </header>
            {typeof children === 'function' ? children(sair) : children}
            {rotuloFechar !== null && <button type="button" className={acaoPortal + (fecharArredondado ? ' rounded-full!' : '')} disabled={ocupado} onClick={sair}>{rotuloFechar}</button>}
        </div>
    </dialog>;
}

export function DetalhesCarteira({ aula, escuro, fechar, formatar }: { aula: Aula; escuro: boolean; fechar: () => void; formatar: (v: number) => string }) {
    const linhas = [
        { titulo: 'Data da Aula', valor: dataAula(aula.data), Icone: Calendar },
        { titulo: 'Horário', valor: [aula.inicio, aula.fim].filter(Boolean).join(' às ') || '—', Icone: Clock },
        { titulo: 'Status da Aula', valor: estados[aula.status] || aula.status || 'Confirmada', Icone: CircleCheck },
    ];
    const statusCor = ['realizado','concluido'].includes(aula.status) ? (escuro ? 'text-emerald-300' : 'text-emerald-800') :
        aula.status === 'desmarcado_com_cobranca' ? (escuro ? 'text-amber-300' : 'text-amber-800') : (escuro ? 'text-sky-300' : 'text-sky-800');
    return <ModalCarteira titulo="Detalhes da Aula" subtitulo={[aula.materia, aula.aluno_nome, aula.modelo_cobranca === 'pos_pago' ? 'Pós-pago' : 'Pré-pago'].filter(Boolean).join(' • ')} escuro={escuro} fechar={fechar}>
        <dl className="divide-y divide-slate-500/25 rounded-2xl border border-slate-500/25 px-3">
            {linhas.map(({ titulo, valor, Icone }) => <div key={titulo} className="grid grid-cols-[1fr_auto] items-center gap-x-3 py-3">
                <dt className="col-start-1 row-start-2 text-xs opacity-80">{titulo}</dt>
                <dd className={'col-start-1 row-start-1 text-sm font-bold ' + (titulo === 'Status da Aula' ? statusCor : '')}>{valor}</dd>
                <Icone size={18} className="col-start-2 row-span-2 row-start-1 text-sky-500" aria-hidden="true" />
            </div>)}
        </dl>
        <p className="text-sm">Valor: {formatar(aula.pendente_centavos ?? aula.valor ?? aula.avulso)}</p>
    </ModalCarteira>;
}

export function PendenciasCarteira({ aulas, mes, escuro, fechar }: { aulas: Aula[]; mes: string; escuro: boolean; fechar: () => void }) {
    const reduzirLista = useReducedMotion();
    const [pix, setPix] = useState<{ id: string; brCode: string } | null>(null);
    const [erro, setErro] = useState('');
    const [gerando, setGerando] = useState(false);
    const pedido = useRef<AbortController | null>(null);
    useEffect(() => () => pedido.current?.abort(), []);
    const subtotal = aulas.reduce((soma, aula) => soma + Number(aula.pendente_centavos), 0);
    const { percentual, total } = descontoPosPago(subtotal, aulas.length);
    const whats = process.env.NEXT_PUBLIC_R4_WHATSAPP?.replace(/\D/g, '');
    async function gerar() {
        if (pedido.current) return;
        const controle = new AbortController();
        pedido.current = controle;
        setGerando(true);
        setErro('');
        try {
            const res = await fetch('/api/financeiro-r4/pendencias', { signal: controle.signal, method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ mes, centavos: total }) });
            const dados = await res.json();
            if (!res.ok) throw new Error(dados.error);
            if (!controle.signal.aborted) setPix(dados);
        } catch (falha) {
            if (!controle.signal.aborted) setErro(falha instanceof Error ? falha.message : 'Falha ao gerar o Pix.');
        } finally {
            pedido.current = null;
            if (!controle.signal.aborted) setGerando(false);
        }
    }
    return <ModalCarteira titulo="Aulas pendentes (Pós-pago)" escuro={escuro} fechar={fechar}>
        {erro && <p role="status" className="text-sm">{erro}</p>}
        {pix ? <>
            <strong>{dinheiro(total)}</strong>
            {pix.brCode ? <>
                <QRCodeSVG value={pix.brCode} size={208} marginSize={4} className="mx-auto max-w-full" title="QR Code Pix das pendências" />
                <textarea readOnly aria-label="Pix Copia e Cola" rows={2} value={pix.brCode} className="rounded-lg border border-slate-500/30 bg-transparent p-2 text-xs" />
                <button type="button" className={acaoPortal} onClick={async () => {
                    try { await navigator.clipboard.writeText(pix.brCode); setErro('Código Pix copiado!'); }
                    catch { setErro('Selecione o código no campo acima.'); }
                }}>Copiar código Pix</button>
                <p className="break-all text-xs">Código da cobrança: {pix.id}</p>
                {whats && <a className={acaoPortal + ' text-center'} target="_blank" rel="noopener noreferrer" href={`https://wa.me/${whats}?text=${encodeURIComponent('Olá! Segue o comprovante do Pix de ' + dinheiro(total) + ' das pendências. Código: ' + pix.id)}`}>Enviar comprovante pelo WhatsApp</a>}
            </> : <p>Pix de teste. Nenhuma cobrança foi emitida.</p>}
        </> : aulas.length ? <>
            <div className="rounded-2xl border border-sky-500/20 bg-sky-500/8 p-4">
                <p className="text-sm">Total pendente</p>
                <strong className="text-2xl"><NumeroInicio valor={total} formatar={dinheiro} /></strong>
                <p className="text-sm"><NumeroInicio valor={aulas.length} /> {aulas.length === 1 ? 'aula pendente' : 'aulas pendentes'}</p>
            </div>
            <motion.ul initial={reduzirLista ? false : 'oculto'} animate="visivel"
                variants={{ visivel: { transition: { staggerChildren: 0.03 } } }} className="grid gap-2">
                {aulas.map(aula => {
                    const materia = aula.materia.toLowerCase();
                    const Icone = materia.includes('matem') ? Calculator : materia.includes('física') ? Atom : /ciências|biologia/.test(materia) ? Microscope : BookOpen;
                    const cor = ({ realizado: 'bg-emerald-500/15', concluido: 'bg-emerald-500/15', confirmado: 'bg-blue-500/15',
                        agendado: 'bg-sky-500/10', desmarcado_com_cobranca: 'bg-rose-500/15' } as Record<string, string>)[aula.status] || 'bg-slate-500/10';
                    return <motion.li key={aula.id} variants={{ oculto: { opacity: 0, y: 6 }, visivel: { opacity: 1, y: 0 } }}
                        className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2 rounded-xl border border-slate-500/20 p-3 text-sm">
                        <span className="rounded-lg bg-sky-500/10 p-2"><Icone size={17} aria-hidden="true" /></span>
                        <div className="min-w-0"><strong>{aula.materia}</strong>
                            <p className="text-xs tabular-nums">{dataAula(aula.data)}</p>
                            {aula.aluno_nome && <span className="block truncate whitespace-nowrap text-xs opacity-80">{aula.aluno_nome}</span>}
                            <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs ${cor}`}>{estados[aula.status] || aula.status}</span>
                        </div>
                        <strong className="whitespace-nowrap tabular-nums">{dinheiro(Number(aula.pendente_centavos))}</strong>
                    </motion.li>;
                })}
            </motion.ul>
            <p className="text-sm">Subtotal: {dinheiro(subtotal)}</p>
            {percentual > 0 && <span className="w-fit rounded-full bg-sky-500/15 px-2 py-1 text-xs font-semibold">Desconto pacote {percentual}%</span>}
            <strong>Total: {dinheiro(total)}</strong>
            <button type="button" disabled={gerando} className={acaoPortal + ' bg-[#38BDF8] text-slate-950 hover:brightness-110'} onClick={() => void gerar()}>{gerando ? 'Gerando…' : 'Pagar Pendências via Pix'}</button>
        </> : <p>Nenhuma aula pós-paga pendente nesta competência.</p>}
    </ModalCarteira>;
}
