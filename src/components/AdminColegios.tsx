'use client';
import { InlineLoadingState } from '@/components/ui/ModuleLoadingState';
import { useTextoR4 } from '@/components/TextosInterfaceR4';


import type { CadastroColegioR4 } from '@/lib/colegios-r4';
import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Building2, GitMerge, ListChecks, Plus, Search, X } from 'lucide-react';

interface ColegioItem {
    id: number;
    nome: string;
    aprovado: boolean;
    total_alunos: number;
}

function chaveColegio(cadastro: CadastroColegioR4) {
    return cadastro.id === null ? 'nome:' + cadastro.nome : 'id:' + cadastro.id;
}

export default function AdminColegios({ aoUnificar, escuro = false }: { aoUnificar?: () => Promise<unknown>; escuro?: boolean }) {
    const textoR4 = useTextoR4();
    const reduzir = useReducedMotion();
    const [aba, setAba] = useState<'catalogo' | 'pendentes' | 'unificar'>('catalogo');
    const [buscaCatalogo, setBuscaCatalogo] = useState('');
    const superficie = escuro ? 'border-slate-700 bg-[#151E32]' : 'border-slate-200 bg-white';
    const fundo = escuro ? 'border-slate-700 bg-[#0F172A]' : 'border-slate-200 bg-[#F8FAFC]';
    const secundario = escuro ? 'text-slate-300' : 'text-slate-600';
    const campo = 'min-w-0 rounded-xl border px-3 py-2 text-sm outline-none motion-safe:transition-colors focus:border-sky-500 ' + fundo;
    const acao = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#0369A1] px-4 py-2 text-sm font-semibold text-white motion-safe:transition-colors hover:bg-[#075985] disabled:opacity-50';
    const [pendentes, setPendentes] = useState<ColegioItem[]>([]);
    const [oficiais, setOficiais] = useState<ColegioItem[]>([]);
    const catalogoVisivel = oficiais.filter(col => col.nome.toLowerCase().includes(buscaCatalogo.trim().toLowerCase()));
    const [cadastros, setCadastros] = useState<CadastroColegioR4[]>([]);
    const [sugestoes, setSugestoes] = useState<[CadastroColegioR4, CadastroColegioR4][]>([]);
    const [selecionados, setSelecionados] = useState<string[]>([]);
    const [nomeFinal, setNomeFinal] = useState('');
    const [busca, setBusca] = useState('');
    const [novoColegio, setNovoColegio] = useState('');
    const [nomesEditados, setNomesEditados] = useState<Record<number, string>>({});
    const [mesclarAlvo, setMesclarAlvo] = useState<Record<number, number>>({});
    const [carregando, setCarregando] = useState(true);
    const [salvando, setSalvando] = useState(false);
    const [mensagem, setMensagem] = useState<string | null>(null);

    useEffect(() => {
        let cancelado = false;

        async function carregar() {
            try {
                const res = await fetch('/api/admin/colegios', { cache: 'no-store' });
                const json = await res.json();
                if (!cancelado && res.ok) {
                    setPendentes(json.pendentes || []);
                    setOficiais(json.oficiais || []);
                    setCadastros(json.cadastros || []);
                    setSugestoes(json.sugestoes || []);
                    const mapaNomes: Record<number, string> = {};
                    for (const p of json.pendentes || []) {
                        mapaNomes[p.id] = p.nome;
                    }
                    setNomesEditados(mapaNomes);
                }
            } catch {
                if (!cancelado) setMensagem('Não foi possível carregar os colégios.');
            } finally {
                if (!cancelado) setCarregando(false);
            }
        }

        void carregar();
        return () => {
            cancelado = true;
        };
    }, []);

    async function executarAcao(payload: Record<string, unknown>, msgSucesso: string) {
        setSalvando(true);
        setMensagem(null);
        try {
            const res = await fetch('/api/admin/colegios', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });
            const json = await res.json();
            if (res.ok) {
                setPendentes(json.pendentes || []);
                setOficiais(json.oficiais || []);
                setCadastros(json.cadastros || []);
                setSugestoes(json.sugestoes || []);
                const mapaNomes: Record<number, string> = {};
                for (const p of json.pendentes || []) {
                    mapaNomes[p.id] = p.nome;
                }
                setNomesEditados(mapaNomes);
                setMensagem(msgSucesso);
                return true;
            } else {
                setMensagem(json.error || 'Erro ao salvar.');
            }
        } catch {
            setMensagem('Não foi possível conectar ao servidor.');
        } finally {
            setSalvando(false);
        }
    }

    async function handleAdicionar(e: React.FormEvent) {
        e.preventDefault();
        if (!novoColegio.trim()) return;
        await executarAcao(
            { acao: 'adicionar', nome: novoColegio.trim() },
            'Colégio adicionado à lista oficial!'
        );
        setNovoColegio('');
    }

    async function unificar(evento: React.FormEvent<HTMLFormElement>) {
        evento.preventDefault();
        const escolhidos = cadastros.filter((cadastro) => selecionados.includes(chaveColegio(cadastro)));
        if (escolhidos.length < 2 || !nomeFinal.trim()) return;
        if (!window.confirm(`Unificar ${escolhidos.length} cadastros em “${nomeFinal.trim()}”? As fichas vinculadas serão atualizadas.`)) return;
        const sucesso = await executarAcao({
            acao: 'unificar', nome: nomeFinal,
            cadastros: escolhidos.map(({ id, nome }) => ({ id, nome })),
        }, 'Colégios unificados. As fichas dos alunos foram atualizadas.');
        if (sucesso) {
            setSelecionados([]);
            setNomeFinal('');
            await aoUnificar?.();
        }
    }

    return (
        <section className={'mx-auto grid w-full max-w-7xl gap-5 ' + (escuro ? 'text-slate-100' : 'text-slate-900')}
            style={{ colorScheme: escuro ? 'dark' : 'light' }}>
            <header className="flex items-center gap-3">
                <span className={'grid size-11 shrink-0 place-items-center rounded-xl bg-sky-500/10 ' + (escuro ? 'text-sky-300' : 'text-sky-700')}>
                    <Building2 size={22} aria-hidden="true" />
                </span>
                <h2 className="text-2xl font-bold tracking-tight">Colégios</h2>
            </header>
            <div role="group" aria-label="Seções de colégios" className={'grid gap-1 rounded-2xl border p-1 sm:grid-cols-3 ' + superficie}>
                {([
                    { id: 'catalogo', titulo: 'Catálogo oficial', Icone: Building2, total: oficiais.length },
                    { id: 'pendentes', titulo: 'Aprovações', Icone: ListChecks, total: pendentes.length },
                    { id: 'unificar', titulo: 'Unificar cadastros', Icone: GitMerge },
                ] as const).map(item => <motion.button key={item.id} type="button"
                    aria-pressed={aba === item.id} whileTap={reduzir ? undefined : { scale: .98 }}
                    onClick={() => setAba(item.id)}
                    className="flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold motion-safe:transition-colors hover:bg-sky-500/5 aria-pressed:bg-sky-500/15">
                    <item.Icone size={16} aria-hidden="true" />{item.titulo}
                    {'total' in item && !carregando && <span className={'text-xs tabular-nums ' + secundario}>{item.total}</span>}
                </motion.button>)}
            </div>
            {mensagem && <p role="status" className="rounded-xl border border-sky-500/25 bg-sky-500/10 px-4 py-2.5 text-sm">{mensagem}</p>}
            {carregando ? <InlineLoadingState title="Carregando colégios." /> :
                <motion.div key={aba} initial={reduzir ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: reduzir ? 0 : .2 }}
                    className={'rounded-2xl border p-4 sm:p-6 ' + superficie}>
            {aba === 'unificar' && (cadastros.length < 2 ? <p className={secundario}>São necessários ao menos dois cadastros para unificar.</p> : (
                <form onSubmit={unificar} className="grid gap-4">
                    <h3 className="text-lg font-bold">Unificar colégios</h3>
                    <p className={'text-sm ' + secundario}>Revise uma sugestão ou marque os cadastros manualmente. Você pode editar o nome final.</p>
                    {sugestoes.length > 0 ? (
                        <div className="max-h-40 overflow-auto space-y-1">
                            {sugestoes.map(([a, b]) => (
                                <button key={JSON.stringify([chaveColegio(a), chaveColegio(b)])} type="button"
                                    className={'block w-full rounded-xl border px-3 py-2 text-left text-sm motion-safe:transition-colors hover:border-sky-500 ' + fundo}
                                    onClick={() => {
                                        setSelecionados([chaveColegio(a), chaveColegio(b)]);
                                        setNomeFinal(a.nome);
                                        setBusca('');
                                    }}>
                                    Revisar {a.nome} / {b.nome}
                                </button>
                            ))}
                        </div>
                    ) : <p className={'text-sm ' + secundario}>Nenhuma duplicata sugerida.</p>}
                    <input aria-label="Buscar colégio" value={busca} onChange={(e) => setBusca(e.target.value)}
                        placeholder="Buscar colégio" className={campo} />
                    <div className={'max-h-64 divide-y divide-slate-500/15 overflow-auto rounded-xl border ' + fundo}>
                        {cadastros.filter((cadastro) => selecionados.includes(chaveColegio(cadastro)) ||
                            cadastro.nome.toLowerCase().includes(busca.trim().toLowerCase())).map((cadastro) => {
                            const chave = chaveColegio(cadastro);
                            return <label key={chave} className="flex cursor-pointer items-start gap-3 px-3 py-2.5 text-sm motion-safe:transition-colors hover:bg-sky-500/5">
                                <input type="checkbox" className="mt-1 accent-sky-600" checked={selecionados.includes(chave)} disabled={salvando}
                                    onChange={(e) => {
                                        const marcado = e.target.checked;
                                        setSelecionados((atuais) => marcado ? [...atuais, chave] : atuais.filter((id) => id !== chave));
                                    }} />
                                <span className="min-w-0 flex-1">
                                    <strong className="block break-words">{cadastro.nome}</strong>
                                    <small className={secundario}>{cadastro.id === null ? 'Nome nas fichas' : 'Cadastro no catálogo'} · {cadastro.total_alunos} {cadastro.total_alunos === 1 ? 'aluno' : 'alunos'}</small>
                                </span>
                            </label>;
                        })}
                    </div>
                    <label className="grid gap-1 text-sm font-medium">Nome final do colégio
                        <input required minLength={2} maxLength={180} value={nomeFinal} onChange={(e) => setNomeFinal(e.target.value)}
                            className={campo} />
                    </label>
                    <button type="submit" disabled={salvando || selecionados.length < 2}
                        className={acao + ' justify-self-start'}>
                        Unificar selecionados ({selecionados.length})
                    </button>
                </form>
            ))}

            {/* Colégios enviados por clientes via "Outros" */}
            {aba === 'pendentes' && (pendentes.length === 0 ? <p className={secundario}>Nenhum colégio aguardando aprovação.</p> : (
                <div className="grid gap-4">
                    <h3 className="text-lg font-bold">{textoR4("Colégios cadastrados por clientes (Outros)")}</h3>

                    <div className="space-y-3">
                        {pendentes.map((item) => (
                            <div
                                key={item.id}
                                className={'rounded-xl border p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 ' + fundo}
                            >
                                <div className="flex-1 space-y-1">
                                    <input
                                        type="text"
                                        value={nomesEditados[item.id] ?? item.nome}
                                        onChange={(e) =>
                                            setNomesEditados((prev) => ({
                                                ...prev,
                                                [item.id]: e.target.value,
                                            }))
                                        }
                                        aria-label="Nome do colégio pendente" className={campo + ' w-full'}
                                    />
                                    <span className={'block text-xs ' + secundario}>
                    {item.total_alunos}{' ' + textoR4("aluno(s) vinculado(s) a este registro")}</span>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                    <button
                                        type="button"
                                        disabled={salvando}
                                        onClick={() =>
                                            executarAcao(
                                                {
                                                    acao: 'aprovar',
                                                    id: item.id,
                                                    nome: nomesEditados[item.id] ?? item.nome,
                                                },
                                                'Colégio aprovado e adicionado como opção oficial!'
                                            )
                                        }
                                        className={acao}
                                    >{textoR4("Aprovar como oficial")}</button>

                                    {oficiais.length > 0 && (
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <select
                                                value={mesclarAlvo[item.id] || ''}
                                                onChange={(e) =>
                                                    setMesclarAlvo((prev) => ({
                                                        ...prev,
                                                        [item.id]: Number(e.target.value),
                                                    }))
                                                }
                                                aria-label="Colégio oficial para mesclar" className={campo}
                                            >
                                                <option value="">{textoR4("Mesclar com...")}</option>
                                                {oficiais.map((of) => (
                                                    <option key={of.id} value={of.id}>
                                                        {of.nome}
                                                    </option>
                                                ))}
                                            </select>
                                            <button
                                                type="button"
                                                disabled={salvando || !mesclarAlvo[item.id]}
                                                onClick={() =>
                                                    executarAcao(
                                                        {
                                                            acao: 'mesclar',
                                                            origemId: item.id,
                                                            destinoId: mesclarAlvo[item.id],
                                                        },
                                                        'Colégio mesclado com sucesso!'
                                                    )
                                                }
                                                className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-xs font-semibold text-white"
                                            >{textoR4("Mesclar")}</button>
                                        </div>
                                    )}

                                    <button
                                        type="button"
                                        disabled={salvando}
                                        onClick={() =>
                                            executarAcao(
                                                { acao: 'remover', id: item.id },
                                                'Registro removido.'
                                            )
                                        }
                                        className={'rounded-lg border border-rose-500/40 px-2.5 py-1.5 text-xs motion-safe:transition-colors hover:bg-rose-600 hover:text-white ' + (escuro ? 'text-rose-200' : 'text-rose-700')}
                                    >{textoR4("Excluir")}</button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            ))}

            {aba === 'catalogo' && <div className="grid gap-4">
                <form onSubmit={handleAdicionar} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
                    <input aria-label="Nome do novo colégio" className={campo}
                        value={novoColegio} onChange={e => setNovoColegio(e.target.value)}
                        placeholder="Nome do novo colégio" />
                    <motion.button type="submit" disabled={salvando || !novoColegio.trim()} className={acao}
                        whileTap={reduzir ? undefined : { scale: .98 }}><Plus size={16} aria-hidden="true" />Adicionar colégio</motion.button>
                </form>
                <label className={'flex items-center gap-2 ' + campo}>
                    <Search size={16} aria-hidden="true" />
                    <input className="min-w-0 flex-1 bg-transparent outline-none" type="search"
                        aria-label="Buscar no catálogo" placeholder="Buscar no catálogo"
                        value={buscaCatalogo} onChange={e => setBuscaCatalogo(e.target.value)} />
                </label>
                {!catalogoVisivel.length ?
                    <p className={secundario}>Nenhum colégio encontrado.</p> :
                    <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                        {catalogoVisivel.map(col => (
                            <li key={col.id} className={'flex min-w-0 items-center gap-3 rounded-xl border px-3 py-2.5 ' + fundo}>
                                <div className="min-w-0 flex-1">
                                    <strong className="block break-words text-sm">{col.nome}</strong>
                                    <span className={'text-xs ' + secundario}>{col.total_alunos} {col.total_alunos === 1 ? 'aluno' : 'alunos'}</span>
                                </div>
                                <button type="button" disabled={salvando} aria-label={'Remover ' + col.nome}
                                    className="grid size-8 shrink-0 place-items-center rounded-lg motion-safe:transition-colors hover:bg-rose-500/15 hover:text-rose-600 disabled:opacity-50"
                                    onClick={() => void executarAcao({ acao: 'remover', id: col.id }, 'Colégio removido da lista oficial.')}>
                                    <X size={16} aria-hidden="true" />
                                </button>
                            </li>
                        ))}
                    </ul>}
            </div>}
                </motion.div>}
        </section>
    );
}
