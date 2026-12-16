'use client';

import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import SwipeableNotificationItem from './SwipeableNotificationItem';
import { Bell, Calendar, CalendarCheck, CalendarX, Wallet, X } from 'lucide-react';
import { acaoPortal } from './NavegacaoPortal';
import type { Comunicado } from '../ComunicadoCoordenacaoR4';
import { eventoNotificacoesPortal, exibirPushCredito, type AvisoPortal } from '@/services/pushNotificationService';

type Aviso = Omit<AvisoPortal, 'tipo'> & { tipo: AvisoPortal['tipo'] | 'confirmada' | 'desmarcada' | 'marcada' | 'chegada' | 'feedback' };
const formatar = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Bahia' });

export default function CentralNotificacoes({ escuro, conta = '', pushAtivo = false, professor = false, lembretePush, refSino, abrirFeedback, abrirComunicado }: { escuro?: boolean; conta?: string; pushAtivo?: boolean; professor?: boolean; lembretePush?: ReactNode; refSino?: RefObject<HTMLButtonElement | null>; abrirFeedback?: (id: string) => void; abrirComunicado?: (item: Comunicado) => void }) {
    const rota = professor ? '/api/admin/notificacoes-professor' : '/api/cliente/notificacoes';
    const [cardAtivo, setCardAtivo] = useState<string | null>(null);
    const [aberta, abrir] = useState(false);
    const [lidas, filtrar] = useState(false);
    const [historico, mostrarHistorico] = useState(false);
    const [comunicados, setComunicados] = useState<(Comunicado & { criado_em: string; lido: boolean })[] | null>(null);
    const [falhaHistorico, setFalhaHistorico] = useState(false);
    const [avisos, setAvisos] = useState<Aviso[]>([]);
    const [teste, setTeste] = useState<Aviso[]>([]);
    const [erro, setErro] = useState('');
    const [carregando, carregar] = useState(true);
    const [salvando, salvar] = useState(false);
    const [permissao, autorizar] = useState<NotificationPermission | null>(null);
    const [arrasto, mover] = useState(0);
    const inicio = useRef<number | null>(null);
    const dialogo = useRef<HTMLDialogElement>(null);
    const sinoInterno = useRef<HTMLButtonElement>(null);
    const sino = refSino ?? sinoInterno;
    const enviados = useRef(new Set<string>());
    const lista = [...teste, ...avisos];
    const pendentes = lista.filter((item) => !item.lida);

    useEffect(() => {
        if (!aberta || !historico || professor) return;
        const controle = new AbortController();
        setComunicados(null);
        setFalhaHistorico(false);
        void fetch('/api/cliente/push?historico=1', { signal: controle.signal, cache: 'no-store' })
            .then(async res => {
                if (!res.ok) throw new Error();
                const dados = await res.json();
                if (!controle.signal.aborted) setComunicados(dados.avisos);
            })
            .catch(() => { if (!controle.signal.aborted) setFalhaHistorico(true); });
        return () => controle.abort();
    }, [aberta, historico, professor, conta]);

    useEffect(() => {
        if ('Notification' in window) autorizar(Notification.permission);
    }, []);

    useEffect(() => {
        const controle = new AbortController();
        let sequencia = 0;
        function alertar(aviso: Aviso) {
            if (professor || !pushAtivo || aviso.lida || aviso.tipo !== 'credito' || enviados.current.has(aviso.id) ||
                !('Notification' in window) || Notification.permission !== 'granted') return;
            const chave = 'r4-pix-alertado:' + conta + ':' + aviso.id;
            try { if (localStorage.getItem(chave)) return; } catch {}
            enviados.current.add(aviso.id);
            void exibirPushCredito({ ...aviso, tipo: 'credito' }).then(() => {
                try { localStorage.setItem(chave, '1'); } catch {}
            }).catch(() => enviados.current.delete(aviso.id));
        }
        async function buscar() {
            const versao = ++sequencia;
            try {
                const res = await fetch(rota, { cache: 'no-store', signal: controle.signal });
                if (!res.ok) throw new Error();
                const dados = await res.json() as { notificacoes: Aviso[] };
                if (controle.signal.aborted || versao !== sequencia) return;
                setAvisos(dados.notificacoes);
                setErro('');
            } catch {
                if (!controle.signal.aborted && versao === sequencia) setErro('Não foi possível carregar as notificações.');
            } finally {
                if (!controle.signal.aborted && versao === sequencia) carregar(false);
            }
        }
        function atualizar(evento: Event) {
            const aviso = (evento as CustomEvent<AvisoPortal>).detail;
            if (!professor && aviso && process.env.NODE_ENV === 'development') {
                setTeste((itens) => [aviso, ...itens]);
                alertar(aviso);
            } else void buscar();
        }
        void buscar();
        const timer = setInterval(buscar, 20000);
        window.addEventListener(eventoNotificacoesPortal, atualizar);
        return () => {
            controle.abort();
            clearInterval(timer);
            window.removeEventListener(eventoNotificacoesPortal, atualizar);
        };
    }, [aberta, conta, pushAtivo, permissao, salvando, professor, rota]);

    function fechar() {
        abrir(false);
        mover(0);
        inicio.current = null;
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
            dialogo.current?.close();
            sino.current?.focus();
        }
    }

    useEffect(() => {
        if (aberta || !dialogo.current?.open) return;
        const timer = setTimeout(() => {
            dialogo.current?.close();
            sino.current?.focus();
        }, 380);
        return () => clearTimeout(timer);
    }, [aberta]);

    async function marcar(itens: Aviso[], excluir = false) {
        if (salvando || !itens.length) return false;
        salvar(true);
        setErro('');
        try {
            const ids = new Set(itens.map((item) => item.tipo + ':' + item.id));
            const persistentes = itens.filter((item) => !teste.some((simulado) => simulado.id === item.id));
            if (persistentes.length) {
                const res = await fetch(rota, { method: excluir ? 'DELETE' : 'PATCH', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(professor ? { ids: persistentes.map((item) => item.id) } : {
                        creditos: persistentes.filter((item) => item.tipo === 'credito').map((item) => item.id),
                        feedbacks: persistentes.filter((item) => item.tipo === 'feedback').map((item) => item.id),
                        aulas: persistentes.filter((item) => item.tipo === 'aula').map((item) => item.id),
                    }) });
                if (!res.ok) throw new Error();
            }
            const atualizar = (anteriores: Aviso[]) => excluir
                ? anteriores.filter((item) => !ids.has(item.tipo + ':' + item.id))
                : anteriores.map((item) => ids.has(item.tipo + ':' + item.id) ? { ...item, lida: true } : item);
            setAvisos(atualizar);
            setTeste(atualizar);
            return true;
        } catch { setErro('Não foi possível atualizar a notificação. Tente novamente.'); return false; }
        finally { salvar(false); }
    }

    const escuroAtual = escuro ?? (typeof document !== 'undefined' && !!sino.current?.closest('[data-tema="escuro"], .dark'));
    return <>
        <button ref={sino} type="button" aria-expanded={aberta} aria-label={`Notificações (${pendentes.length} não lidas)`}
            className={acaoPortal + ' relative'} onClick={() => {
                filtrar(false);
                setCardAtivo(null);
                dialogo.current?.showModal();
                dialogo.current?.getBoundingClientRect();
                abrir(true);
            }}>
            <Bell size={17} aria-hidden="true" />
            {!!pendentes.length && <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-[#38BDF8] px-1 text-[10px] font-bold text-slate-950">{pendentes.length > 99 ? '99+' : pendentes.length}</span>}
        </button>
        <dialog ref={dialogo} aria-label="Notificações" className="fixed inset-0 m-0 h-full max-h-none w-full max-w-none bg-transparent p-0 text-inherit backdrop:bg-transparent"
            onCancel={(evento) => { evento.preventDefault(); fechar(); }}>
            <div aria-hidden="true" onClick={fechar} className={`absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-350 ${aberta ? 'opacity-100' : 'opacity-0'}`} />
            <section onTransitionEnd={(evento) => {
                if (!aberta && evento.target === evento.currentTarget) {
                    dialogo.current?.close();
                    sino.current?.focus();
                }
            }} style={arrasto ? { transform: `translateY(${arrasto}px)` } : undefined}
                className={`fixed inset-x-0 top-0 z-50 mx-auto flex max-h-[85dvh] max-w-lg flex-col rounded-b-3xl px-4 pb-2 pt-[max(1rem,env(safe-area-inset-top))] shadow-2xl backdrop-blur-xl ${inicio.current === null ? 'transition-transform duration-350 ease-[cubic-bezier(0.32,0.72,0,1)]' : ''} motion-reduce:transition-none ${aberta ? 'translate-y-0' : '-translate-y-full'} ${escuroAtual ? 'bg-[#151E32]/95 text-slate-100' : 'bg-white/95 text-slate-900'}`}>
                <header className="mb-3 flex items-center justify-between gap-2">
                    <h2 className="text-lg font-bold">Notificações</h2>
                    <button type="button" aria-label="Fechar notificações" className={acaoPortal} onClick={fechar}><X size={17} /></button>
                </header>
                <div aria-label="Filtrar notificações" role="group" className={'grid gap-1 rounded-xl bg-slate-500/15 p-1 ' + (abrirComunicado ? 'grid-cols-3' : 'grid-cols-2')}>
                    {[false, true].map((aba) => <button key={String(aba)} type="button" aria-pressed={!historico && lidas === aba}
                        onClick={() => { mostrarHistorico(false); filtrar(aba); setCardAtivo(null); }} className="rounded-lg px-2 py-2 text-sm font-semibold transition-colors duration-200 ease-in-out aria-pressed:bg-[#38BDF8] aria-pressed:text-slate-950">
                        {aba ? 'Lidas' : `Não lidas (${pendentes.length})`}
                    </button>)}
                    {abrirComunicado && <button type="button" aria-pressed={historico} onClick={() => mostrarHistorico(true)}
                        className="rounded-lg px-2 py-2 text-sm font-semibold motion-safe:transition-colors aria-pressed:bg-[#38BDF8] aria-pressed:text-slate-950">Comunicados</button>}
                </div>
                {!historico && !!pendentes.length && <button type="button" disabled={salvando} onClick={() => void marcar(pendentes)}
                    className="my-2 self-end rounded-lg px-2 py-1 text-xs font-semibold transition-colors duration-150 hover:bg-sky-500/15 active:scale-[0.98]">Marcar todas como lidas</button>}
                {erro && <p role="status" className="my-2 text-sm">{erro}</p>}
                <div className="min-h-0 overflow-y-auto overscroll-contain py-2">
                    {historico ? (falhaHistorico ? <p role="alert">Não foi possível carregar os comunicados.</p> :
                        !comunicados ? <p role="status">Buscando comunicados…</p> :
                        !comunicados.length ? <p className="py-2 text-sm">Nenhum comunicado disponível.</p> :
                        <ul className="grid gap-2">{comunicados.map(item => <li key={item.id}>
                            <button type="button" onClick={() => { fechar(); abrirComunicado?.(item); }}
                                className="grid w-full gap-1 rounded-xl border border-sky-500/20 p-3 text-left text-sm motion-safe:transition-colors hover:bg-sky-500/10">
                                <strong className="break-words">{item.titulo || 'Comunicado com imagem'}</strong>
                                <span className="text-xs opacity-75">{formatar.format(new Date(item.criado_em))}{!item.lido && ' · Não lido'}</span>
                            </button>
                        </li>)}</ul>) : <>
                    {!lidas && lembretePush}
                    {carregando ? <p role="status">Carregando…</p> : !lista.some((item) => item.lida === lidas) ? <p className="py-2 text-sm">Nenhuma notificação nesta aba.</p> :
                        <ul className="grid gap-2">{lista.filter((item) => item.lida === lidas).map((item) => {
                            const credito = item.tipo === 'credito';
                            const confirmado = item.tipo === 'confirmada';
                            const cancelado = item.tipo === 'desmarcada';
                            const Icone = credito ? Wallet : confirmado ? CalendarCheck : cancelado ? CalendarX : Calendar;
                            const chave = item.tipo + ':' + item.id;
                            const titulo = item.tipo === 'feedback' ? 'Feedback da aula disponível' : credito ? 'Crédito aprovado' : confirmado ? 'Aula confirmada' : cancelado ? 'Aula desmarcada' : item.tipo === 'chegada' ? 'Sua aula começa em breve' : 'Nova aula agendada';
                            const cor = credito || confirmado ? 'bg-emerald-500/15 text-emerald-500' : cancelado ? 'bg-red-500/15 text-red-500' : 'bg-sky-500/15 text-sky-500';
                            return <SwipeableNotificationItem key={chave + String(item.lida)} lida={item.lida} escuro={escuroAtual}
                                ativa={cardAtivo === chave} selecionar={() => setCardAtivo(chave)}
                                executar={() => marcar([item], item.lida)}>
                                <div className="flex gap-3">
                                    <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${cor}`}><Icone size={18} aria-hidden="true" /></span>
                                    <span className="grid min-w-0 gap-1 text-sm">
                                        <strong>{titulo}</strong>
                                        <span>{item.descricao || (credito ? `A R4 liberou o equivalente a ${item.aulas} ${item.aulas === 1 ? 'aula' : 'aulas'} na carteira da família.` : '')}</span>
                                        {item.tipo === 'feedback' && abrirFeedback && <button type="button"
                                            className={acaoPortal + ' justify-self-start text-xs'} onClick={async () => {
                                                if (!item.lida && !await marcar([item])) return;
                                                fechar();
                                                abrirFeedback(item.id);
                                            }}>Ver feedback da aula</button>}
                                        <time className="text-xs opacity-75" dateTime={item.data}>{formatar.format(new Date(item.data))}</time>
                                    </span>
                                </div>
                            </SwipeableNotificationItem>;
                        })}</ul>}
                    </>}
                </div>
                <button type="button" aria-label="Recolher notificações" className="grid min-h-9 w-full touch-none place-items-center"
                    onClick={fechar} onPointerDown={(evento) => { inicio.current = evento.clientY; evento.currentTarget.setPointerCapture(evento.pointerId); }}
                    onPointerMove={(evento) => { if (inicio.current !== null) mover(Math.min(0, evento.clientY - inicio.current)); }}
                    onPointerUp={(evento) => {
                        const deslocamento = inicio.current === null ? 0 : evento.clientY - inicio.current;
                        inicio.current = null;
                        if (deslocamento < -45) fechar();
                        else mover(0);
                    }}
                    onPointerCancel={() => { inicio.current = null; mover(0); }}>
                    <span className="h-1 w-11 rounded-full bg-slate-500/60" />
                </button>
            </section>
        </dialog>
    </>;
}
