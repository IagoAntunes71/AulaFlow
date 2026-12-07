'use client';

import { motion, useReducedMotion } from "motion/react";
import { NumeroInicio, molaInicio } from "./InicioMotion";
import { useId, useRef, useState } from 'react';
import { Eye, EyeOff, Wallet, Clock3 } from 'lucide-react';
import { acaoPortal } from './NavegacaoPortal';

export default function ResumoCarteira({ mes, onPendencias, subtotal, desconto, saldo, aulasDisponiveis, comprometido, quantidade, aberto, formatar, oculto, alternar, escuro }: {
    mes: string; onPendencias: () => void; subtotal: number; desconto: number; aulasDisponiveis?: number; saldo: number; comprometido: number; quantidade: number; aberto: number;
    formatar: (valor: number) => string; oculto: boolean; alternar: () => void; escuro: boolean;
}) {
    const reduzido = useReducedMotion();
    const ocultacao = oculto && !reduzido ? { filter: 'blur(3px)', opacity: 0.65 } : { filter: 'blur(0px)', opacity: 1 };
    const dinheiro = (valor: number) => <motion.span animate={ocultacao}>
        {oculto ? formatar(valor) : <NumeroInicio valor={valor} formatar={formatar} />}
    </motion.span>;
    const ref = useRef<HTMLDivElement>(null);
    const id = useId();
    const [pagina, setPagina] = useState(0);
    return <div className="grid min-w-0 gap-1">
        <div id={id} ref={ref} aria-label="Resumo da carteira" tabIndex={0}
            onScroll={(e) => {
                const { scrollLeft, clientWidth } = e.currentTarget;
                if (clientWidth) setPagina(Math.min(1, Math.round(scrollLeft / clientWidth)));
            }}
            className="flex snap-x snap-mandatory gap-3 overflow-x-auto [scrollbar-width:none]">
            <section className="relative grid min-h-44 w-full shrink-0 snap-start content-between rounded-3xl bg-[radial-gradient(ellipse_at_top_right,#3679b0,transparent_68%),linear-gradient(145deg,#173b70,#102345)] p-5 text-white shadow-[inset_0_1px_0_rgba(255,255,255,.25)]">
                <div className="flex items-start justify-between gap-2">
                    <div>
                        <h3 className="flex items-center gap-2 text-sm font-semibold"><Wallet size={17} /> Créditos Disponíveis</h3>
                        {!oculto && aulasDisponiveis !== undefined && <p className="mt-2 text-xl font-black">
                            <NumeroInicio valor={aulasDisponiveis} /> {aulasDisponiveis === 1 ? 'aula de 100 min disponível' : 'aulas de 100 min disponíveis'}
                        </p>}
                        <p className="mt-1 text-sm tabular-nums">{dinheiro(saldo)}</p>
                        <span className="mt-2 inline-flex rounded-full bg-white/25 px-2 py-1 text-xs font-semibold">Válido em {mes.slice(5)}/{mes.slice(0, 4)}</span>
                    </div>
                    <button type="button" aria-label={oculto ? 'Exibir valores' : 'Ocultar valores'} className={acaoPortal + ' shrink-0 bg-white/20'} onClick={alternar}>
                        {oculto ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                </div>
                <p className="mt-4 border-t border-white/20 pt-3 text-sm font-semibold">Comprometido <strong className="ml-1">{dinheiro(comprometido)}</strong></p>
            </section>
            <button type="button" onClick={onPendencias} className={`grid w-full cursor-pointer text-left transition-all duration-200 hover:border-sky-400/50 active:scale-[0.98] min-h-44 w-full shrink-0 snap-start content-between rounded-3xl border border-amber-500/40 p-5 ${escuro ? 'bg-[#151E32]' : 'bg-white'}`}>
                <h3 className="flex items-center gap-2 text-sm font-semibold"><Clock3 size={17} className={escuro ? 'text-amber-300' : 'text-amber-700'} /> Aulas Pendentes (Pós-pago)</h3>
                <p className="mt-2 text-3xl font-black tracking-tight tabular-nums">{formatar(aberto)}</p>
                {desconto > 0 && <span className="mt-2 flex flex-wrap gap-2 text-xs">
                    <span>Subtotal: {formatar(subtotal)}</span>
                    <span className="rounded-full bg-sky-500/15 px-2 py-0.5 font-semibold">Desconto pacote {desconto}%</span>
                </span>}
                <p className="mt-3 text-sm">{quantidade} {quantidade === 1 ? 'aula pendente' : 'aulas pendentes'} no mês</p>
            </button>
        </div>
        <div className="flex justify-center" aria-label="Cartão do resumo">
            {['Créditos disponíveis', 'Aulas pendentes'].map((nome, index) => <button key={nome} type="button" aria-label={nome} aria-controls={id}
                aria-pressed={pagina === index} onClick={() => {
                    const faixa = ref.current;
                    faixa?.children[index]?.scrollIntoView({ block: 'nearest', inline: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
                }} className="grid min-h-8 min-w-9 cursor-pointer place-items-center rounded-full transition-all duration-150 active:scale-[0.98]">
                {pagina === index ? <motion.span layoutId={reduzido ? undefined : "passeCarteiraAtivo"} transition={molaInicio} className="h-2 w-5 rounded-full bg-sky-500" /> : <span className="size-2 rounded-full bg-slate-400" />}
            </button>)}
        </div>
    </div>;
}
