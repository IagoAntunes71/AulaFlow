'use client';

import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Bell, Check, ChevronDown, CircleHelp, Info, LogOut, Palette, Settings, UserRound, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';

const cores = [
    ['Azul R4 (Padrão)', '#0284c7'], ['Esmeralda', '#047857'], ['Índigo', '#4f46e5'],
    ['Âmbar', '#a16207'], ['Coral', '#be4752'],
] as const;
const dicas = [
    ['Gerenciar horários no Mapa do Dia', 'Selecione a data e a unidade. Abra o cartão de uma aula para conferir os horários e as ações disponíveis.'],
    ['Confirmar, remarcar e lançar pagamentos na Recepção', 'Localize a aula na Recepção e confira aluno, valor e horário antes de registrar a ação.'],
    ['Criar bloqueios e exceções de datas', 'Em Bloquear / Liberar, selecione o período, revise as unidades e confirme o bloqueio ou a exceção.'],
    ['Acompanhar feedbacks pendentes dos professores', 'Em Metas de feedback, consulte as pendências por professor e abra o registro da aula.'],
];

export default function TopbarAdminR4({ nome, email, foto, escuro, admin, perfil, alternarTema, sair, sidebar = false, recolhida = false }: {
    sidebar?: boolean; recolhida?: boolean; nome: string; email?: string | null; foto?: string | null; escuro: boolean; admin: boolean;
    perfil: () => void; alternarTema: () => void; sair: () => Promise<void>;
}) {
    const [popover, abrir] = useState<'perfil' | 'notificacoes' | null>(null);
    const [painel, mostrar] = useState<'aparencia' | 'ajuda' | 'saida' | null>(null);
    const [aba, selecionar] = useState('Todas');
    const [cor, colorir] = useState(0);
    const [salva, salvar] = useState(0);
    const [temaOriginal, memorizarTema] = useState(escuro);
    const [saindo, ocupar] = useState(false);
    const [erro, avisar] = useState('');
    const menu = useRef<HTMLElement>(null);
    const raiz = useRef<HTMLDivElement>(null);
    const dialogo = useRef<HTMLDialogElement>(null);
    const botaoPerfil = useRef<HTMLButtonElement>(null);
    const sino = useRef<HTMLButtonElement>(null);
    const id = useId();
    const reduzir = useReducedMotion();
    const mola = reduzir ? { duration: 0 } : { type: 'spring', stiffness: 400, damping: 28 } as const;
    const toque = reduzir ? undefined : { scale: 0.94 };
    const controle = 'rounded-full border border-current/15 px-3 py-2 text-sm font-semibold hover:bg-sky-500/10 focus-visible:outline-2 focus-visible:outline-offset-2';
    const linha = 'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm motion-safe:transition-transform [@media(hover:hover)]:hover:translate-x-0.5 hover:bg-sky-500/10 focus-visible:outline-2';
    const superficie = escuro ? 'bg-[#131c2b] text-slate-100' : 'bg-white text-slate-900';

    useEffect(() => {
        try {
            const valor = Number(localStorage.getItem('r4-admin-accent'));
            if (Number.isInteger(valor) && cores[valor]) { colorir(valor); salvar(valor); }
        } catch {}
    }, []);

    useEffect(() => {
        const atualizar = (evento: Event) => { const valor = (evento as CustomEvent<number>).detail; colorir(valor); salvar(valor); };
        window.addEventListener('r4-acento-salvo', atualizar);
        return () => window.removeEventListener('r4-acento-salvo', atualizar);
    }, []);

    useEffect(() => {
        const adminRoot = raiz.current?.closest<HTMLElement>('.r4-admin');
        if (!adminRoot) return;
        if (cor === 0) {
            adminRoot.style.removeProperty('--color-accent');
            delete adminRoot.dataset.acentoTopbar;
        } else {
            adminRoot.style.setProperty('--color-accent', cores[cor][1]);
            adminRoot.dataset.acentoTopbar = 'personalizado';
        }
    }, [cor]);

    useEffect(() => {
        if (!popover) return;
        function fora(evento: PointerEvent) {
            if (evento.target instanceof Node && !raiz.current?.contains(evento.target) && !menu.current?.contains(evento.target)) abrir(null);
        }
        function escape(evento: KeyboardEvent) {
            if (evento.key !== 'Escape') return;
            abrir(null);
            (popover === 'perfil' ? botaoPerfil : sino).current?.focus();
        }
        document.addEventListener('pointerdown', fora);
        document.addEventListener('keydown', escape);
        return () => {
            document.removeEventListener('pointerdown', fora);
            document.removeEventListener('keydown', escape);
        };
    }, [popover]);

    function abrirPainel(proximo: NonNullable<typeof painel>) {
        abrir(null);
        memorizarTema(escuro);
        avisar('');
        mostrar(proximo);
        dialogo.current?.showModal();
    }

    function fechar(confirmar = false) {
        if (saindo) return;
        if (painel === 'aparencia' && !confirmar) {
            colorir(salva);
            if (escuro !== temaOriginal) alternarTema();
        }
        mostrar(null);
    }

    const avatar = <span className="grid size-8 shrink-0 place-items-center rounded-full bg-linear-to-br from-sky-400 to-indigo-500 p-[2px]">
        <span className="grid size-full place-items-center overflow-hidden rounded-full bg-slate-800 text-xs text-white">
            {foto ? <img src={foto} alt="" className="size-full object-cover" /> : nome.trim().slice(0, 1).toUpperCase()}
        </span>
    </span>;

    return <div ref={raiz} className="relative flex items-center gap-2">
        {!sidebar && <motion.button ref={sino} type="button" aria-label="Notificações" aria-expanded={popover === 'notificacoes'}
            whileTap={toque} className={controle + ' relative'} onClick={() => abrir(popover === 'notificacoes' ? null : 'notificacoes')}>
            <motion.span className="block" whileHover={reduzir ? undefined : { rotate: [0, -12, 10, 0] }}><Bell strokeWidth={1.5} size={17} /></motion.span>
            <span aria-hidden="true" className="absolute right-2 top-1.5 size-1.5 rounded-full bg-sky-400" />
        </motion.button>}
        <motion.button ref={botaoPerfil} type="button" aria-label="Menu de perfil" aria-expanded={popover === 'perfil'}
            whileTap={toque} className={sidebar ? 'r4-sidebar-widget' : controle + ' flex items-center gap-2 py-1!'} onClick={() => abrir(popover === 'perfil' ? null : 'perfil')}>
            {avatar}{sidebar ? !recolhida && <span className="min-w-0 flex-1 text-left"><strong className="block truncate">{nome}</strong><small>{admin ? "Administrador" : "Atendente"}</small></span> : <span className="hidden sm:inline">{nome.trim().split(/\s+/)[0]}</span>}
            {(!sidebar || !recolhida) && <motion.span animate={{ rotate: popover === 'perfil' ? 180 : 0 }} transition={mola}><ChevronDown size={15} className={sidebar ? "-rotate-90" : ""} /></motion.span>}
        </motion.button>
        {sidebar && typeof document !== "undefined" ? createPortal(<AnimatePresence>
            {popover && <motion.section ref={menu} key={popover} aria-label={popover === 'perfil' ? 'Perfil' : 'Notificações'}
                initial={reduzir ? false : { opacity: 0, y: -8, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0 }} transition={mola}
                style={sidebar ? { position: "fixed", left: Math.max(12, Math.min((botaoPerfil.current?.getBoundingClientRect().right ?? 0) + 8, window.innerWidth - 350)), bottom: 12, zIndex: 999 } : undefined}
                className={`absolute z-50 grid w-[min(21rem,calc(100vw-2rem))] gap-2 rounded-2xl border border-current/10 p-3 shadow-xl ${superficie} ${sidebar ? "max-h-[calc(100dvh-24px)] overflow-auto" : "right-0 top-full mt-2"}`}>
                {popover === 'perfil' ? <>
                    <div className="flex items-center justify-between gap-3 rounded-xl bg-current/5 p-3">
                        <div className="min-w-0"><strong className="block truncate">{nome}</strong><small className="block truncate opacity-75">{email}</small></div>{avatar}
                    </div>
                    <button type="button" className={linha} onClick={() => { abrir(null); perfil(); }}><UserRound size={17} strokeWidth={1.5} /> {sidebar ? "Editar Perfil" : "Perfil"}</button>
                    <button type="button" className={linha} onClick={() => abrirPainel('aparencia')}><Palette size={17} strokeWidth={1.5} /> Aparência</button>
                    {admin && <Link className={linha} href="/admin/configuracoes" onClick={() => abrir(null)}><Settings size={17} strokeWidth={1.5} /> Configurações</Link>}
                    <button type="button" className={linha} onClick={() => abrirPainel('ajuda')}><CircleHelp size={17} strokeWidth={1.5} /> Central de Ajuda</button>
                    <div className="border-t border-current/10 pt-1"><button type="button" className={linha + (escuro ? ' text-rose-300' : ' text-rose-700')} onClick={() => abrirPainel('saida')}><LogOut size={17} strokeWidth={1.5} /> {sidebar ? "Sair do Painel" : "Sair / Deslogar"}</button></div>
                </> : <>
                    <h2 className="font-semibold">Notificações</h2>
                    <div className="grid grid-cols-2 rounded-xl bg-current/5 p-1">
                        {['Todas', 'Atendimento'].map(item => <button type="button" key={item} aria-pressed={aba === item}
                            className="relative isolate rounded-lg px-2 py-2 text-sm" onClick={() => selecionar(item)}>
                            {aba === item && <motion.span layoutId={reduzir ? undefined : 'notifTab'} transition={mola} className="absolute inset-0 -z-10 rounded-lg bg-sky-500/20" />}{item}
                        </button>)}
                    </div>
                    <article className="flex gap-3 rounded-xl border border-current/10 p-3">
                        <span className="h-fit rounded-lg bg-sky-500/10 p-2"><Info size={16} /></span>
                        <div><strong>A Definir</strong><p className="text-sm opacity-80">Os alertas e avisos para a equipe de atendimento serão configurados em breve.</p><span className="mt-2 inline-block rounded-full bg-sky-500/10 px-2 py-0.5 text-xs">Em breve</span></div>
                    </article>
                </>}
            </motion.section>}
        </AnimatePresence>, document.body) : !sidebar && (<AnimatePresence>
            {popover && <motion.section ref={menu} key={popover} aria-label={popover === 'perfil' ? 'Perfil' : 'Notificações'}
                initial={reduzir ? false : { opacity: 0, y: -8, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0 }} transition={mola}
                style={sidebar ? { position: "fixed", left: Math.max(12, Math.min((botaoPerfil.current?.getBoundingClientRect().right ?? 0) + 8, window.innerWidth - 350)), bottom: 12, zIndex: 999 } : undefined}
                className={`absolute z-50 grid w-[min(21rem,calc(100vw-2rem))] gap-2 rounded-2xl border border-current/10 p-3 shadow-xl ${superficie} ${sidebar ? "max-h-[calc(100dvh-24px)] overflow-auto" : "right-0 top-full mt-2"}`}>
                {popover === 'perfil' ? <>
                    <div className="flex items-center justify-between gap-3 rounded-xl bg-current/5 p-3">
                        <div className="min-w-0"><strong className="block truncate">{nome}</strong><small className="block truncate opacity-75">{email}</small></div>{avatar}
                    </div>
                    <button type="button" className={linha} onClick={() => { abrir(null); perfil(); }}><UserRound size={17} strokeWidth={1.5} /> {sidebar ? "Editar Perfil" : "Perfil"}</button>
                    <button type="button" className={linha} onClick={() => abrirPainel('aparencia')}><Palette size={17} strokeWidth={1.5} /> Aparência</button>
                    {admin && <Link className={linha} href="/admin/configuracoes" onClick={() => abrir(null)}><Settings size={17} strokeWidth={1.5} /> Configurações</Link>}
                    <button type="button" className={linha} onClick={() => abrirPainel('ajuda')}><CircleHelp size={17} strokeWidth={1.5} /> Central de Ajuda</button>
                    <div className="border-t border-current/10 pt-1"><button type="button" className={linha + (escuro ? ' text-rose-300' : ' text-rose-700')} onClick={() => abrirPainel('saida')}><LogOut size={17} strokeWidth={1.5} /> {sidebar ? "Sair do Painel" : "Sair / Deslogar"}</button></div>
                </> : <>
                    <h2 className="font-semibold">Notificações</h2>
                    <div className="grid grid-cols-2 rounded-xl bg-current/5 p-1">
                        {['Todas', 'Atendimento'].map(item => <button type="button" key={item} aria-pressed={aba === item}
                            className="relative isolate rounded-lg px-2 py-2 text-sm" onClick={() => selecionar(item)}>
                            {aba === item && <motion.span layoutId={reduzir ? undefined : 'notifTab'} transition={mola} className="absolute inset-0 -z-10 rounded-lg bg-sky-500/20" />}{item}
                        </button>)}
                    </div>
                    <article className="flex gap-3 rounded-xl border border-current/10 p-3">
                        <span className="h-fit rounded-lg bg-sky-500/10 p-2"><Info size={16} /></span>
                        <div><strong>A Definir</strong><p className="text-sm opacity-80">Os alertas e avisos para a equipe de atendimento serão configurados em breve.</p><span className="mt-2 inline-block rounded-full bg-sky-500/10 px-2 py-0.5 text-xs">Em breve</span></div>
                    </article>
                </>}
            </motion.section>}
        </AnimatePresence>)}
        <dialog ref={dialogo} aria-labelledby={id} onCancel={e => { e.preventDefault(); fechar(); }}
            className={`fixed inset-x-0 bottom-0 top-auto mx-auto mb-0 max-h-[90dvh] w-full max-w-xl overflow-auto rounded-t-[28px] md:inset-0 md:m-auto md:h-fit md:w-[calc(100%-2rem)] md:rounded-3xl border border-current/10 p-0 shadow-2xl backdrop:bg-black/55 backdrop:backdrop-blur-[8px] ${superficie}`}>
            <AnimatePresence onExitComplete={() => { dialogo.current?.close(); botaoPerfil.current?.focus(); }}>
                {painel && <motion.div key={painel} initial={reduzir ? false : { opacity: 0, y: 8, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: reduzir ? 0 : 10 }} transition={mola}
                    className="grid gap-5 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
                    <header className="flex items-center justify-between gap-3"><h2 id={id} className="text-xl font-bold">{painel === 'aparencia' ? 'Aparência' : painel === 'ajuda' ? 'Central de Ajuda' : 'Deseja realmente sair do painel?'}</h2>
                        <button type="button" aria-label="Fechar" disabled={saindo} onClick={() => fechar()} className={controle}><X size={17} /></button>
                    </header>
                    {painel === 'aparencia' && <>
                        <label className="grid gap-1"><strong>Idioma</strong><small className="opacity-75">Selecione o idioma da plataforma</small>
                            <select className="rounded-xl border border-current/20 bg-transparent p-2"><option className={superficie}>Português (Brasil)</option></select>
                        </label>
                        <section className="grid gap-2 border-t border-current/10 pt-4"><h3 className="font-semibold">Tema da interface</h3><p className="text-sm opacity-75">Personalize a aparência do sistema</p>
                            <div className="grid grid-cols-2 gap-3">
                                {[false, true].map(escuroPreview => <motion.button key={String(escuroPreview)} type="button" aria-pressed={escuro === escuroPreview}
                                    whileTap={toque} onClick={() => { if (escuro !== escuroPreview) alternarTema(); }}
                                    className="relative grid gap-2 rounded-xl border border-current/15 p-2 text-sm font-semibold">
                                    <span className={`grid h-16 grid-cols-[1fr_3fr] gap-1 rounded-lg p-2 ${escuroPreview ? 'bg-slate-950' : 'bg-slate-100'}`}>
                                        <span className="rounded bg-sky-500/30" /><span className={`rounded ${escuroPreview ? 'bg-slate-700' : 'bg-white'}`} />
                                    </span>{escuroPreview ? 'Escuro' : 'Claro'}
                                    {escuro === escuroPreview && <motion.span layoutId={reduzir ? undefined : 'temaSelecionado'} transition={mola} className="pointer-events-none absolute inset-0 rounded-xl border-2 border-sky-500"><Check size={16} className="absolute bottom-2 right-2 text-sky-500" /></motion.span>}
                                </motion.button>)}
                            </div>
                        </section>
                        <section className="grid gap-2 border-t border-current/10 pt-4"><h3 className="font-semibold">Cor de destaque</h3><p className="text-sm opacity-75">Escolha a cor principal da plataforma</p>
                            <div className="flex flex-wrap gap-3">{cores.map(([rotulo, valor], i) => <motion.button key={rotulo} type="button"
                                aria-label={rotulo} title={rotulo} aria-pressed={cor === i} whileTap={reduzir ? undefined : { scale: 0.9 }}
                                onClick={() => colorir(i)} className="relative size-10 rounded-full border border-current/10" style={{ backgroundColor: valor }}>
                                {cor === i && <motion.span layoutId={reduzir ? undefined : 'corTopbarAtiva'} transition={mola} className="absolute -inset-1 grid place-items-center rounded-full border-2 border-current text-white"><Check size={16} /></motion.span>}
                            </motion.button>)}</div>
                        </section>
                        <footer className="flex flex-wrap justify-end gap-2">
                            <button type="button" className={controle + ' mr-auto'} onClick={() => { colorir(0); if (!escuro) alternarTema(); }}>Restaurar padrão</button>
                            <button type="button" className={controle} onClick={() => fechar()}>Cancelar</button>
                            <button type="button" className={controle + ' r4-acao'} onClick={() => {
                                try { localStorage.setItem('r4-admin-accent', String(cor)); } catch {}
                                salvar(cor); window.dispatchEvent(new CustomEvent("r4-acento-salvo", { detail: cor })); fechar(true);
                            }}>Salvar preferências</button>
                        </footer>
                    </>}
                    {painel === 'ajuda' && <ol className="grid gap-2">{dicas.map(([titulo, texto], i) => <li key={titulo} className="rounded-xl border border-current/10 bg-current/5 p-3">
                        <strong>{i + 1}. {titulo}</strong><p className="mt-1 text-sm opacity-80">{texto}</p>
                    </li>)}</ol>}
                    {painel === 'saida' && <>
                        <p>Você precisará fazer login novamente para acessar o sistema.</p>
                        {erro && <p role="alert">{erro}</p>}
                        <div className="flex flex-wrap justify-end gap-2">
                            <motion.button type="button" whileTap={toque} disabled={saindo} className={controle} onClick={() => fechar()}>Cancelar</motion.button>
                            <motion.button type="button" whileTap={toque} disabled={saindo} className={controle + ' bg-rose-700 text-white'} onClick={async () => {
                                ocupar(true); avisar('');
                                try { await sair(); mostrar(null); }
                                catch { avisar('Não foi possível sair. Tente novamente.'); }
                                finally { ocupar(false); }
                            }}>{saindo ? 'Saindo…' : 'Confirmar saída'}</motion.button>
                        </div>
                    </>}
                </motion.div>}
            </AnimatePresence>
        </dialog>
    </div>;
}

