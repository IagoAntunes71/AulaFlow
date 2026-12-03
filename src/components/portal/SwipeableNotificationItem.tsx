'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, Trash2 } from 'lucide-react';

export default function SwipeableNotificationItem({ children, lida, ativa, selecionar, executar, escuro }: {
    children: ReactNode; lida: boolean; ativa: boolean; selecionar: () => void;
    executar: () => Promise<boolean>; escuro: boolean;
}) {
    const [offset, mover] = useState(0);
    const [arrastando, arrastar] = useState(false);
    const [saindo, sair] = useState(false);
    const gesto = useRef<{ x: number; y: number; horizontal: boolean } | null>(null);
    const retorno = useRef<ReturnType<typeof setTimeout> | null>(null);
    useEffect(() => () => { if (retorno.current) clearTimeout(retorno.current); }, []);
    const Icone = lida ? Trash2 : Check;
    const acao = lida ? 'Excluir' : 'Lida';

    async function aplicar() {
        if (saindo) return;
        sair(true);
        await new Promise((resolve) => setTimeout(resolve, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 250));
        if (!await executar()) { sair(false); mover(0); }
    }
    return <li className={`relative grid overflow-hidden rounded-2xl transition-all duration-250 motion-reduce:transition-none ${saindo ? 'grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr] opacity-100'}`}>
        <div className="relative min-h-0 overflow-hidden">
            <button type="button" onClick={() => void aplicar()} aria-label={acao} onFocus={() => { selecionar(); mover(-96); }} onBlur={() => mover(0)}
                className={`absolute inset-y-0 right-0 flex w-24 items-center justify-center gap-1 text-xs font-bold ${lida ? 'bg-red-500 text-slate-950' : 'bg-[#38BDF8] text-slate-950'}`}>
                <Icone size={16} aria-hidden="true" />{acao}
            </button>
            <div
                style={{ transform: `translateX(${saindo ? '-100%' : (ativa ? offset : 0) + 'px'})` }}
                className={`relative touch-pan-y select-none rounded-2xl border border-slate-500/25 p-3 ${escuro ? 'bg-[#151E32]' : 'bg-white'} ${arrastando ? '' : 'transition-transform duration-250 ease-[cubic-bezier(0.2,0.8,0.3,1.2)] motion-reduce:transition-none'}`}
                onPointerDown={(e) => {
                    if (!e.isPrimary || e.button !== 0 || saindo) return;
                    if (retorno.current) clearTimeout(retorno.current);
                    gesto.current = { x: e.clientX, y: e.clientY, horizontal: false };
                    e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                    const inicio = gesto.current;
                    if (!inicio) return;
                    const dx = e.clientX - inicio.x, dy = e.clientY - inicio.y;
                    if (!inicio.horizontal && (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy))) return;
                    inicio.horizontal = true;
                    selecionar();
                    arrastar(true);
                    mover(Math.max(-e.currentTarget.offsetWidth, Math.min(0, dx)));
                }}
                onPointerUp={(e) => {
                    const inicio = gesto.current;
                    gesto.current = null;
                    arrastar(false);
                    const distancia = inicio?.horizontal ? inicio.x - e.clientX : 0;
                    if (distancia >= e.currentTarget.offsetWidth * 0.45) void aplicar();
                    else if (distancia >= 24) {
                        mover(-96);
                        retorno.current = setTimeout(() => mover(0), 2400);
                    } else mover(0);
                }}
                onPointerCancel={() => { gesto.current = null; mover(0); arrastar(false); }}>
                {children}
            </div>
        </div>
    </li>;
}
