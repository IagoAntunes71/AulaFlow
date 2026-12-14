'use client';

import { useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check } from 'lucide-react';

export interface NotificacaoClinCare {
    id: number;
    titulo: string;
    subtitulo: string;
}

export default function ToastClinCareR4({
    notificacao,
    onFechar,
    duracaoMs = 3500,
}: {
    notificacao: NotificacaoClinCare | null;
    onFechar: () => void;
    duracaoMs?: number;
}) {
    const reduzirMovimento = useReducedMotion();

    useEffect(() => {
        if (!notificacao) return;
        const timer = window.setTimeout(() => {
            onFechar();
        }, duracaoMs);
        return () => window.clearTimeout(timer);
    }, [notificacao, duracaoMs, onFechar]);

    return (
        <div
            aria-live="polite"
            aria-atomic="true"
            className="fixed top-4 right-4 z-[80] pointer-events-none flex flex-col items-end"
        >
            <AnimatePresence mode="wait">
                {notificacao && (
                    <motion.div
                        key={notificacao.id}
                        role="status"
                        onClick={onFechar}
                        title="Clique para fechar"
                        initial={reduzirMovimento ? { opacity: 0 } : { opacity: 0, x: 48, scale: 0.96 }}
                        animate={{ opacity: 1, x: 0, scale: 1 }}
                        exit={reduzirMovimento ? { opacity: 0 } : { opacity: 0, x: 48, scale: 0.96 }}
                        transition={
                            reduzirMovimento
                                ? { duration: 0 }
                                : { type: 'spring', stiffness: 420, damping: 32 }
                        }
                        className="pointer-events-auto cursor-pointer select-none bg-[#0A3668] dark:bg-[#0D4380] border border-sky-400/25 text-white rounded-xl px-4 py-3.5 shadow-2xl min-w-[290px] max-w-[380px] flex items-center gap-3.5 transition-colors hover:bg-[#0C3F78] dark:hover:bg-[#104E94]"
                    >
                        <span
                            aria-hidden="true"
                            className="w-6 h-6 rounded-full bg-white text-[#0A3668] flex items-center justify-center shrink-0 shadow-xs"
                        >
                            <Check className="w-3.5 h-3.5" strokeWidth={3} />
                        </span>
                        <div className="min-w-0 flex-1">
                            <p className="text-sm font-bold leading-tight text-white">
                                {notificacao.titulo}
                            </p>
                            <p className="text-xs text-white/90 mt-0.5 leading-snug break-words">
                                {notificacao.subtitulo}
                            </p>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
