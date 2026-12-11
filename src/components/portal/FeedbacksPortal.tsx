'use client';
import ModuleLoadingState from '@/components/ui/ModuleLoadingState';
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { obterAgoraBahia } from '@/lib/horarios-reforco';
import { setaFeedback, RegistroFeedback } from './RegistroFeedback';
import { ArrowLeft, BookOpen, CalendarDays, ChevronRight } from 'lucide-react';
import { acaoPortal, CalendarioPortal } from './NavegacaoPortal';

type Feedback = { id: string; data: string; horario: string | null; aluno: string; materia: string; professor: string | null; texto: string };

export default function FeedbacksPortal({ alvo, escuro, voltar, selecionar }: {
    alvo: string | null; escuro: boolean; voltar: () => void; selecionar: (id: string) => void;
}) {
    const [lista, listar] = useState<Feedback[] | null>(null);
    const [erro, avisar] = useState('');
    const [tentativa, tentar] = useState(0);
    const titulo = useRef<HTMLHeadingElement>(null);
    const aula = lista?.find((item) => item.id === alvo);
    const [dia, escolherDia] = useState(() => obterAgoraBahia().dataISO);
    const [somenteDia, filtrarDia] = useState(false);
    const reduzir = useReducedMotion();
    const filtrados = lista?.filter((item) => !somenteDia || item.data === dia) ?? [];
    const animacao = { duration: reduzir ? 0 : 0.18 };

    useEffect(() => {
        const controle = new AbortController();
        void (async () => {
            try {
                const res = await fetch('/api/cliente/feedbacks', { signal: controle.signal, cache: 'no-store' });
                const dados = await res.json();
                if (!res.ok) throw new Error(dados.error);
                if (!controle.signal.aborted) listar(dados.feedbacks);
            } catch {
                if (!controle.signal.aborted) avisar('Não foi possível carregar os feedbacks.');
            }
        })();
        return () => controle.abort();
    }, [tentativa]);

    useEffect(() => { if (aula) titulo.current?.focus(); }, [aula]);

    return <section className="grid gap-3" aria-label="Feedbacks das aulas">
        <h2 className="text-lg font-bold">Feedbacks</h2>
        {erro && <div role="alert" className="grid gap-2"><p>{erro}</p><button type="button" className={acaoPortal}
            onClick={() => { avisar(''); tentar((n) => n + 1); }}>Tentar novamente</button></div>}
        {!lista && !erro && <ModuleLoadingState title="Carregando feedbacks…..." />}
        <AnimatePresence initial={false} mode="wait" onExitComplete={() => titulo.current?.focus()}>
        {alvo && lista ? <motion.div key="registro" className="grid gap-3"
            initial={reduzir ? false : { opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={animacao}>
            <motion.button type="button" whileTap={reduzir ? undefined : { scale: 0.98 }}
                className={acaoPortal + ' inline-flex items-center gap-2 justify-self-start'} onClick={voltar}>
                <ArrowLeft size={16} aria-hidden="true" /> Voltar aos feedbacks
            </motion.button>
            {aula ? <article className="r4-painel grid gap-4 rounded-2xl border p-4 sm:p-6">
                <header>
                    <h3 ref={titulo} tabIndex={-1} className="text-lg font-bold">{aula.materia} · {aula.aluno}</h3>
                    <p className="text-sm tabular-nums opacity-80">{aula.data.split('-').reverse().join('/')} {aula.horario}{aula.professor ? ' · ' + aula.professor : ''}</p>
                </header>
                <h4 className="text-sm font-semibold">Registro do professor</h4>
                <RegistroFeedback texto={aula.texto} />
            </article> : <p>Este feedback está indisponível.</p>}
        </motion.div> : lista && <motion.div key="lista" className="grid gap-3"
            initial={reduzir ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={animacao}>
            <CalendarioPortal feedback escuro={escuro} dia={dia} aulas={lista}
                selecionar={(data) => { escolherDia(data); filtrarDia(true); }} />
            <div role="group" aria-label="Filtrar feedbacks" className="r4-painel grid grid-cols-2 gap-1 rounded-xl border p-1">
                {[false, true].map((filtro) => <motion.button key={String(filtro)} type="button"
                    aria-pressed={somenteDia === filtro} onClick={() => filtrarDia(filtro)}
                    whileTap={reduzir ? undefined : { scale: 0.98 }}
                    className="relative isolate min-h-11 rounded-lg px-2 text-sm font-semibold aria-pressed:text-[var(--editorial-on-accent)]">
                    {somenteDia === filtro && <motion.span layoutId={reduzir ? undefined : 'filtroFeedbackTab'}
                        transition={setaFeedback} className="portal-dock-ativa absolute inset-0 -z-10 rounded-lg" />}
                    {filtro ? 'Do dia selecionado' : 'Todos os feedbacks'}
                </motion.button>)}
            </div>
            {filtrados.length ? <motion.ul key={somenteDia ? dia : 'todos'} className="grid gap-2"
                initial={reduzir ? false : 'oculto'} animate="visivel"
                variants={{ visivel: { transition: { staggerChildren: reduzir ? 0 : 0.04 } } }}>
                {filtrados.map((item) => <motion.li key={item.id} variants={{
                    oculto: { opacity: 0, y: 8 }, visivel: { opacity: 1, y: 0, transition: animacao },
                }}>
                    <motion.button type="button" onClick={() => selecionar(item.id)} whileTap={reduzir ? undefined : 'toque'}
                        variants={{ toque: { scale: 0.98 } }}
                        className="r4-painel flex w-full items-center gap-3 rounded-2xl border p-3 text-left">
                        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sky-500/10 text-[var(--editorial-accent)]"><BookOpen size={18} aria-hidden="true" /></span>
                        <span className="min-w-0 flex-1">
                            <strong className="block break-words">{item.materia}</strong>
                            <span className="block text-xs tabular-nums opacity-80">{item.data.split('-').reverse().join('/')} {item.horario}</span>
                            <span className="mt-1 inline-block max-w-full truncate rounded-full bg-sky-500/10 px-2 py-0.5 text-xs">{item.aluno}</span>
                        </span>
                        <motion.span variants={{ toque: { x: 3 } }}><ChevronRight size={16} aria-hidden="true" /></motion.span>
                    </motion.button>
                </motion.li>)}
            </motion.ul> : <div role="status" className="r4-painel grid justify-items-center gap-2 rounded-2xl border p-6 text-center">
                <CalendarDays size={26} className="text-[var(--editorial-accent)]" aria-hidden="true" />
                <p className="text-sm font-semibold">{somenteDia ? 'Nenhum feedback neste dia.' : 'Nenhum feedback disponível.'}</p>
            </div>}
        </motion.div>}
        </AnimatePresence>
    </section>;
}
