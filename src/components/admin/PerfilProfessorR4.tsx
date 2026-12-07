'use client';

import { motion, useReducedMotion } from 'motion/react';
import { AlcaGavetaProfessor, classeGavetaProfessor, useEntradaProfessor } from './MovimentoInicioProfessor';
import { useEffect, useId, useRef, useState, type RefObject } from 'react';
import {
    Bell, ChevronLeft, ChevronRight, CircleHelp, KeyRound, Lightbulb, LogOut,
    MessageCircle, Pencil, Settings, UserRound, type LucideIcon,
} from 'lucide-react';
import { PreferenciasProfessorR4, SenhaProfessorR4 } from './ConfiguracoesProfessorR4';
import EditarPerfilProfessorR4 from './EditarPerfilProfessorR4';
import { obterIniciais, type PerfilAdmin } from './types';

const movimento = 'transition-all duration-150 ease-out active:scale-[0.98] motion-reduce:transition-none';
const entrada = 'motion-safe:transition-[opacity,scale] motion-safe:duration-150 motion-safe:ease-out motion-safe:starting:opacity-0 motion-safe:starting:scale-[0.98]';
const primario = `inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[var(--perfil-acao)] px-4 text-sm font-bold text-[var(--perfil-acao-texto)] hover:brightness-110 hover:shadow-md disabled:opacity-60 ${movimento}`;

const titulos = {
    menu: 'Meu perfil',
    editar: 'Editar Perfil',
    configuracoes: 'Configurações',
    notificacoes: 'Notificações',
    senha: 'Alterar Senha',
    ajuda: 'Central de Ajuda do Professor',
};

type Tela = keyof typeof titulos;

const menu = [
    { tela: 'editar', Icone: UserRound, texto: 'Atualize seus dados de cadastro' },
    { tela: 'configuracoes', Icone: Settings, texto: 'Notificações e senha' },
    { tela: 'ajuda', Icone: CircleHelp, texto: 'Dúvidas da rotina de aulas' },
] as const;

const perguntas = [
    ['Como registro o feedback pedagógico?', 'Em Início, selecione o dia e abra a aula realizada. Acesse o feedback, registre o conteúdo, os avanços do aluno e o próximo passo. Na aba Feedbacks, acompanhe o que falta preencher.'],
    ['Como cancelar ou reagendar uma aula?', 'Avise a coordenação com a data, o horário e a unidade. Aguarde a confirmação e confira a atualização na agenda antes de combinar um novo horário com a família.'],
    ['Como confiro os horários livres e ocupados?', 'Em Início, selecione uma data para ver suas aulas e horários no dia. Uma faixa sem aula na sua lista pode ter restrições de disponibilidade. Confirme com a coordenação antes de oferecer o horário.'],
    ['O que faço quando o aluno falta?', 'Avise a coordenação, informe a aula e aguarde orientação sobre falta ou reposição. Registre apenas o que aconteceu e deixe o feedback pedagógico para a aula efetivamente realizada.'],
] as const;

function ItemMenu({ Icone, titulo, texto, onClick, perigo = false }: {
    Icone: LucideIcon; titulo: string; texto?: string; onClick: () => void; perigo?: boolean;
}) {
    const reduzido = useReducedMotion();
    return <motion.button whileTap={reduzido ? undefined : { scale: 0.98 }} type="button" onClick={onClick}
        className={`flex min-h-17 w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left hover:bg-sky-500/5 ${movimento}
            ${perigo ? 'text-[var(--perfil-perigo)] hover:bg-rose-500/5' : 'text-[var(--perfil-texto)]'}`}>
        <span className={`grid size-10 shrink-0 place-items-center rounded-full ${perigo ? 'bg-rose-500/10' : 'bg-sky-500/10 text-[var(--perfil-destaque)]'}`}>
            <Icone size={19} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
            <strong className="block text-sm font-semibold">{titulo}</strong>
            {texto && <small className="mt-0.5 block text-xs text-[var(--muted)]">{texto}</small>}
        </span>
        <ChevronRight size={17} className="shrink-0 opacity-70" aria-hidden="true" />
    </motion.button>;
}

function AjudaProfessorR4() {
    const [aberta, setAberta] = useState<number | null>(null);
    const [aviso, setAviso] = useState('');
    const contato = process.env.NEXT_PUBLIC_R4_WHATSAPP_COORDENACAO?.replace(/\D/g, '') ?? '';
    const whatsapp = /^55\d{10,11}$/.test(contato);
    const mensagem = 'Olá, coordenação R4! Preciso de ajuda com o Painel do Professor. Minha dúvida é:';
    const baseId = useId();

    async function copiarMensagem() {
        try {
            await navigator.clipboard.writeText(mensagem);
            setAviso('Mensagem copiada. Envie pelo seu canal de contato com a coordenação.');
        } catch {
            setAviso(mensagem);
        }
    }

    return <div className="grid gap-5">
        <section aria-labelledby={`${baseId}-perguntas`}>
            <h3 id={`${baseId}-perguntas`} className="mb-2 text-sm font-bold">Perguntas frequentes</h3>
            <ul className="divide-y divide-[var(--linha)] rounded-2xl border border-[var(--linha)] bg-[var(--perfil-card)]">
                {perguntas.map(([pergunta, resposta], i) => <li key={pergunta}>
                    <h4><button type="button" aria-expanded={aberta === i} aria-controls={`${baseId}-faq-${i}`}
                        onClick={() => setAberta(aberta === i ? null : i)}
                        className={`group flex min-h-13 w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left text-sm font-semibold hover:bg-sky-500/5 ${movimento}`}>
                        {pergunta}<ChevronRight size={17} className="shrink-0 text-[var(--perfil-destaque)] transition-transform duration-200 group-aria-expanded:rotate-90 motion-reduce:transition-none" aria-hidden="true" />
                    </button></h4>
                    <div id={`${baseId}-faq-${i}`} inert={aberta !== i}
                        className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none ${aberta === i ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                        <div className="overflow-hidden"><p className="px-4 pb-4 text-sm leading-relaxed text-[var(--muted)]">{resposta}</p></div>
                    </div>
                </li>)}
            </ul>
        </section>
        <section className="rounded-2xl border border-[var(--linha)] bg-sky-500/5 p-4">
            <h3 className="flex items-center gap-2 text-sm font-bold"><Lightbulb size={17} className="text-[var(--perfil-destaque)]" aria-hidden="true" /> Dicas rápidas</h3>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-[var(--muted)]">
                <li>Confira a unidade e a modalidade antes de iniciar a aula.</li>
                <li>Registre o feedback ainda no mesmo dia.</li>
                <li>Use os filtros Feitos e Faltam para revisar o mês.</li>
            </ul>
        </section>
        {whatsapp ? <a className={primario} href={`https://wa.me/${contato}?text=${encodeURIComponent(mensagem)}`} target="_blank" rel="noopener noreferrer">
            <MessageCircle size={17} aria-hidden="true" /> Falar com a coordenação
        </a> : <button type="button" className={primario} onClick={() => void copiarMensagem()}>
            <MessageCircle size={17} aria-hidden="true" /> Copiar mensagem para a coordenação
        </button>}
        {aviso && <p role="status" className="text-sm text-[var(--muted)]">{aviso}</p>}
    </div>;
}

export default function PerfilProfessorR4({ perfil, onSalvo, trocarFoto, abrirPush, pedirSaida }: {
    perfil: PerfilAdmin; onSalvo: (perfil: PerfilAdmin) => void; trocarFoto: () => void;
    abrirPush?: () => void; pedirSaida: () => void;
}) {
    const [tela, setTela] = useState<Tela>('menu');
    const titulo = useRef<HTMLHeadingElement>(null);

    const gaveta = useRef<HTMLDialogElement>(null);
    const aberta = tela !== 'menu';
    const entradaPerfil = useEntradaProfessor();
    const reduzido = useReducedMotion();
    useEffect(() => {
        if (!aberta) return;
        const elemento = gaveta.current;
        elemento?.showModal();
        return () => elemento?.close();
    }, [aberta]);

    function navegar(proxima: Tela) {
        setTela(proxima);
        requestAnimationFrame(() => {
            titulo.current?.focus({ preventScroll: true });
            titulo.current?.scrollIntoView({ block: 'nearest' });
        });
    }

    return <section data-perfil-professor aria-labelledby="perfil-professor-titulo" className="mx-auto w-full max-w-xl">
        {tela === 'menu' ? <div key={tela} className={entrada}>
            <motion.header {...entradaPerfil} className="relative isolate pb-6 text-center">
                <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-39 rounded-t-3xl rounded-b-[50%_2rem] bg-gradient-to-b from-[var(--perfil-card)] to-[var(--perfil-capa)]" aria-hidden="true" />
                <h2 id="perfil-professor-titulo" ref={titulo} tabIndex={-1} className="pt-6 text-base font-semibold text-[var(--perfil-destaque)]">{titulos[tela]}</h2>
                <div className="relative mx-auto mt-15 w-fit">
                    <span className="grid size-25 place-items-center overflow-hidden rounded-full border-4 border-[var(--perfil-fundo)] bg-[var(--perfil-card)] text-2xl font-bold text-[var(--perfil-destaque)] shadow-sm">
                        {perfil.foto_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={perfil.foto_url} alt="" className="size-full object-cover" />
                        ) : obterIniciais(perfil.nome)}
                    </span>
                    <motion.button whileTap={reduzido ? undefined : { scale: 0.98 }} type="button" onClick={trocarFoto} aria-label="Alterar foto do perfil"
                        className={`absolute right-0 bottom-0 grid size-11 place-items-center rounded-full border-4 border-[var(--perfil-fundo)] bg-[var(--perfil-acao)] text-[var(--perfil-acao-texto)] hover:brightness-110 hover:shadow-md ${movimento}`}>
                        <Pencil size={16} aria-hidden="true" />
                    </motion.button>
                </div>
                <p className="mt-3 break-words px-3 text-xl font-bold tracking-tight">{perfil.nome}</p>
                {perfil.email && <p className="mt-1 break-words px-3 text-sm text-[var(--muted)]">{perfil.email}</p>}
            </motion.header>
            <ul className="divide-y divide-[var(--linha)] rounded-3xl border border-[var(--linha)] bg-[var(--perfil-card)] px-1">
                {menu.map(({ tela: proxima, Icone, texto }) => <li key={proxima}>
                    <ItemMenu Icone={Icone} titulo={proxima === 'ajuda' ? 'Ajuda' : titulos[proxima]} texto={texto} onClick={() => navegar(proxima)} />
                </li>)}
                <li><ItemMenu Icone={LogOut} titulo="Sair" onClick={pedirSaida} perigo /></li>
            </ul>
        </div> : <dialog ref={gaveta} aria-labelledby="perfil-professor-titulo"
            onCancel={(evento) => { evento.preventDefault(); navegar('menu'); }}
            className={`${classeGavetaProfessor} overflow-y-auto border border-[var(--linha)] bg-[var(--perfil-card)] p-5 text-[var(--perfil-texto)] backdrop:bg-black/55`}>
            <AlcaGavetaProfessor fechar={() => navegar('menu')} ocupado={false} />
            <div key={tela} className={entrada}>
            <header className="mb-6 flex min-h-13 items-center gap-3 border-b border-[var(--linha)] pb-2">
                <button type="button" onClick={() => navegar(tela === 'notificacoes' || tela === 'senha' ? 'configuracoes' : 'menu')}
                    aria-label="Voltar" className={`grid size-11 shrink-0 place-items-center rounded-full bg-[var(--perfil-card)] text-[var(--perfil-destaque)] hover:brightness-110 ${movimento}`}>
                    <ChevronLeft size={23} aria-hidden="true" />
                </button>
                <h2 id="perfil-professor-titulo" ref={titulo} tabIndex={-1} className="text-lg font-bold tracking-tight">{titulos[tela]}</h2>
            </header>
            {tela === 'editar' && <EditarPerfilProfessorR4 onSalvo={onSalvo} />}
            {tela === 'configuracoes' && <ul className="divide-y divide-[var(--linha)] rounded-3xl border border-[var(--linha)] bg-[var(--perfil-card)] px-1">
                <li><ItemMenu Icone={Bell} titulo="Notificações" texto="Escolha os avisos da agenda" onClick={() => navegar('notificacoes')} /></li>
                <li><ItemMenu Icone={KeyRound} titulo="Alterar Senha" onClick={() => navegar('senha')} /></li>
            </ul>}
            {tela === 'notificacoes' && <PreferenciasProfessorR4 abrirPush={abrirPush} />}
            {tela === 'senha' && <SenhaProfessorR4 />}
            {tela === 'ajuda' && <AjudaProfessorR4 />}
            </div>
        </dialog>}
    </section>;
}

export function ConfirmarSaidaProfessorR4({ dialogo, sair }: {
    dialogo: RefObject<HTMLDialogElement | null>; sair: () => Promise<void>;
}) {
    const [ocupado, setOcupado] = useState(false);
    const [erro, setErro] = useState('');
    const titulo = useId();

    async function confirmar() {
        if (ocupado) return;
        setOcupado(true);
        setErro('');
        try {
            await sair();
            dialogo.current?.close();
        } catch {
            setErro('Não foi possível sair. Tente novamente.');
        } finally {
            setOcupado(false);
        }
    }

    return <dialog ref={dialogo} aria-labelledby={titulo}
        className="fixed inset-x-0 top-auto bottom-0 mx-auto mt-auto mb-0 max-h-[85dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-[var(--linha)] bg-[var(--perfil-card)] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-[var(--perfil-texto)] shadow-2xl backdrop:bg-black/55 backdrop:backdrop-blur-sm motion-safe:transition-[opacity,translate] motion-safe:duration-200 motion-safe:ease-out motion-safe:starting:open:translate-y-6 motion-safe:starting:open:opacity-0"
        onCancel={(evento) => { if (ocupado) evento.preventDefault(); }}
        onClose={() => setErro('')}>
        <AlcaGavetaProfessor fechar={() => dialogo.current?.close()} ocupado={ocupado} />
        <span className="mx-auto mb-3 grid size-11 place-items-center rounded-full bg-rose-500/10 text-[var(--perfil-perigo)]">
            <LogOut size={20} aria-hidden="true" />
        </span>
        <h2 id={titulo} className="text-center text-base font-bold">Tem certeza que deseja sair da sua conta?</h2>
        {erro && <p role="alert" className="mt-2 text-center text-sm text-[var(--perfil-perigo)]">{erro}</p>}
        <div className="mt-5 grid grid-cols-2 gap-2.5">
            <button type="button" autoFocus disabled={ocupado} onClick={() => dialogo.current?.close()}
                className={`min-h-12 rounded-2xl border border-[var(--linha)] px-2 text-sm font-semibold hover:bg-sky-500/10 disabled:opacity-60 ${movimento}`}>Cancelar</button>
            <button type="button" disabled={ocupado} onClick={() => void confirmar()}
                className={`min-h-12 rounded-2xl bg-[var(--perfil-perigo-acao)] px-2 text-sm font-bold text-white hover:brightness-110 hover:shadow-md disabled:opacity-60 ${movimento}`}>
                {ocupado ? 'Saindo…' : 'Sim, sair'}
            </button>
        </div>
    </dialog>;
}
