'use client';

import { useEffect, useRef, type CSSProperties } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { LISTA_STATUS_AULA_R4 } from '@/lib/agenda-status-r4';
import { CORES_STATUS_R4 } from '@/lib/operacao-r4';
import { CORES_MAPA_R4 } from '@/lib/visual-mapa';
import css from './DetalhesAula.module.css';

export const STATUS_USADOS_MAPA = LISTA_STATUS_AULA_R4.filter(({ valor }) =>
    ['agendado', 'confirmado', 'realizado', 'desmarcado_com_cobranca', 'desmarcado_sem_cobranca', 'cancelado'].includes(valor));

export default function SeletorStatusAulaR4({ valor, opcoes, cores, disabled, rotulo, onChange }: {
    valor: string;
    opcoes: { valor: string; rotulo: string }[];
    cores: Record<string, { cor: string | null } | undefined>;
    disabled?: boolean;
    rotulo: string;
    onChange: (valor: string) => void;
}) {
    const detalhes = useRef<HTMLDetailsElement>(null);

    useEffect(() => {
        function fecharAoTocarFora(evento: PointerEvent) {
            const seletor = detalhes.current;
            if (seletor?.open && evento.target instanceof Node && !seletor.contains(evento.target)) {
                seletor.open = false;
            }
        }

        document.addEventListener('pointerdown', fecharAoTocarFora);
        return () => document.removeEventListener('pointerdown', fecharAoTocarFora);
    }, []);

    const ponto = (status: string) => ({ '--ponto-status': cores[status]?.cor || CORES_MAPA_R4[status] ||
        CORES_STATUS_R4[status] || 'var(--mudo)' }) as CSSProperties;
    return <details ref={detalhes} className={css.statusDetalhe} onBlur={(e) => {
        // No toque, o botão pode receber o clique sem receber foco.
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false;
    }} onKeyDown={(e) => {
        if (e.key === 'Escape' && e.currentTarget.open) {
            e.preventDefault();
            e.stopPropagation();
            e.currentTarget.open = false;
            e.currentTarget.querySelector('summary')?.focus();
        }
    }}>
        <summary className={css.status + ' list-none transition-colors duration-200 ease-in-out'}
            aria-label={rotulo} aria-disabled={disabled || undefined} style={ponto(valor)}
            onClick={(e) => { if (disabled) e.preventDefault(); }}>
            <span className={css.ponto} />{opcoes.find((item) => item.valor === valor)?.rotulo || valor}<ChevronDown size={13} />
        </summary>
        <ul className={css.opcoesStatus + ' transition-all duration-150 ease-out motion-safe:starting:scale-95 motion-safe:starting:opacity-0'}>
            {opcoes.map((item) => <li key={item.valor}><button type="button" style={ponto(item.valor)}
                className="touch-manipulation max-sm:min-h-11 transition-colors duration-200 ease-in-out active:scale-[0.98]" aria-current={item.valor === valor} disabled={disabled}
                onClick={(e) => {
                    const seletor = e.currentTarget.closest('details');
                    if (seletor) seletor.open = false;
                    seletor?.querySelector('summary')?.focus();
                    if (item.valor !== valor) onChange(item.valor);
                }}><i aria-hidden="true" />{item.rotulo}{item.valor === valor && <Check size={14} />}</button></li>)}
        </ul>
    </details>;
}
