'use client';

import { motion, useReducedMotion } from 'motion/react';
import { PackageCheck, Plus } from 'lucide-react';
import { formatarCreditosAula, type SaldoPacote } from '@/lib/pacotesSaldo';

import css from './SaldoPacoteR4.module.css';

export const tonsSaldoPacote = {
    saudavel: css.saudavel,
    acabando: css.acabando,
    esgotado: css.esgotado,
    sem_pacote: css.semPacote,
};

export function PilulaSaldoPacote({ saldo, fechamento = false }: { saldo?: SaldoPacote; fechamento?: boolean }) {
    if (!saldo || saldo.statusSaldo === 'sem_pacote') return null;
    const rotulo = fechamento ? 'restantes' : saldo.statusSaldo === 'esgotado' ? 'aulas · Esgotado'
        : saldo.statusSaldo === 'acabando' ? 'aulas · Renovar' : 'aulas';
    return <span className={'inline-flex max-w-full items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold tabular-nums ' + tonsSaldoPacote[saldo.statusSaldo]}>
        <PackageCheck size={13} className="shrink-0" aria-hidden="true" />
        <span>{formatarCreditosAula(saldo.aulasRestantes)}/{saldo.totalPacote} {rotulo}</span>
    </span>;
}

export function ProgressoSaldoPacote({ saldo, renovar }: { saldo?: SaldoPacote; renovar: () => void }) {
    const reduzir = useReducedMotion();
    if (!saldo || saldo.statusSaldo === 'sem_pacote') return null;
    const utilizadas = Math.min(saldo.aulasUtilizadas, saldo.totalPacote);
    const cor = saldo.statusSaldo === 'esgotado' ? 'bg-rose-500' : saldo.statusSaldo === 'acabando' ? 'bg-amber-500' : 'bg-emerald-500';
    return <div className="flex flex-wrap items-center gap-2">
        <PilulaSaldoPacote saldo={saldo} fechamento />
        <div role="progressbar" aria-label="Consumo do pacote" aria-valuemin={0} aria-valuemax={saldo.totalPacote}
            aria-valuenow={utilizadas} aria-valuetext={formatarCreditosAula(saldo.aulasUtilizadas) + ' de ' + saldo.totalPacote + ' aulas utilizadas'}
            className={'h-1.5 w-24 overflow-hidden rounded-full ' + css.trilha}>
            <motion.div className={'h-full w-full origin-left rounded-full ' + cor}
                initial={false} animate={{ scaleX: utilizadas / saldo.totalPacote }} transition={{ duration: reduzir ? 0 : 0.22 }} />
        </div>
        {saldo.aulasRestantes <= 2 && <motion.button type="button" whileTap={reduzir ? undefined : { scale: 0.97 }}
            onClick={renovar} className={'inline-flex items-center gap-1 text-xs font-semibold transition-colors hover:underline ' + css.renovar}>
            <Plus size={13} aria-hidden="true" /> Renovar Pacote
        </motion.button>}
    </div>;
}
