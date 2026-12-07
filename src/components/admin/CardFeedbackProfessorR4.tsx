'use client';

import { motion } from 'motion/react';
import { useEntradaProfessor } from './MovimentoInicioProfessor';

import { useRef, useState, type PointerEvent } from 'react';
import { ChevronLeft, ChevronRight, MessageSquareText } from 'lucide-react';
import { formatarDataBR, obterIniciais, type AgendamentoAdmin } from './types';

const larguraAcao = 68;
const movimento = 'transition-[color,background-color,transform] duration-150 ease-out motion-safe:active:scale-[0.98] motion-reduce:transition-none';

export default function CardFeedbackProfessorR4({ indice, aula, escuro, revelado, onRevelar, onAbrir }: {
    indice: number;
    aula: AgendamentoAdmin;
    escuro: boolean;
    revelado: boolean;
    onRevelar: (revelar: boolean) => void;
    onAbrir: () => void;
}) {
    const gesto = useRef<{ id: number; x: number; y: number; horizontal: boolean } | null>(null);
    const ignorarClique = useRef(false);
    const [arrasto, setArrasto] = useState<number | null>(null);
    const feito = aula.feedback_feito === true;
    const nome = aula.nome_aluno?.trim() || 'Aluno';
    const hora = (aula.hora_inicio || aula.horario || '').slice(0, 5);
    const acao = feito ? 'Abrir feedback' : 'Registrar feedback';
    const acaoId = 'feedback-acao-' + aula.id;
    const auxiliar = escuro ? 'text-slate-400' : 'text-slate-600';
    const badge = escuro ? 'bg-slate-700/65 text-slate-200' : 'bg-slate-100 text-slate-700';
    const botaoAzul = escuro ? 'bg-[#38BDF8] text-[#0B0F19]' : 'bg-sky-700 text-white';

    function iniciar(evento: PointerEvent<HTMLButtonElement>) {
        ignorarClique.current = false;
        if (!evento.isPrimary || evento.pointerType !== 'touch') return;
        gesto.current = { id: evento.pointerId, x: evento.clientX, y: evento.clientY, horizontal: false };
    }

    function mover(evento: PointerEvent<HTMLButtonElement>) {
        const atual = gesto.current;
        if (!atual || atual.id !== evento.pointerId) return;
        const dx = evento.clientX - atual.x;
        const dy = evento.clientY - atual.y;
        if (!atual.horizontal) {
            if (Math.abs(dy) >= 8 && Math.abs(dy) >= Math.abs(dx)) {
                gesto.current = null;
                ignorarClique.current = true;
                return;
            }
            if (Math.abs(dx) < 8) return;
            atual.horizontal = true;
            ignorarClique.current = true;
        }
        setArrasto(Math.min(0, Math.max(-larguraAcao, (revelado ? -larguraAcao : 0) + dx)));
    }

    function finalizar(evento: PointerEvent<HTMLButtonElement>) {
        const atual = gesto.current;
        if (!atual || atual.id !== evento.pointerId) return;
        gesto.current = null;
        setArrasto(null);
        if (evento.type !== 'pointerup') return;

        const dx = evento.clientX - atual.x;
        const dy = evento.clientY - atual.y;
        ignorarClique.current = true;
        if (atual.horizontal || Math.abs(dx) >= 8) {
            if (Math.abs(dx) >= 32 && Math.abs(dx) > Math.abs(dy)) onRevelar(dx < 0);
        } else if (Math.abs(dy) < 8) {
            onAbrir();
        }
    }

    const entradaCard = useEntradaProfessor(indice);
    return <motion.li {...entradaCard} className="group relative isolate overflow-hidden rounded-2xl motion-safe:transition-[color,background-color,transform] motion-safe:duration-200 motion-safe:ease-out "
        onKeyDown={(e) => {
            if (e.key === 'Escape' && revelado) {
                e.preventDefault();
                e.currentTarget.querySelector<HTMLButtonElement>('button[aria-controls]')?.focus();
                onRevelar(false);
            }
        }}>
        <div className={`relative z-10 flex items-stretch rounded-2xl border group-hover:border-sky-500/40 ${
            escuro ? 'border-slate-700 bg-[#151E32]' : 'border-slate-200 bg-white'
        } ${arrasto === null ? 'motion-safe:transition-[translate,border-color] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(.22,1.18,.36,1)]' : ''}`}
            style={{ translate: (arrasto ?? (revelado ? -larguraAcao : 0)) + 'px 0' }}>
            <button type="button" onPointerDown={iniciar} onPointerMove={mover} onPointerUp={finalizar}
                onPointerCancel={finalizar} onLostPointerCapture={finalizar}
                onClick={(e) => { if (!ignorarClique.current || e.detail === 0) onAbrir(); }}
                className={`min-w-0 flex-1 cursor-pointer touch-pan-y rounded-xl p-3 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-500 sm:p-4 ${movimento}`}>
                <span className="flex items-center gap-2.5">
                    <span aria-hidden="true" className={`grid size-10 shrink-0 place-items-center rounded-full text-sm font-bold ${
                        escuro ? 'bg-sky-500/15 text-sky-400' : 'bg-sky-100 text-sky-800'
                    }`}>{obterIniciais(nome)}</span>
                    <span className="min-w-0">
                        <span className="flex items-center gap-1.5">
                            <span className={`size-2 shrink-0 rounded-full ${feito ? 'bg-emerald-500' : 'bg-amber-500'}`} aria-hidden="true" />
                            <span className="sr-only">{feito ? 'Feedback feito. ' : 'Feedback pendente. '}</span>
                            <strong className="min-w-0 break-words text-sm sm:text-base">{nome}</strong>
                        </span>
                        {aula.serie_aluno && <span className={`block break-words text-xs ${auxiliar}`}>{aula.serie_aluno}</span>}
                    </span>
                </span>
                <span className={`mt-3 grid grid-cols-[minmax(0,1.1fr)_minmax(0,0.7fr)_minmax(0,1.3fr)] gap-2 border-t pt-2.5 ${
                    escuro ? 'border-slate-700' : 'border-slate-100'
                }`}>
                    <span className="min-w-0">
                        <span className={`block text-[11px] ${auxiliar}`}>Data</span>
                        <time dateTime={aula.data} className="block text-xs font-semibold tabular-nums">{formatarDataBR(aula.data)}</time>
                    </span>
                    <span className="min-w-0">
                        <span className={`block text-[11px] ${auxiliar}`}>Horário</span>
                        <span className="block text-xs font-semibold tabular-nums">{hora || '—'}</span>
                    </span>
                    <span className="min-w-0">
                        <span className={`block text-[11px] ${auxiliar}`}>Matéria e unidade</span>
                        <span className="mt-0.5 flex flex-wrap gap-1">
                            {[aula.materia, aula.unidade_nome].filter(Boolean).map((texto, i) => <span key={i}
                                className={`max-w-full rounded-md px-1.5 py-0.5 text-[11px] font-medium [overflow-wrap:anywhere] ${badge}`}>{texto}</span>)}
                        </span>
                    </span>
                </span>
            </button>
            <button type="button" aria-expanded={revelado} aria-controls={acaoId}
                aria-label={revelado ? 'Recolher ação de feedback' : 'Revelar ação de feedback'}
                onClick={() => onRevelar(!revelado)}
                className={`my-auto mr-1.5 grid h-11 w-8 shrink-0 cursor-pointer place-items-center rounded-lg hover:bg-sky-500/10 focus-visible:outline-2 focus-visible:outline-sky-500 ${auxiliar} ${movimento}`}>
                {revelado ? <ChevronRight size={17} aria-hidden="true" /> : <ChevronLeft size={17} aria-hidden="true" />}
            </button>
        </div>
        <button id={acaoId} type="button" aria-label={acao + ' de ' + nome} title={acao} aria-hidden={!revelado}
            tabIndex={revelado ? 0 : -1} disabled={!revelado} onClick={onAbrir} style={{ width: larguraAcao }}
            className={`absolute inset-y-0 right-0 grid place-items-center rounded-r-2xl pl-1 enabled:cursor-pointer enabled:hover:brightness-110 enabled:hover:shadow-md focus-visible:outline-2 focus-visible:-outline-offset-4 ${botaoAzul} ${movimento}`}>
            <MessageSquareText size={22} aria-hidden="true" />
        </button>
    </motion.li>;
}
