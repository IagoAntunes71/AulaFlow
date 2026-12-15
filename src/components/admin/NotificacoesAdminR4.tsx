import Link from 'next/link';
import { motion, useReducedMotion } from 'motion/react';
import { Bell, Check, ReceiptText, Wallet } from 'lucide-react';
import { useEffect, useState } from 'react';
import { eventoAvisosEquipe } from './AvisosEquipeR4';

const abas = ['Todas', 'Fechamento', 'Pix', 'Sistema'] as const;
type Aba = typeof abas[number];
type Item = { id: string; categoria: Exclude<Aba, 'Todas'>; aluno_id: number | null; titulo: string; mensagem: string; criado_em: string; lido_em?: string | null };
const dataBR = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Bahia' });

export function useNotificacoesAdminR4(habilitado: boolean, aberta: boolean, conta: string) {
    const [itens, setItens] = useState<Item[]>([]);
    const [lidas, setLidas] = useState<string[]>([]);
    const [carregando, setCarregando] = useState(true);
    const [erro, setErro] = useState('');
    const chave = 'r4-admin-notificacoes-lidas:' + conta;
    useEffect(() => {
        setLidas([]);
        try {
            const gravadas: unknown = JSON.parse(localStorage.getItem(chave) || '[]');
            if (Array.isArray(gravadas)) setLidas(gravadas.filter(v => typeof v === 'string'));
        } catch {}
    }, [chave]);
    useEffect(() => {
        if (!habilitado) return;
        const controle = new AbortController();
        setCarregando(true);
        setErro('');
        fetch('/api/financeiro-r4/painel?visao=notificacoes', { signal: controle.signal, cache: 'no-store' })
            .then(async res => {
                if (res.status === 403) return { itens: [] };
                if (!res.ok) throw new Error();
                return res.json();
            }).then(dados => { if (!controle.signal.aborted) setItens(dados.itens); })
            .catch(() => { if (!controle.signal.aborted) setErro('Não foi possível carregar as notificações.'); })
            .finally(() => { if (!controle.signal.aborted) setCarregando(false); });
        return () => controle.abort();
    }, [habilitado, aberta, conta]);
    const naoLida = (item: Item) => !item.lido_em && !lidas.includes(item.id);
    function marcar(ids: string[]) {
        const proximas = [...new Set([...lidas, ...ids])].slice(-1000);
        setLidas(proximas);
        try { localStorage.setItem(chave, JSON.stringify(proximas)); } catch {}
    }
    return { itens, naoLida, marcar, total: itens.filter(naoLida).length, erro, carregando };
}

export default function NotificacoesAdminR4({ estado, fechar }: {
    estado: ReturnType<typeof useNotificacoesAdminR4>; fechar: () => void;
}) {
    const [aba, setAba] = useState<Aba>('Todas');
    const reduzir = useReducedMotion();
    const { itens, naoLida, marcar, total, erro, carregando } = estado;
    const visiveis = itens.filter(item => aba === 'Todas' || item.categoria === aba);
    return <div className="min-w-0">
        <header className="flex flex-wrap items-start justify-between gap-2 px-2 py-1">
            <div><h2 className="font-bold">Notificações</h2><p className="text-xs opacity-75">{total} {total === 1 ? 'não lida' : 'não lidas'}</p></div>
            <button type="button" disabled={!total} onClick={() => marcar(itens.map(item => item.id))}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition-colors hover:bg-sky-500/10 disabled:opacity-50">
                <Check size={14} aria-hidden="true" /> Marcar todas como lidas
            </button>
        </header>
        <button type="button" className="mx-2 mt-2 rounded-lg border border-sky-500/25 px-3 py-2 text-xs font-bold motion-safe:transition-colors hover:bg-sky-500/10"
            onClick={() => { fechar(); window.dispatchEvent(new Event(eventoAvisosEquipe)); }}>
            Ver avisos da equipe
        </button>
        <div role="group" aria-label="Categoria" className="mt-2 flex overflow-x-auto border-b border-current/10">
            {abas.map(item => <button type="button" key={item} aria-pressed={aba === item}
                className="relative shrink-0 px-2 py-2 text-xs font-semibold" onClick={() => setAba(item)}>
                {item} <span className="tabular-nums opacity-75">{itens.filter(n => naoLida(n) && (item === 'Todas' || n.categoria === item)).length}</span>
                {aba === item && <motion.span layoutId={reduzir ? undefined : 'notifAdminAba'} className="absolute inset-x-1 bottom-0 h-0.5 rounded-full bg-sky-500" />}
            </button>)}
        </div>
        {erro && <p role="alert" className="p-3 text-sm">{erro}</p>}
        {carregando && !itens.length && <p role="status" className="p-3 text-sm">Carregando notificações…</p>}
        {!carregando && !erro && !visiveis.length && <p className="p-3 text-sm opacity-75">Nenhuma notificação nesta aba.</p>}
        <ul className="max-h-[min(55dvh,28rem)] divide-y divide-current/10 overflow-y-auto">
            {visiveis.map(item => {
                const Icone = item.categoria === 'Fechamento' ? ReceiptText : item.categoria === 'Pix' ? Wallet : Bell;
                return <li key={item.id} className="flex gap-3 p-3">
                    <span className={'h-fit rounded-lg p-2 ' + (item.categoria === 'Pix' ? 'bg-emerald-500/15' : 'bg-sky-500/15')}><Icone size={16} aria-hidden="true" /></span>
                    <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2"><strong className="text-sm">{item.titulo}</strong>
                            {naoLida(item) && <span role="img" aria-label="Não lida" className="size-2 shrink-0 rounded-full bg-sky-500" />}
                        </div>
                        <p className="text-xs opacity-80">{item.mensagem}</p>
                        <time dateTime={item.criado_em} className="mt-1 block text-xs opacity-70">{dataBR.format(new Date(item.criado_em))}</time>
                        {item.aluno_id && <Link className="mt-2 inline-block text-xs font-semibold underline decoration-sky-500 underline-offset-3"
                            href={'/admin/pix-fechamento?aluno=' + item.aluno_id} onClick={() => { marcar([item.id]); fechar(); }}>
                            Ver no Fechamento →
                        </Link>}
                        {item.categoria === 'Pix' && <Link className="mt-2 inline-block text-xs font-semibold underline decoration-sky-500 underline-offset-3"
                            href="/admin/pix-fechamento" onClick={() => { marcar([item.id]); fechar(); }}>Ver Créditos Pix →</Link>}
                    </div>
                </li>;
            })}
        </ul>
    </div>;
}
