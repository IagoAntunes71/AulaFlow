'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';

const mesAno = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const somenteMes = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' });
const referencia = new Intl.DateTimeFormat('sv-SE', { year: 'numeric', month: '2-digit', timeZone: 'America/Bahia' });
const inicialMaiuscula = (texto: string) => texto.charAt(0).toLocaleUpperCase('pt-BR') + texto.slice(1);
const anos = Array.from({ length: 100 }, (_, i) => 2000 + i);
const meses = Array.from({ length: 12 }, (_, i) =>
    inicialMaiuscula(somenteMes.format(new Date(Date.UTC(2020, i, 1)))));

export function competenciaAtualR4() {
    return referencia.format(new Date());
}

export function formatarMesCompetencia(competencia: string) {
    return inicialMaiuscula(mesAno.format(new Date(competencia + '-01T12:00:00Z')));
}

function deslocarMes(valor: string, delta: number) {
    const data = new Date(valor + '-01T12:00:00Z');
    data.setUTCMonth(data.getUTCMonth() + delta);
    return data.toISOString().slice(0, 7);
}

export default function SeletorCompetenciaR4({ valor, alterar, escuro, disabled = false }: {
    valor: string; alterar: (valor: string) => void; escuro: boolean; disabled?: boolean;
}) {
    const [aberto, setAberto] = useState(false);
    const [ano, setAno] = useState(() => Number(valor.slice(0, 4)));
    const raiz = useRef<HTMLDivElement>(null);
    const gatilho = useRef<HTMLButtonElement>(null);
    const seletorAno = useRef<HTMLSelectElement>(null);
    const id = useId();
    const reduzir = useReducedMotion();
    const atual = competenciaAtualR4();
    const superficie = escuro ? 'bg-[#151E32] text-slate-100 [color-scheme:dark]' : 'bg-white text-slate-900';
    const botao = 'inline-flex min-h-8 items-center justify-center rounded-full px-2 transition-colors hover:bg-sky-500/10 focus-visible:outline-2 focus-visible:outline-sky-500 disabled:opacity-40';

    useEffect(() => {
        if (!aberto || disabled) return;
        seletorAno.current?.focus({ preventScroll: true });
        function fora(evento: PointerEvent) {
            if (evento.target instanceof Node && !raiz.current?.contains(evento.target)) setAberto(false);
        }
        document.addEventListener('pointerdown', fora);
        return () => document.removeEventListener('pointerdown', fora);
    }, [aberto, disabled]);

    function escolher(mes: string) {
        alterar(mes);
        setAberto(false);
        gatilho.current?.focus();
    }

    return <div ref={raiz} className="relative w-fit max-w-full" onBlur={evento => {
        if (!evento.currentTarget.contains(evento.relatedTarget)) setAberto(false);
    }} onKeyDown={evento => {
        if (aberto && evento.key === 'Escape') {
            evento.preventDefault();
            evento.stopPropagation();
            setAberto(false);
            gatilho.current?.focus();
        }
    }}>
        <div className={'flex h-10 items-center gap-1 rounded-full border border-current/15 px-2 ' + superficie}>
            <button type="button" aria-label="Mês anterior" className={botao} disabled={disabled || valor === '2000-01'}
                onClick={() => alterar(deslocarMes(valor, -1))}><ChevronLeft size={16} aria-hidden="true" /></button>
            <motion.button ref={gatilho} type="button" disabled={disabled} aria-expanded={aberto && !disabled} aria-controls={aberto && !disabled ? id : undefined}
                aria-label={'Competência, ' + formatarMesCompetencia(valor)}
                whileTap={reduzir ? undefined : { scale: 0.97 }} className={botao + ' gap-2 whitespace-nowrap text-sm font-semibold'}
                onClick={() => { setAno(Number(valor.slice(0, 4))); setAberto(v => !v); }}>
                <Calendar size={16} className="shrink-0 text-sky-500" aria-hidden="true" />{formatarMesCompetencia(valor)}
            </motion.button>
            <button type="button" aria-label="Próximo mês" className={botao} disabled={disabled || valor === '2099-12'}
                onClick={() => alterar(deslocarMes(valor, 1))}><ChevronRight size={16} aria-hidden="true" /></button>
        </div>
        <AnimatePresence>
            {aberto && !disabled && <motion.div id={id} role="group" aria-label="Selecionar competência"
                initial={reduzir ? false : { opacity: 0, y: -4, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0 }} transition={{ duration: reduzir ? 0 : 0.16 }}
                className={'absolute left-0 top-full z-30 mt-2 grid w-64 max-w-[calc(100vw-2rem)] gap-2 rounded-2xl border border-current/15 p-3 shadow-xl ' + superficie}>
                <label className="flex items-center justify-between gap-3 text-sm font-semibold">Ano
                    <select ref={seletorAno} className={'rounded-lg border border-current/15 p-1.5 ' + superficie}
                        value={ano} onChange={e => setAno(Number(e.target.value))}>
                        {anos.map(item => <option key={item} value={item}>{item}</option>)}
                    </select>
                </label>
                <div className="grid grid-cols-3 gap-1">
                    {meses.map((nome, indice) => {
                        const mes = ano + '-' + String(indice + 1).padStart(2, '0');
                        return <button key={nome} type="button" aria-pressed={mes === valor} onClick={() => escolher(mes)}
                            className={botao + ' px-1 text-xs aria-pressed:bg-sky-500/20'}>{nome}</button>;
                    })}
                </div>
                {(valor !== atual || ano !== Number(atual.slice(0, 4))) && <button type="button" onClick={() => escolher(atual)}
                    className={botao + ' justify-self-start text-sm font-semibold'}>Mês atual</button>}
            </motion.div>}
        </AnimatePresence>
    </div>;
}
