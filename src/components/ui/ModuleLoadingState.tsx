'use client';

import { Fragment, type ReactNode } from 'react';
import { Activity } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

export default function ModuleLoadingState({
    title = 'Carregando dados...',
    subtitle = 'Buscando os dados desta tela.',
    compact = false,
    dark,
}: {
    title?: string;
    subtitle?: string;
    compact?: boolean;
    dark?: boolean;
}) {
    const reduce = useReducedMotion();
    const surface = dark === undefined
        ? 'border-slate-200/80 bg-white/90 text-slate-900 [[data-tema=escuro]_&]:border-slate-800 [[data-tema=escuro]_&]:bg-[#151E32]/90 [[data-tema=escuro]_&]:text-white'
        : dark ? 'border-slate-800 bg-[#151E32]/90 text-white' : 'border-slate-200/80 bg-white/90 text-slate-900';
    const muted = dark === undefined ? 'text-slate-500 [[data-tema=escuro]_&]:text-slate-400' : dark ? 'text-slate-400' : 'text-slate-500';
    const accent = dark === undefined ? 'text-[#0284C7] [[data-tema=escuro]_&]:text-[#38BDF8]' : dark ? 'text-[#38BDF8]' : 'text-[#0284C7]';

    return <motion.div role="status" aria-live="polite"
        initial={reduce ? false : { opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={reduce ? undefined : { opacity: 0, scale: 0.96 }}
        transition={{ duration: reduce ? 0 : 0.18 }}
        className={`flex w-full flex-col items-center justify-center px-4 ${compact ? 'py-5' : 'min-h-[52vh] py-12'}`}>
        <div className={`flex w-full max-w-sm flex-col items-center rounded-2xl border px-8 py-7 text-center shadow-sm backdrop-blur-xs ${surface}`}>
            <span aria-hidden="true" className={`relative mb-4 grid size-11 place-items-center ${accent}`}>
                <span className="absolute inset-0 rounded-full border-2 border-current/20 border-t-current motion-safe:animate-spin" />
                <span className="absolute inset-1 rounded-full border border-current/20 border-b-current motion-safe:animate-spin [animation-direction:reverse]" />
                <Activity size={15} />
            </span>
            <p className="text-sm font-semibold">{title}</p>
            <p className={`mt-1 text-xs ${muted}`}>{subtitle}</p>
        </div>
    </motion.div>;
}

export function ModuleLoadingBoundary({ loading, children, ...props }: Parameters<typeof ModuleLoadingState>[0] & {
    loading: boolean;
    children: ReactNode;
}) {
    return <AnimatePresence mode="wait">
        {loading ? <ModuleLoadingState key="loading" {...props} /> : <Fragment key="content">{children}</Fragment>}
    </AnimatePresence>;
}
