'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BellRing, Check, Volume2, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { iniciarPollingVisivel } from '@/lib/polling-visivel';
import { obterAgoraBahia } from '@/lib/horarios-reforco';
import { ativarPushEquipe, chamadaPush, inscricaoEquipe } from '@/components/pwa/NotificacoesEquipeR4';

export const eventoAvisosEquipe = 'r4:abrir-avisos-equipe';

type Aviso = {
    id: string; categoria: string; titulo: string; mensagem: string; criado_em: string;
    modal: boolean; lido: boolean; urgente: boolean; href: string;
};

const dataAviso = new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Bahia',
});
let somEquipe: AudioContext | undefined;

export default function AvisosEquipeR4({ escuro }: { escuro: boolean }) {
    const titulo = useId();
    const router = useRouter();
    const dialogo = useRef<HTMLDialogElement>(null);
    const somTocado = useRef('');
    const confirmando = useRef(false);
    const leiturasLocais = useRef(new Set<string>());
    const [itens, setItens] = useState<Aviso[]>([]);
    const [falha, setFalha] = useState(false);
    const [erroLeitura, setErroLeitura] = useState(false);
    const [listaAberta, setListaAberta] = useState(false);
    const [somAtivo, setSomAtivo] = useState(() => somEquipe?.state === 'running');
    const [salvando, setSalvando] = useState(false);
    const [configurandoPush, setConfigurandoPush] = useState(false);
    const [mensagemPush, setMensagemPush] = useState('');
    const [pushAtivo, setPushAtivo] = useState<boolean | null>(null);
    const reduzir = useReducedMotion();

    const avisoAtual = itens.find(aviso => aviso.modal && !aviso.lido);
    const aberto = listaAberta || Boolean(avisoAtual);
    useEffect(() => {
        if (!aberto) return;
        let vigente = true;
        async function consultarInscricao() {
            try {
                const inscricao = await inscricaoEquipe();
                const estado = inscricao && typeof Notification !== 'undefined' && Notification.permission === 'granted'
                    ? await chamadaPush({ acao: 'status', endpoint: inscricao.endpoint })
                    : null;
                if (vigente) setPushAtivo(estado?.ativo === true);
            } catch {
                if (vigente) setPushAtivo(null);
            }
        }
        void consultarInscricao();
        window.addEventListener('focus', consultarInscricao);
        return () => {
            vigente = false;
            window.removeEventListener('focus', consultarInscricao);
        };
    }, [aberto]);
    const atualId = avisoAtual?.id;
    const tocar = useCallback(() => {
        const contexto = somEquipe;
        if (!contexto || contexto.state !== 'running') return false;
        const agora = contexto.currentTime;
        for (const [indice, frequencia] of [660, 880].entries()) {
            const inicio = agora + indice * .14;
            const onda = contexto.createOscillator();
            const volume = contexto.createGain();
            onda.frequency.value = frequencia;
            volume.gain.setValueAtTime(.001, inicio);
            volume.gain.exponentialRampToValueAtTime(.14, inicio + .025);
            volume.gain.exponentialRampToValueAtTime(.001, inicio + .18);
            onda.connect(volume).connect(contexto.destination);
            onda.start(inicio);
            onda.stop(inicio + .19);
        }
        return true;
    }, []);

    const ativarSom = useCallback(async () => {
        try {
            somEquipe ??= new AudioContext();
            await somEquipe.resume();
            setSomAtivo(somEquipe.state === 'running');
            return somEquipe.state === 'running';
        } catch {
            setSomAtivo(false);
            return false;
        }
    }, []);

    useEffect(() => {
        const desbloquear = () => void ativarSom();
        window.addEventListener('pointerdown', desbloquear, { once: true });
        window.addEventListener('keydown', desbloquear, { once: true });
        return () => {
            window.removeEventListener('pointerdown', desbloquear);
            window.removeEventListener('keydown', desbloquear);
        };
    }, [ativarSom]);

    useEffect(() => {
        if (atualId && somAtivo && somTocado.current !== atualId && tocar()) somTocado.current = atualId;
    }, [atualId, somAtivo, tocar]);

    useEffect(() => {
        const elemento = dialogo.current;
        if (!elemento) return;
        if (aberto && !elemento.open) elemento.showModal();
        if (!aberto && elemento.open) elemento.close();
    }, [aberto]);

    useEffect(() => {
        const pedido = new AbortController();
        let consultando = false;
        let atualizarAposConsulta = false;
        const consultar = async () => {
            if (document.hidden || consultando) return;
            consultando = true;
            try {
                const res = await fetch('/api/admin/avisos-equipe', { signal: pedido.signal, cache: 'no-store' });
                if (!res.ok) throw new Error();
                const dados = await res.json() as { itens: Aviso[]; parcial?: boolean };
                if (!pedido.signal.aborted) {
                    setItens(dados.itens.map(item => leiturasLocais.current.has(item.id) ? { ...item, lido: true } : item));
                    setFalha(Boolean(dados.parcial));
                }
            } catch {
                if (!pedido.signal.aborted) setFalha(true);
            } finally {
                consultando = false;
                if (atualizarAposConsulta && !pedido.signal.aborted) {
                    atualizarAposConsulta = false;
                    void consultar();
                }
            }
        };
        const atualizar = () => {
            if (consultando) atualizarAposConsulta = true;
            else void consultar();
        };
        const abrirLista = () => { setListaAberta(true); void consultar(); };
        let horario: number;
        function programarLembrete() {
            const agora = new Date();
            const { minutosDoDia } = obterAgoraBahia();
            const proximo = [690, 750, 810].find(minuto => minuto > minutosDoDia) ?? 1440 + 690;
            const espera = (proximo - minutosDoDia) * 60_000 - agora.getSeconds() * 1000 - agora.getMilliseconds();
            horario = window.setTimeout(() => { void consultar(); programarLembrete(); }, espera + 100);
        }
        window.addEventListener(eventoAvisosEquipe, abrirLista);
        window.addEventListener('r4:atualizar-avisos-equipe', atualizar);
        void consultar();
        programarLembrete();
        const parar = iniciarPollingVisivel(() => void consultar());
        return () => {
            pedido.abort();
            parar();
            window.clearTimeout(horario);
            window.removeEventListener(eventoAvisosEquipe, abrirLista);
            window.removeEventListener('r4:atualizar-avisos-equipe', atualizar);
        };
    }, []);

    async function marcar(id: string, destino?: string) {
        if (confirmando.current) return;
        confirmando.current = true;
        setSalvando(true);
        setErroLeitura(false);
        try {
            const res = await fetch('/api/admin/avisos-equipe', {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }),
            });
            if (!res.ok) throw new Error();
            leiturasLocais.current.add(id);
            setItens(atual => atual.map(item => item.id === id ? { ...item, lido: true } : item));
            if (destino) {
                setListaAberta(false);
                router.push(destino);
            }
        } catch {
            setErroLeitura(true);
        } finally {
            confirmando.current = false;
            setSalvando(false);
        }
    }

    async function configurarPush(testar: boolean) {
        if (configurandoPush) return;
        setConfigurandoPush(true);
        try {
            if (testar) {
                const inscricao = await inscricaoEquipe();
                if (!inscricao) throw new Error('Ative os avisos deste aparelho antes de testar.');
                await chamadaPush({ acao: 'teste', endpoint: inscricao.endpoint });
            } else {
                await ativarPushEquipe();
                setPushAtivo(true);
            }
            setMensagemPush(testar ? 'Notificação de teste enviada.' : 'Avisos em segundo plano ativados neste aparelho.');
        } catch (erro) {
            if (!testar) setPushAtivo(null);
            setMensagemPush(erro instanceof Error ? erro.message : 'Não foi possível configurar os avisos.');
        } finally {
            setConfigurandoPush(false);
        }
    }

    const cor = escuro ? 'bg-[#151E32] text-slate-100' : 'bg-white text-[#0F172A]';
    const secundario = 'rounded-xl border border-sky-500/30 px-3 py-2 text-sm font-semibold motion-safe:transition-colors hover:bg-sky-500/10';

    return <dialog ref={dialogo} aria-labelledby={titulo}
        onCancel={e => { e.preventDefault(); if (!avisoAtual) setListaAberta(false); }}
        className="m-auto w-[min(94vw,540px)] max-w-none overflow-visible rounded-2xl bg-transparent p-0 backdrop:bg-slate-950/65">
        <AnimatePresence initial={false}>
            {aberto && <motion.section key={avisoAtual?.id ?? 'lista'}
                initial={reduzir ? false : { opacity: 0, y: 10, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={reduzir ? undefined : { opacity: 0, y: -5 }} transition={{ duration: reduzir ? 0 : .22 }}
                className={'max-h-[85dvh] overflow-y-auto rounded-2xl border border-sky-500/30 shadow-2xl ' + cor}>
                <header className="flex items-center justify-between gap-3 border-b border-sky-500/20 px-5 py-4">
                    <h2 id={titulo} className="flex items-center gap-2 text-base font-bold">
                        <BellRing size={18} aria-hidden="true" className={escuro ? 'text-sky-300' : 'text-sky-700'} /> Avisos da equipe
                    </h2>
                    {!avisoAtual && <button type="button" className={secundario} aria-label="Fechar avisos"
                        onClick={() => setListaAberta(false)}><X size={16} /></button>}
                </header>
                <div className="space-y-2 border-b border-sky-500/20 px-5 py-3">
                    {pushAtivo && <p role="status" className="text-xs font-semibold">Avisos com a aba fechada ativos neste aparelho.</p>}
                    <div className="flex flex-wrap gap-2">
                        {!pushAtivo && <button type="button" className={secundario} disabled={configurandoPush}
                            onClick={() => void configurarPush(false)}>Ativar avisos com a aba fechada</button>}
                        <button type="button" className={secundario} disabled={configurandoPush}
                            onClick={() => void configurarPush(true)}>Testar notificação</button>
                        <button type="button" className={secundario} onClick={async () => {
                            if (await ativarSom()) {
                                if (atualId) somTocado.current = atualId;
                                tocar();
                            } else setMensagemPush('O navegador não liberou o áudio.');
                        }}>Testar som do painel</button>
                    </div>
                    {mensagemPush && <p role="status" className="text-xs">{mensagemPush}</p>}
                </div>
                {avisoAtual ? <div className="space-y-3 px-5 py-5">
                    <p className={'text-xs font-bold uppercase tracking-wide ' + (escuro ? 'text-[#38BDF8]' : 'text-[#0369A1]')}>
                        {avisoAtual.urgente ? 'Atenção imediata' : avisoAtual.categoria}
                    </p>
                    <h3 className="text-xl font-bold">{avisoAtual.titulo}</h3>
                    <p className="text-sm leading-relaxed">{avisoAtual.mensagem}</p>
                    <time className="block text-xs opacity-75" dateTime={avisoAtual.criado_em}>
                        {dataAviso.format(new Date(avisoAtual.criado_em))}
                    </time>
                    <div className="flex flex-wrap justify-end gap-2 pt-2">
                        {!somAtivo && <button type="button" className={secundario} onClick={() => void ativarSom()}>
                            <Volume2 size={15} className="mr-1 inline" /> Ativar som
                        </button>}
                        <button type="button" className={secundario} disabled={salvando}
                            onClick={() => void marcar(avisoAtual.id, avisoAtual.href)}>
                            {avisoAtual.categoria === 'Financeiro' ? 'Ciente e abrir fechamento' : 'Ciente e abrir mapa'}
                        </button>
                        <motion.button type="button" disabled={salvando} onClick={() => void marcar(avisoAtual.id)}
                            whileTap={reduzir ? undefined : { scale: .97 }}
                            className="rounded-xl bg-[#0369A1] px-4 py-2 text-sm font-bold text-white motion-safe:transition-colors hover:bg-[#075985] disabled:opacity-50">
                            <Check size={16} className="mr-1 inline" /> {salvando ? 'Confirmando…' : 'Ciente'}
                        </motion.button>
                    </div>
                </div> : <div className="space-y-2 px-4 py-4">
                    {!somAtivo && <button type="button" className={secundario} onClick={() => void ativarSom()}>
                        <Volume2 size={15} className="mr-1 inline" /> Ativar som
                    </button>}
                    {falha && <p role="alert" className="text-sm">Alguns avisos podem estar indisponíveis.</p>}
                    {!itens.length && !falha && <p className="py-3 text-sm">Nenhum aviso disponível.</p>}
                    {itens.map(item => <article key={item.id} className="rounded-xl border border-sky-500/20 p-3 text-sm">
                        <strong>{item.titulo}</strong>
                        <p>{item.mensagem}</p>
                        <time dateTime={item.criado_em} className="mt-1 block text-xs opacity-75">{dataAviso.format(new Date(item.criado_em))}</time>
                        <div className="mt-2 flex flex-wrap gap-2">
                            <Link href={item.href} onClick={() => setListaAberta(false)} className={secundario}>
                                {item.categoria === 'Financeiro' ? 'Abrir fechamento' : 'Abrir Mapa do Dia'}
                            </Link>
                            {!item.lido && <button type="button" disabled={salvando} className={secundario}
                                onClick={() => void marcar(item.id)}>Marcar como lido</button>}
                        </div>
                    </article>)}
                </div>}
                {erroLeitura && <p role="alert" className="px-5 pb-4 text-sm">Não foi possível confirmar. Tente novamente.</p>}
            </motion.section>}
        </AnimatePresence>
    </dialog>;
}
