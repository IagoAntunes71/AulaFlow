'use client';
import { useState, type ReactNode } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Home, UserRound, Wallet } from 'lucide-react';
import { adicionarDiasISO, obterAgoraBahia } from '@/lib/horarios-reforco';

export type AbaPortal = 'inicio' | 'agenda' | 'carteira' | 'perfil';
export const acaoPortal = 'min-h-11 rounded-xl border border-slate-500/30 px-3 py-2 text-sm font-semibold cursor-pointer transition-all duration-150 ease-out active:scale-[0.98] hover:border-sky-500/60 hover:shadow-md';

export function NavegacaoPortal({ aba, mudar, escuro }: { aba: AbaPortal; mudar: (aba: AbaPortal) => void; escuro: boolean }) {
    const abas = [['inicio', 'Início', Home], ['agenda', 'Agenda', CalendarDays], ['carteira', 'Carteira', Wallet], ['perfil', 'Perfil', UserRound]] as const;
    return <nav aria-label="Navegação do Portal do Aluno" className={`fixed inset-x-0 bottom-0 z-40 border-t border-slate-500/30 shadow-lg ${escuro ? 'bg-[#151E32]' : 'bg-white'}`}
        style={{ paddingBottom: 'var(--r4-portal-area-inferior, env(safe-area-inset-bottom, 0px))' }}>
        <ul className="mx-auto grid max-w-lg grid-cols-4 gap-1 px-2 py-1.5">
            {abas.map(([id, rotulo, Icone]) => <li key={id}><button type="button" aria-current={aba === id ? 'page' : undefined}
                onClick={() => mudar(id)} className={`flex min-h-12 w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-full text-xs font-semibold transition-colors duration-200 ease-in-out active:scale-[0.98] ${aba === id ? escuro ? 'bg-[#38BDF8] text-[#0B0F19]' : 'bg-sky-700 text-white' : 'hover:bg-sky-500/10'}`}>
                <Icone size={19} aria-hidden="true" />{rotulo}
            </button></li>)}
        </ul>
    </nav>;
}

export function CalendarioPortal({ dia, selecionar, aulas }: {
    dia: string; selecionar: (dia: string) => void; aulas: { data: string; status?: string }[];
}) {
    const [mes, setMes] = useState(dia.slice(0, 7));
    const hoje = obterAgoraBahia().dataISO;
    const inicio = new Date(mes + '-01T12:00:00Z');
    const primeira = adicionarDiasISO(mes + '-01', -((inicio.getUTCDay() + 6) % 7));
    function navegar(delta: number) {
        const alvo = new Date(inicio);
        alvo.setUTCMonth(alvo.getUTCMonth() + delta);
        setMes(alvo.toISOString().slice(0, 7));
    }
    const marcacoes = new Map<string, boolean>();
    for (const aula of aulas) marcacoes.set(aula.data, Boolean(marcacoes.get(aula.data) || ['realizado', 'concluido'].includes(aula.status ?? '')));
    return <section aria-label="Calendário de aulas" className="r4-painel rounded-2xl border p-3 sm:p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
                <button type="button" aria-label="Mês anterior" className={acaoPortal} onClick={() => navegar(-1)}><ChevronLeft size={16} /></button>
                <strong className="text-sm capitalize">{new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(inicio)}</strong>
                <button type="button" aria-label="Próximo mês" className={acaoPortal} onClick={() => navegar(1)}><ChevronRight size={16} /></button>
            </div>
            <button type="button" className={acaoPortal} onClick={() => { setMes(hoje.slice(0, 7)); selecionar(hoje); }}>Hoje</button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center">
            {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((d) => <span key={d} className="text-xs">{d}</span>)}
            {Array.from({ length: 42 }, (_, i) => {
                const data = adicionarDiasISO(primeira, i);
                return <button key={data} type="button" aria-pressed={dia === data} aria-current={data === hoje ? 'date' : undefined}
                    aria-label={data.split('-').reverse().join('/') + (marcacoes.has(data) ? ', com aula' : '')}
                    onClick={() => { setMes(data.slice(0, 7)); selecionar(data); }}
                    className={`relative min-h-10 cursor-pointer rounded-lg text-sm transition-colors duration-200 active:scale-[0.98] hover:bg-sky-500/15 ${dia === data ? 'bg-sky-500/25 font-bold' : ''} ${data.startsWith(mes) ? '' : 'opacity-55'}`}>
                    {Number(data.slice(-2))}
                    {marcacoes.has(data) && <span aria-hidden="true" className={`absolute inset-x-2 bottom-1 h-0.5 rounded-full ${marcacoes.get(data) ? 'bg-emerald-500' : 'bg-sky-500'}`} />}
                </button>;
            })}
        </div>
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