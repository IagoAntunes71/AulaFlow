'use client';

import { useEffect, useId, useState } from 'react';
import { Bell, ArrowLeft, X } from 'lucide-react';
import { acaoPortal } from './NavegacaoPortal';

type Aviso = { id: string; aulas: number; data: string; lida: boolean };
const rota = '/api/cliente/notificacoes';

export default function CentralNotificacoes({ escuro }: { escuro: boolean }) {
    const [aberta, abrir] = useState(false);
    const [avisos, setAvisos] = useState<Aviso[]>([]);
    const [detalhe, selecionar] = useState<Aviso | null>(null);
    const [erro, setErro] = useState('');
    const [salvando, salvar] = useState(false);
    const [carregada, setCarregada] = useState(false);
    const id = useId();
    const naoLidas = avisos.filter((aviso) => !aviso.lida).length;

    useEffect(() => {
        const controle = new AbortController();
        let timer: ReturnType<typeof setTimeout>;
        async function buscar() {
            try {
                const res = await fetch(rota, { cache: 'no-store', signal: controle.signal });
                if (!res.ok) throw new Error();
                const dados = await res.json();
                if (!controle.signal.aborted) {
                    setAvisos(dados.notificacoes);
                    setCarregada(true);
                    setErro('');
                }
            } catch {
                if (!controle.signal.aborted) setErro('Não foi possível carregar as notificações.');
            }
            if (!controle.signal.aborted) timer = setTimeout(buscar, 20000);
        }
        void buscar();
        return () => { controle.abort(); clearTimeout(timer); };
    }, [aberta, salvando]);

    async function fechar(painel: boolean) {
        if (salvando) return;
        if (detalhe && !detalhe.lida) {
            salvar(true);
            try {
                const res = await fetch(rota, {
                    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: detalhe.id }),
                });
                if (!res.ok) throw new Error();
                setAvisos((itens) => itens.map((aviso) => aviso.id === detalhe.id ? { ...aviso, lida: true } : aviso));
            } catch {
                setErro('Não foi possível salvar a leitura. Tente fechar novamente.');
                return;
            } finally { salvar(false); }
        }
        selecionar(null);
        if (painel) abrir(false);
    }

    return <div className="relative" onKeyDown={(e) => {
        if (e.key === 'Escape' && aberta) {
            e.stopPropagation();
            void fechar(true).then(() => document.getElementById(id + '-sino')?.focus());
        }
    }}>
        <button id={id + '-sino'} type="button" className={acaoPortal + ' relative'} aria-expanded={aberta} aria-controls={id}
            aria-label={`Notificações (${naoLidas} não lidas)`} disabled={salvando}
            onClick={() => aberta ? void fechar(true) : abrir(true)}>
            <Bell size={17} aria-hidden="true" />
            {naoLidas > 0 && <span className="absolute -right-1 -top-1 grid min-h-5 min-w-5 place-items-center rounded-full bg-sky-400 px-1 text-[10px] font-bold text-slate-950">{naoLidas > 99 ? '99+' : naoLidas}</span>}
        </button>
        <section id={id} aria-label="Central de notificações" inert={!aberta}
            className={`absolute right-0 top-full z-50 mt-2 max-h-[60dvh] w-[min(22rem,calc(100vw_-_2rem))] origin-top overflow-y-auto rounded-2xl border border-slate-500/35 p-3 shadow-xl transition-all duration-200 ease-out motion-reduce:transition-none ${escuro ? 'bg-[#151E32] text-slate-100' : 'bg-white text-slate-900'} ${aberta ? 'translate-y-0 opacity-100' : 'pointer-events-none -translate-y-3 opacity-0'}`}>
            <header className="mb-2 flex items-center justify-between gap-2">
                <h2 className="font-bold">Notificações</h2>
                <button type="button" aria-label="Fechar notificações" className={acaoPortal} disabled={salvando} onClick={() => void fechar(true)}><X size={16} /></button>
            </header>
            {erro && <p role="status" className="mb-2 text-sm">{erro}</p>}
            {detalhe ? <article className="grid gap-3 rounded-xl bg-sky-500/10 p-3 text-sm">
                <strong>Crédito aprovado</strong>
                <p>A equipe R4 confirmou o Pix. {detalhe.aulas === 1 ? 'O equivalente a 1 aula foi liberado' : `O equivalente a ${detalhe.aulas} aulas foi liberado`} na carteira da família.</p>
                <time dateTime={detalhe.data}>{new Date(detalhe.data).toLocaleString('pt-BR', { timeZone: 'America/Bahia' })}</time>
                <button type="button" className={acaoPortal + ' flex items-center gap-2'} disabled={salvando} onClick={() => void fechar(false)}><ArrowLeft size={16} /> Fechar aviso</button>
            </article> : !carregada ? (!erro && <p role="status">Carregando…</p>) : avisos.length === 0 ? <p className="text-sm">Nenhuma notificação.</p> :
                <ul className="grid gap-2">{avisos.map((aviso) => <li key={aviso.id}>
                    <button type="button" className={acaoPortal + ' flex w-full items-center justify-between gap-2 text-left ' + (aviso.lida ? '' : 'bg-sky-500/15')}
                        onClick={() => selecionar(aviso)}>
                        <span><strong className="block">Crédito aprovado</strong><time className="text-xs" dateTime={aviso.data}>{new Date(aviso.data).toLocaleDateString('pt-BR', { timeZone: 'America/Bahia' })}</time></span>
                        <span className="shrink-0 text-xs">{aviso.lida ? 'Lida' : 'Não lida'}</span>
                    </button>
                </li>)}</ul>}
        </section>
    </div>;
}
