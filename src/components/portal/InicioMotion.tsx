'use client';

import { AnimatePresence, animate, motion, useReducedMotion } from 'motion/react';
import { ChevronDown, Info } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

export const molaInicio = { type: 'spring', stiffness: 380, damping: 30 } as const;

export function RegrasInicio({ titulo, children }: { titulo: string; children: ReactNode }) {
    const [aberto, setAberto] = useState(false);
    const id = useId();
    const reduzido = useReducedMotion();
    return <section className="r4-painel overflow-hidden rounded-2xl border">
        <motion.button type="button" aria-expanded={aberto} aria-controls={id}
            whileTap={reduzido ? undefined : { scale: 0.99 }}
            onClick={() => setAberto(!aberto)}
            className="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left text-sm font-semibold">
            <Info size={18} className="shrink-0 text-[var(--editorial-accent)]" aria-hidden="true" />
            <span className="flex-1">{titulo}</span>
            <motion.span animate={{ rotate: aberto ? 180 : 0 }} transition={reduzido ? { duration: 0 } : molaInicio}>
                <ChevronDown size={16} aria-hidden="true" />
            </motion.span>
        </motion.button>
        <div id={id} inert={!aberto}>
            <AnimatePresence initial={false}>
                {aberto && <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }} transition={reduzido ? { duration: 0 } : molaInicio}
                    className="overflow-hidden"><div className="px-4 pb-4">{children}</div></motion.div>}
            </AnimatePresence>
        </div>
    </section>;
}

export function NumeroInicio({ valor, formatar = Math.round }: { valor: number; formatar?: (valor: number) => string | number }) {
    const reduzido = useReducedMotion();
    const atual = useRef(0);
    const [numero, setNumero] = useState(0);
    useEffect(() => {
        if (reduzido) return;
        const animacao = animate(atual.current, valor, {
            duration: 0.38, ease: 'easeOut',
            onUpdate: (n) => { atual.current = n; setNumero(n); },
        });
        return () => animacao.stop();
    }, [valor, reduzido]);
    return <><span className="sr-only">{formatar(valor)}</span><span className="tabular-nums" aria-hidden="true">{formatar(reduzido ? valor : numero)}</span></>;
}
