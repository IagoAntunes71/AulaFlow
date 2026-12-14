'use client';

import { Activity } from 'lucide-react';
import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';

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
        initial={reduce ? false : { opacity: 0.75, scale: 0.99 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={reduce ? undefined : { opacity: 0.75, scale: 0.99 }}
        transition={{ duration: reduce ? 0 : 0.12 }}
        className={`flex w-full flex-col items-center justify-center px-4 ${compact ? 'py-5' : 'min-h-[52vh] py-12'}`}>
        <div className={`flex w-full max-w-sm flex-col items-center rounded-2xl border px-8 py-7 text-center shadow-sm ${surface}`}>
            <span aria-hidden="true" className={`relative mb-4 grid size-11 place-items-center ${accent}`}>
                <span className="absolute inset-0 rounded-full border-2 border-current/20 border-t-current motion-safe:animate-spin" />
                <span className="absolute inset-1 rounded-full border border-current/20 border-b-current motion-safe:animate-spin [animation-direction:reverse]" />
                <Activity size={15} />
            </span>
            <p className="text-sm font-semibold">{title.replace(/\.{3,}$/, '…')}</p>
            <p className={`mt-1 text-xs ${muted}`}>{subtitle}</p>
        </div>
    </motion.div>;
}

export function useModuleEntryLoading(pending: boolean) {
    const [entering, setEntering] = useState(true);
    if (entering && !pending) setEntering(false);
    return entering && pending;
}

export function InlineLoadingState({ title }: { title: string }) {
    return <p role="status" className="flex min-h-8 items-center gap-2 px-2 py-1.5 text-xs text-slate-600 [[data-tema=escuro]_&]:text-slate-300">
        <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-[#0284C7] motion-safe:animate-pulse [[data-tema=escuro]_&]:bg-[#38BDF8]" />
        {title}
    </p>;
}
