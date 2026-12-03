'use client';
import { useId, useRef, useState, type ReactNode } from 'react';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Home, MessageSquareText, UserRound, Wallet } from 'lucide-react';
import { adicionarDiasISO, obterAgoraBahia } from '@/lib/horarios-reforco';

export type AbaPortal = 'inicio' | 'agenda' | 'carteira' | 'feedbacks' | 'perfil';
export const acaoPortal = 'min-h-11 rounded-xl border border-slate-500/30 px-3 py-2 text-sm font-semibold cursor-pointer transition-all duration-150 ease-out active:scale-[0.98] hover:border-sky-500/60 hover:shadow-md';

export function NavegacaoPortal({ aba, mudar, escuro }: { aba: AbaPortal; mudar: (aba: AbaPortal) => void; escuro: boolean }) {
    const abas = [['inicio', 'Início', Home], ['agenda', 'Agenda', CalendarDays], ['carteira', 'Carteira', Wallet], ['feedbacks', 'Feedbacks', MessageSquareText], ['perfil', 'Perfil', UserRound]] as const;
    return <nav aria-label="Navegação do Portal do Aluno" className={`fixed inset-x-0 bottom-0 z-40 border-t border-slate-500/30 shadow-lg ${escuro ? 'bg-[#151E32]' : 'bg-white'}`}
        style={{ paddingBottom: 'var(--r4-portal-area-inferior, env(safe-area-inset-bottom, 0px))' }}>
        <ul className="mx-auto grid max-w-lg grid-cols-5 gap-1 px-2 py-1.5">
            {abas.map(([id, rotulo, Icone]) => <li key={id}><button type="button" aria-current={aba === id ? 'page' : undefined}
                onClick={() => mudar(id)} className={`flex min-h-12 w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-full text-xs font-semibold transition-colors duration-200 ease-in-out active:scale-[0.98] ${aba === id ? escuro ? 'bg-[#38BDF8] text-[#0B0F19]' : 'bg-sky-700 text-white' : 'hover:bg-sky-500/10'}`}>
                <Icone size={19} aria-hidden="true" />{rotulo}
            </button></li>)}
        </ul>
    </nav>;
}

export function CalendarioPortal({ dia, selecionar, aulas, escuro }: {
    dia: string; selecionar: (dia: string) => void; aulas: { data: string; status?: string }[]; escuro: boolean;
}) {
    const [mes, setMes] = useState(dia.slice(0, 7));
    const [expandido, setExpandido] = useState(false);
    const inicioGesto = useRef<number | null>(null);
    const arrastou = useRef(false);
    const gradeId = useId();
    const hoje = obterAgoraBahia().dataISO;
    const dataAtiva = new Date(dia + 'T12:00:00Z');
    const inicio = new Date(mes + '-01T12:00:00Z');
    const semana = adicionarDiasISO(dia, -((dataAtiva.getUTCDay() + 6) % 7));
    const primeira = adicionarDiasISO(mes + '-01', -((inicio.getUTCDay() + 6) % 7));
    const dias = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
    const marcacoes = new Set(aulas.map((aula) => aula.data));
    const ativo = escuro ? 'bg-[#38BDF8] text-[#0B0F19]' : 'bg-sky-700 text-white';

    function escolher(data: string) {
        setMes(data.slice(0, 7));
        selecionar(data);
    }
    function navegar(delta: number) {
        const alvo = new Date(inicio);
        alvo.setUTCMonth(alvo.getUTCMonth() + delta);
        setMes(alvo.toISOString().slice(0, 7));
    }
    function celula(data: string, rotulo?: string) {
        return <button key={data} type="button" aria-pressed={dia === data} aria-current={data === hoje ? 'date' : undefined}
            aria-label={data.split('-').reverse().join('/') + (marcacoes.has(data) ? ', com aula' : '')}
            onClick={() => escolher(data)}
            className={`relative grid min-h-10 cursor-pointer place-content-center rounded-xl pb-1 text-sm font-semibold transition-all duration-150 ease-out active:scale-[0.98] ${dia === data ? ativo : 'hover:bg-sky-500/15'}`}>
            {rotulo && <span className="text-[11px] font-medium">{rotulo}</span>}
            {data.slice(-2)}
            {marcacoes.has(data) && <span aria-hidden="true" className={`absolute bottom-0.5 left-1/2 size-1 -translate-x-1/2 rounded-full ${dia === data ? 'bg-current' : 'bg-sky-500'}`} />}
        </button>;
    }

    return <section aria-label="Calendário de aulas" className="r4-painel rounded-2xl border px-3 pt-3">
        <header className="mb-3 flex items-center gap-3">
            <strong className="text-4xl font-bold tabular-nums">{dia.slice(-2)}</strong>
            <div className="leading-tight">
                <p className="text-sm font-semibold capitalize">{new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'UTC' }).format(dataAtiva)}</p>
                <p className="text-xs capitalize opacity-80">{new Intl.DateTimeFormat('pt-BR', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(dataAtiva).replace(/\.?( de )/, ' ')}</p>
            </div>
            <button type="button" className={acaoPortal + ' ml-auto rounded-full'} onClick={() => escolher(hoje)}>Hoje</button>
        </header>
        <div className="grid grid-cols-7 gap-1 text-center">
            {dias.map((nome, i) => celula(adicionarDiasISO(semana, i), nome))}
        </div>
        <div id={gradeId} inert={!expandido} aria-hidden={!expandido}
            className={`grid transition-all duration-300 ease-in-out motion-reduce:transition-none ${expandido ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
            <div className="min-h-0 overflow-hidden">
                <div className="flex items-center justify-between gap-2 py-2">
                    <button type="button" className={acaoPortal} aria-label="Mês anterior" onClick={() => navegar(-1)}><ChevronLeft size={16} /></button>
                    <strong className="text-center text-sm capitalize">{new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(inicio)}</strong>
                    <button type="button" className={acaoPortal} aria-label="Próximo mês" onClick={() => navegar(1)}><ChevronRight size={16} /></button>
                </div>
                <div className="grid grid-cols-7 gap-1 text-center">
                    {dias.map((nome) => <span key={nome} className="text-xs">{nome}</span>)}
                    {Array.from({ length: 42 }, (_, i) => {
                        const data = adicionarDiasISO(primeira, i);
                        return <div key={data} className={`grid ${data.startsWith(mes) ? '' : 'opacity-55'}`}>{celula(data)}</div>;
                    })}
                </div>
            </div>
        </div>
        <button type="button" aria-controls={gradeId} aria-expanded={expandido} aria-label={expandido ? 'Recolher para semana' : 'Expandir calendário mensal'}
            className="mx-auto grid min-h-10 w-20 touch-none cursor-pointer place-items-center rounded-xl transition-colors duration-200 hover:bg-sky-500/10"
            onPointerDown={(e) => { inicioGesto.current = e.clientY; arrastou.current = false; e.currentTarget.setPointerCapture(e.pointerId); }}
            onPointerCancel={() => { inicioGesto.current = null; }}
            onPointerUp={(e) => {
                if (inicioGesto.current === null) return;
                const delta = e.clientY - inicioGesto.current;
                inicioGesto.current = null;
                if (Math.abs(delta) > 18) { arrastou.current = true; setExpandido(delta > 0); }
            }}
            onClick={(e) => { if (!arrastou.current || e.detail === 0) setExpandido((valor) => !valor); arrastou.current = false; }}>
            <ChevronDown size={19} className={`transition-transform duration-300 motion-reduce:transition-none ${expandido ? 'rotate-180' : ''}`} />
        </button>
    </section>;
}

export function FolhaPortal({ titulo, fechar, children }: { titulo: string; fechar: () => void; children: ReactNode }) {
    return <dialog aria-label={titulo} ref={(el) => { if (el && !el.open) el.showModal(); }} onCancel={(e) => { e.preventDefault(); fechar(); }}
        className="r4-painel fixed inset-x-0 bottom-0 top-auto mx-auto mb-0 max-h-[90dvh] w-full max-w-lg overflow-auto rounded-t-3xl border p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] backdrop:bg-black/60 motion-safe:transition-[opacity,translate] motion-safe:duration-200 motion-safe:starting:open:translate-y-6 motion-safe:starting:open:opacity-0">
        <header className="mb-4 flex items-center justify-between gap-2"><h2 className="font-bold">{titulo}</h2>
            <button type="button" className={acaoPortal} onClick={fechar}>Fechar</button>
        </header>
        {children}
    </dialog>;
}