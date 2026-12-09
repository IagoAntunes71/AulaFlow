'use client';

import { motion, useIsPresent, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';
import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';

export default function ModalFinanceiroAdminR4({ titulo, subtitulo, escuro, ocupado = false, fechar, children }: {
    titulo: string;
    subtitulo?: string;
    escuro: boolean;
    ocupado?: boolean;
    fechar: () => void;
    children: ReactNode | ((sair: () => void) => ReactNode);
}) {
    const dialogo = useRef<HTMLDialogElement>(null);
    const tituloId = useId();
    const reduzir = useReducedMotion();
    const presente = useIsPresent();
    const oculto = reduzir ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 10 };

    useLayoutEffect(() => {
        const elemento = dialogo.current;
        elemento?.showModal();
        elemento?.focus({ preventScroll: true });
        return () => elemento?.close();
    }, []);

    function sair() {
        if (!ocupado && presente) fechar();
    }

    return <dialog ref={dialogo} tabIndex={-1} aria-labelledby={tituloId}
        onCancel={evento => { evento.preventDefault(); sair(); }}
        className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto overscroll-contain border-0 bg-transparent p-0 outline-none backdrop:bg-black/50 backdrop:backdrop-blur-sm">
        <div className="flex min-h-full items-center justify-center p-4" onClick={evento => {
            if (evento.target === evento.currentTarget) sair();
        }}>
            <motion.section initial={reduzir ? false : oculto} animate={{ opacity: 1, scale: 1, y: 0 }} exit={oculto}
                transition={{ duration: reduzir ? 0 : 0.18, ease: 'easeOut' }} inert={!presente}
                className={`my-auto grid w-full max-w-lg gap-4 rounded-2xl border border-current/10 p-5 shadow-2xl sm:p-6 ${escuro ? 'bg-[#151E32] text-slate-100 [--r4-painel:#151E32] [color-scheme:dark]' : 'bg-white text-slate-900 [--r4-painel:#FFFFFF]'}`}>
                <header className="flex items-start justify-between gap-3">
                    <div><h2 id={tituloId} className="text-lg font-bold">{titulo}</h2>
                        {subtitulo && <p className="text-sm opacity-80">{subtitulo}</p>}</div>
                    <motion.button type="button" aria-label="Fechar" disabled={ocupado} onClick={sair}
                        whileTap={reduzir ? undefined : { scale: 0.95 }}
                        className="grid size-10 shrink-0 place-items-center rounded-xl border border-current/15 transition-colors hover:bg-[#38BDF8]/10 focus-visible:outline-2 focus-visible:outline-[#38BDF8] disabled:opacity-50"><X size={18} /></motion.button>
                </header>
                {typeof children === 'function' ? children(sair) : children}
            </motion.section>
        </div>
    </dialog>;
}
