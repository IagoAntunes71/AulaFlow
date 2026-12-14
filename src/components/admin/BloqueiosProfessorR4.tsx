'use client';

import { InlineLoadingState } from '@/components/ui/ModuleLoadingState';
import { motion } from 'motion/react';
import { IndicadorProfessor, useEntradaProfessor } from './MovimentoInicioProfessor';

import { useRef, useState, type ReactNode, type TouchEvent } from 'react';
import { Ban, ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react';
import { formatarDuracaoLabel } from '@/lib/agenda-status-r4';
import { horaParaMinutos, obterAgoraBahia } from '@/lib/horarios-reforco';
import { formatarDataBR, type BloqueioAdmin } from './types';
import { ExcluirBloqueioR4, movimentoBloqueio } from './ModalBloqueioR4';

const entrada = 'motion-safe:transition-[opacity,scale] motion-safe:duration-200 motion-safe:ease-out motion-safe:starting:opacity-0 motion-safe:starting:scale-[0.98]';
const acao = `grid min-h-11 cursor-pointer place-items-center gap-1 font-semibold hover:brightness-110 ${movimentoBloqueio}`;

function CardBloqueio({ indice, bloqueio, escuro, aberto, onRevelar, onEditar, onExcluir }: {
    indice: number;
    bloqueio: BloqueioAdmin; escuro: boolean; aberto: boolean; onRevelar: (valor: boolean) => void;
    onEditar: () => void; onExcluir: () => void;
}) {
    const gesto = useRef<{ x: number; y: number; horizontal: boolean } | null>(null);
    const depoisDoGesto = useRef(0);
    const [arrasto, setArrasto] = useState<number | null>(null);
    const manual = bloqueio.origem === 'manual';
    const largura = 132;
    const id = 'acoes-bloqueio-' + bloqueio.id;
    const duracao = (horaParaMinutos(bloqueio.hora_fim) - horaParaMinutos(bloqueio.hora_inicio) + 1440) % 1440;

    function mover(e: TouchEvent<HTMLDivElement>) {
        const inicio = gesto.current;
        if (!inicio || e.touches.length !== 1) return;
        const dx = e.touches[0].clientX - inicio.x;
        const dy = e.touches[0].clientY - inicio.y;
        if (!inicio.horizontal) {
            if (Math.abs(dy) >= 8 && Math.abs(dy) >= Math.abs(dx)) { gesto.current = null; return; }
            if (Math.abs(dx) < 8) return;
            inicio.horizontal = true;
        }
        setArrasto(Math.max(-largura, Math.min(0, (aberto ? -largura : 0) + dx)));
    }

    function terminar(e: TouchEvent<HTMLDivElement>) {
        const inicio = gesto.current;
        gesto.current = null;
        setArrasto(null);
        if (!inicio || !inicio.horizontal || e.type === 'touchcancel') return;
        depoisDoGesto.current = Date.now();
        const dx = e.changedTouches[0].clientX - inicio.x;
        if (Math.abs(dx) >= 36) onRevelar(dx < 0);
    }

    const entradaCard = useEntradaProfessor(indice);
    return <motion.li {...entradaCard} className="group relative isolate overflow-hidden rounded-2xl transition-shadow duration-200 ">
        <div onTouchStart={manual ? (e) => {
            if (e.touches.length === 1) gesto.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, horizontal: false };
        } : undefined} onTouchMove={mover} onTouchEnd={terminar} onTouchCancel={terminar}
            style={{ translate: (arrasto ?? (aberto ? -largura : 0)) + 'px 0' }}
            className={`relative z-10 flex touch-pan-y items-center gap-3 rounded-2xl border p-3 group-hover:border-sky-500/40 sm:p-4 ${
                escuro ? 'border-slate-700 bg-[#151E32]' : 'border-slate-200 bg-white'
            } ${arrasto === null ? 'motion-safe:transition-[translate,border-color] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(.22,1.18,.36,1)]' : ''}`}>
            <span className={`grid size-10 shrink-0 place-items-center rounded-xl bg-sky-500/15 ${escuro ? 'text-[#38BDF8]' : 'text-sky-700'}`}>
                <Ban size={19} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
                <h3 className="break-words text-sm font-bold">{manual ? bloqueio.motivo || 'Indisponível' : 'Bloqueio Clin Care'}</h3>
                <p className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-xs font-medium">
                    <time dateTime={bloqueio.data}>{formatarDataBR(bloqueio.data)}</time>
                    <span className="whitespace-nowrap tabular-nums">{bloqueio.hora_inicio} – {bloqueio.hora_fim}</span>
                    {duracao > 0 && <span>{formatarDuracaoLabel(duracao)}</span>}
                </p>
                {!!bloqueio.recorrencia_semanas && bloqueio.recorrencia_semanas > 1 &&
                    <span className="mt-2 inline-block rounded-full bg-sky-500/15 px-2 py-0.5 text-xs font-semibold">Semanal</span>}
                {manual && bloqueio.descricao && <p className={`mt-2 whitespace-pre-wrap break-words text-sm ${escuro ? 'text-slate-300' : 'text-slate-600'}`}>{bloqueio.descricao}</p>}
            </div>
            {manual && <button type="button" aria-expanded={aberto} aria-controls={id}
                aria-label={aberto ? 'Recolher ações do bloqueio' : 'Revelar ações do bloqueio'}
                className={`grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl hover:bg-sky-500/15 ${movimentoBloqueio}`}
                onClick={(e) => { if (e.detail === 0 || Date.now() - depoisDoGesto.current > 350) onRevelar(!aberto); }}>
                {aberto ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
            </button>}
        </div>
        {manual && <div id={id} aria-hidden={!aberto} style={{ width: largura }} className="absolute inset-y-0 right-0 grid grid-cols-2 text-[11px]">
            <button disabled={!aberto} type="button" onClick={onEditar} className={`${acao} ${escuro ? 'bg-[#38BDF8] text-[#0B0F19]' : 'bg-sky-700 text-white'}`}>
                <span className="grid justify-items-center gap-1"><Pencil size={17} />Editar</span>
            </button>
            <button disabled={!aberto} type="button" onClick={onExcluir} className={`${acao} ${escuro ? 'bg-rose-300 text-rose-950' : 'bg-rose-700 text-white'}`}>
                <span className="grid justify-items-center gap-1"><Trash2 size={17} />Excluir</span>
            </button>
        </div>}
    </motion.li>;
}

export default function BloqueiosProfessorR4({ mes, bloqueios, escuro, carregando, erro, seletorMes,
    onNovo, onEditar, onAtualizar }: {
    mes: string; bloqueios: BloqueioAdmin[]; escuro: boolean; carregando: boolean; erro?: string;
    seletorMes: ReactNode; onNovo?: () => void; onEditar: (bloqueio: BloqueioAdmin) => void; onAtualizar: () => Promise<void>;
}) {
    const [anteriores, setAnteriores] = useState(false);
    const [revelado, setRevelado] = useState<number | null>(null);
    const [excluindo, setExcluindo] = useState<BloqueioAdmin | null>(null);
    const agora = obterAgoraBahia();
    const visiveis = new Map<string | number, BloqueioAdmin>();
    for (const bloqueio of bloqueios) {
        if (bloqueio.professor_id == null || !bloqueio.data.startsWith(mes)) continue;
        const terminou = bloqueio.data < agora.dataISO ||
            (bloqueio.data === agora.dataISO && horaParaMinutos(bloqueio.hora_fim) <= agora.minutosDoDia);
        if (terminou === anteriores) visiveis.set(bloqueio.ocorrencia_id ?? bloqueio.id, bloqueio);
    }
    const lista = [...visiveis.values()];
    if (anteriores) lista.reverse();

    return <section aria-labelledby="meus-bloqueios" className={`grid gap-4 ${entrada} ${escuro ? 'text-slate-100' : 'text-slate-900'}`}>
        <header className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="meus-bloqueios" className="text-lg font-bold">Meus Bloqueios</h2>
            {onNovo && <button type="button" onClick={onNovo}
                className={`inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-xl px-3 text-sm font-semibold hover:brightness-110 ${movimentoBloqueio} ${escuro ? 'bg-[#38BDF8] text-[#0B0F19]' : 'bg-sky-700 text-white'}`}>
                <Plus size={16} aria-hidden="true" /> Novo Bloqueio
            </button>}
        </header>
        {seletorMes}
        <div role="group" aria-label="Filtrar bloqueios" className={`grid grid-cols-2 gap-1 rounded-xl border p-1 ${escuro ? 'border-slate-700 bg-[#151E32]' : 'border-slate-200 bg-slate-100'}`}>
            {['Próximos / Ativos', 'Anteriores'].map((rotulo, i) => <button key={rotulo} type="button" aria-pressed={anteriores === Boolean(i)}
                className={`relative isolate min-h-11 cursor-pointer rounded-lg px-2 text-sm font-semibold transition-colors duration-200 ease-in-out active:scale-[0.98] hover:bg-sky-500/10 ${
                    escuro ? 'aria-pressed:text-[#0B0F19]' : 'aria-pressed:text-white'
                }`} onClick={() => { setAnteriores(Boolean(i)); setRevelado(null); }}>{anteriores === Boolean(i) && <IndicadorProfessor id="bloqueiosProfessor" className={escuro ? 'bg-[#38BDF8]' : 'bg-sky-700'} />}{rotulo}</button>)}
        </div>
        {carregando ? <InlineLoadingState title="Carregando bloqueios…" /> : erro ?
            <p role="alert">{erro} <button type="button" onClick={() => void onAtualizar()} className="cursor-pointer underline">Tentar novamente</button></p> :
            lista.length > 0 ? <ul key={String(anteriores)} className="grid gap-3">{lista.map((bloqueio, indice) => <CardBloqueio indice={indice}
                key={bloqueio.ocorrencia_id ?? bloqueio.id} bloqueio={bloqueio} escuro={escuro} aberto={revelado === bloqueio.id}
                onRevelar={(valor) => setRevelado(valor ? bloqueio.id : null)}
                onEditar={() => { setRevelado(null); onEditar(bloqueio); }}
                onExcluir={() => { setRevelado(null); setExcluindo(bloqueio); }} />)}</ul> :
                <p className="text-sm">Nenhum bloqueio {anteriores ? 'anterior' : 'ativo ou próximo'} neste mês.</p>}
        {excluindo && <ExcluirBloqueioR4 gaveta bloqueio={excluindo} escuro={escuro}
            onFechar={() => setExcluindo(null)} onExcluido={onAtualizar} />}
    </section>;
}
