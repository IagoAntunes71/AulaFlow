'use client';

import { animate, motion, useMotionValue, useMotionValueEvent, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import css from './MovimentoInicioProfessor.module.css';

export const molaInicio = { type: 'spring', stiffness: 380, damping: 30 } as const;
export const classeGavetaProfessor = css.gaveta;

export function AlcaGavetaProfessor({ fechar, ocupado }: { fechar: () => void; ocupado: boolean }) {
    const y = useMotionValue(0);
    const reduzido = useReducedMotion();
    const alca = useRef<HTMLButtonElement>(null);
    useMotionValueEvent(y, 'change', (deslocamento) => {
        const dialogo = alca.current?.closest('dialog');
        if (dialogo) dialogo.style.translate = reduzido ? '' : `0 ${Math.max(0, deslocamento)}px`;
    });
    return <motion.button ref={alca} transformTemplate={() => 'none'} type="button" className={css.alca} aria-label="Fechar gaveta" disabled={ocupado}
        onClick={fechar} drag={ocupado ? false : 'y'} dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.45 }} dragMomentum={false} style={{ y }}
        onDragEnd={(_, info) => {
            if (info.offset.y > 65 || (info.offset.y > 25 && info.velocity.y > 450)) fechar();
            if (reduzido) y.set(0);
            else void animate(y, 0, molaInicio);
        }}>
        <span />
    </motion.button>;
}

export function ContadorProfessor({ valor }: { valor: number }) {
    const reduzido = useReducedMotion();
    const atual = useRef(0);
    const [exibido, setExibido] = useState(0);
    useEffect(() => {
        const exibir = (numero: number) => {
            atual.current = numero;
            setExibido(Math.floor(numero + 0.0001));
        };
        if (reduzido) {
            exibir(valor);
            return;
        }
        const animacao = animate(atual.current, valor, { duration: 0.48, ease: 'easeOut', onUpdate: exibir });
        return () => animacao.stop();
    }, [valor, reduzido]);
    return <><span className="sr-only">{valor}</span><span aria-hidden="true" className="tabular-nums">{reduzido ? valor : exibido}</span></>;
}
