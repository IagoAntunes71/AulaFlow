'use client';

import type { useEditorLayoutR4 } from './EditorLayoutR4';
import { motion, useReducedMotion } from 'motion/react';
import { ContadorProfessor, molaInicio } from './MovimentoInicioProfessor';
import type { CSSProperties, ReactNode } from 'react';
import { CheckCircle2, Clock3, Flag } from 'lucide-react';
import { obterIniciais } from './types';
import css from './MetaFeedbackR4.module.css';

export const marcosFeedback = [
    [0, 'Péssimo'], [25, 'Precisa melhorar'], [40, 'Melhorou um pouco'],
    [55, 'Já foi mais da metade'], [70, 'Bom'], [85, 'Muito bom'], [100, 'Excelente professor'],
] as const;

export function obterProgressoFeedback(feitos: number, total: number) {
    const percentual = total > 0 ? Math.min(100, Math.max(0, feitos / total * 100)) : 0;
    const rotulo = marcosFeedback.reduce<string>((atual, [marca, nome]) => percentual >= marca ? nome : atual, marcosFeedback[0][1]);
    return { percentual, rotulo, exibicao: Math.floor(percentual) };
}

export default function MetaFeedbackR4({ professor, feitos, total, vencidos, compacto = false, itemLayout, children, onFiltrar, animado = false }: {
    professor: string; feitos: number; total: number; vencidos: number; compacto?: boolean;
    children?: ReactNode;
    animado?: boolean;
    onFiltrar?: (filtro: 'feitos' | 'faltam') => void;
    itemLayout?: ReturnType<ReturnType<typeof useEditorLayoutR4>['item']>;
}) {
    const reduzido = useReducedMotion();
    const { percentual, rotulo, exibicao } = obterProgressoFeedback(feitos, total);
    const contador = (valor: number) => animado ? <ContadorProfessor valor={valor} /> : valor;
    function atalho(filtro: 'feitos' | 'faltam', contagem: number) {
        return onFiltrar && <button type="button" onClick={() => onFiltrar(filtro)}
            aria-label={filtro === 'feitos' ? `Ver feedbacks feitos (${contagem})` : `Ver feedbacks que faltam (${contagem})`}
            className="absolute inset-0 rounded-[inherit] transition-all duration-150 ease-out hover:bg-sky-500/10 active:scale-[0.98] motion-reduce:transition-none" />;
    }

    return <article className={css.meta} data-compacto={compacto} {...itemLayout}>
        <div className={css.cabecalho}>
            <div className={css.identidade}>
                
                <h3>{professor}</h3>
                <strong className={css.numero}>{contador(exibicao)}<small>%</small></strong>
                <span className={css.faixa}>{rotulo}</span>
            </div>
            <dl className={css.indicadores}>
                <div className="relative"><dt><CheckCircle2 size={15} /> Feitos</dt><dd>{contador(feitos)} <small>de {total}</small>{atalho('feitos', feitos)}</dd></div>
                <div className="relative"><dt><Flag size={15} /> Faltam</dt><dd>{contador(Math.max(0, total - feitos))}{atalho('faltam', Math.max(0, total - feitos))}</dd></div>
                <div><dt><Clock3 size={15} /> Vencidos</dt><dd>{contador(vencidos)}</dd></div>
            </dl>
        </div>
        <div className={css.regua} style={{ '--percentual': `${percentual}%` } as CSSProperties}>
            <div className={css.trilha} role="progressbar" aria-label={`Feedbacks de ${professor}`}
                aria-valuemin={0} aria-valuemax={100} aria-valuenow={exibicao} aria-valuetext={`${exibicao}% · ${rotulo}`}>
                {animado ? <>
                    <motion.span className={css.preenchimento} initial={reduzido ? false : { scaleX: 0 }}
                        style={{ width: '100%', originX: 0 }} animate={{ scaleX: percentual / 100 }}
                        transition={reduzido ? { duration: 0 } : molaInicio} />
                    <motion.span className={css.marcador} aria-hidden="true" initial={reduzido ? false : { left: '0%' }}
                        animate={{ left: percentual + '%' }} transition={reduzido ? { duration: 0 } : molaInicio}>{obterIniciais(professor)}</motion.span>
                </> : <>
                    <span className={css.preenchimento} />
                    <span className={css.marcador} aria-hidden="true">{obterIniciais(professor)}</span>
                </>}
                {marcosFeedback.slice(1, -1).map(([marca]) => <i key={marca} style={{ left: `${marca}%` }} aria-hidden="true" />)}
            </div>
            {!compacto && <ol className={css.marcos}>
                {marcosFeedback.map(([marca, nome]) => <li key={marca} data-atingido={percentual >= marca}
                    style={{ '--marca': `${marca}%` } as CSSProperties}><strong>{marca}%</strong><span>{nome}</span></li>)}
            </ol>}
        </div>
        {children}
    </article>;
}
