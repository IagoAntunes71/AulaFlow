'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ChevronDown, X } from 'lucide-react';
import css from './RecepcaoR4.module.css';

export const mola = { type: 'spring', stiffness: 420, damping: 32 } as const;

export function Acordeao({ titulo, ativo, inicial = false, children }: {
    titulo: string; ativo?: boolean; inicial?: boolean; children: ReactNode;
}) {
    const [aberto, setAberto] = useState(inicial);
    const id = useId();
    const reduzir = useReducedMotion();
    return <div className={css.grupoFiltros}>
        <button type="button" className={css.acordeao} aria-expanded={aberto} aria-controls={aberto ? id : undefined}
            onClick={() => setAberto(!aberto)}>
            {titulo}{ativo && <small>Ativo</small>}
            <motion.span animate={{ rotate: aberto ? 180 : 0 }} transition={reduzir ? { duration: 0 } : mola}><ChevronDown size={14} /></motion.span>
        </button>
        <AnimatePresence initial={false}>{aberto && <motion.div id={id}
            initial={reduzir ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} transition={reduzir ? { duration: 0 } : mola} className={css.acordeaoConteudo}>
            {children}
        </motion.div>}</AnimatePresence>
    </div>;
}

export function MenuRecepcao({ rotulo, escuro, contador, discreto, classe, descricao, disabled, children }: {
    rotulo: string; escuro: boolean; contador?: number; discreto?: boolean; classe?: string;
    descricao?: string; disabled?: boolean; children: (fechar: () => void) => ReactNode;
}) {
    const botao = useRef<HTMLButtonElement>(null);
    const painel = useRef<HTMLDivElement>(null);
    const id = useId();
    const reduzir = useReducedMotion();
    const [posicao, setPosicao] = useState<{ left: number; top: number; width: number } | null>(null);
    function fechar() {
        setPosicao(null);
        botao.current?.focus();
    }
    const aberto = !!posicao;

    useEffect(() => {
        if (!aberto) return;
        function fora(e: PointerEvent) {
            const alvo = e.target as Node;
            if (!botao.current?.contains(alvo) && !painel.current?.contains(alvo)) setPosicao(null);
        }
        function teclado(e: KeyboardEvent) {
            if (e.key !== 'Escape') return;
            e.preventDefault();
            setPosicao(null);
            botao.current?.focus();
        }
        function fecharAoMover(e: Event) {
            if (!(e.target instanceof Node) || !painel.current?.contains(e.target)) setPosicao(null);
        }
        painel.current?.focus();
        document.addEventListener('pointerdown', fora);
        document.addEventListener('keydown', teclado);
        window.addEventListener('scroll', fecharAoMover, true);
        window.addEventListener('resize', fecharAoMover);
        return () => {
            document.removeEventListener('pointerdown', fora);
            document.removeEventListener('keydown', teclado);
            window.removeEventListener('scroll', fecharAoMover, true);
            window.removeEventListener('resize', fecharAoMover);
        };
    }, [aberto]);

    return <>
        <motion.button type="button" ref={botao} className={classe || css.menuTrigger} data-discreto={discreto}
            aria-expanded={aberto} aria-controls={aberto ? id : undefined} aria-label={descricao} disabled={disabled}
            whileTap={reduzir ? undefined : { scale: 0.97 }} transition={reduzir ? { duration: 0 } : mola} onClick={() => {
                if (aberto) { fechar(); return; }
                const rect = botao.current?.getBoundingClientRect();
                if (!rect) return;
                const width = Math.min(Math.max(rect.width, 220), 320, window.innerWidth - 16);
                setPosicao({ width, left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)),
                    top: Math.max(8, Math.min(rect.bottom + 6, window.innerHeight - 280)) });
            }}>
            {rotulo}{contador !== undefined && <b>{contador}</b>}<ChevronDown size={14} aria-hidden="true" />
        </motion.button>
        {typeof document !== 'undefined' && createPortal(<AnimatePresence>
            {posicao && <motion.div ref={painel} id={id} tabIndex={-1} role="group" aria-label={descricao || rotulo}
                className={css.menuFlutuante} data-tema={escuro ? 'escuro' : 'claro'} style={posicao}
                initial={reduzir ? false : { opacity: 0, scale: 0.96, y: -4 }} animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96 }} transition={reduzir ? { duration: 0 } : mola}>
                {children(fechar)}
            </motion.div>}
        </AnimatePresence>, document.body)}
    </>;
}

export function DialogoLote({ ocupado, fechar, children }: { ocupado: boolean; fechar: () => void; children: ReactNode }) {
    const dialogo = useRef<HTMLDialogElement>(null);
    const titulo = useId();
    const reduzir = useReducedMotion();
    useLayoutEffect(() => {
        const elemento = dialogo.current;
        elemento?.showModal();
        return () => elemento?.close();
    }, []);
    return <motion.dialog ref={dialogo} className={css.dialogoLote} aria-labelledby={titulo}
        initial={reduzir ? false : { opacity: 0, scale: 0.95, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={reduzir ? { duration: 0 } : { type: 'spring', stiffness: 400, damping: 30 }} onCancel={(e) => { e.preventDefault(); if (!ocupado) fechar(); }}>
        <header><h2 id={titulo}>Editar seleção</h2>
            <button type="button" aria-label="Fechar" disabled={ocupado} onClick={fechar}><X size={18} /></button>
        </header>
        {children}
    </motion.dialog>;
}
