'use client';

import { motion, useReducedMotion } from 'motion/react';
import { ArrowRightLeft, RotateCcw, Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ProfessorAdmin, UnidadeAdmin } from './types';

import { agruparProfessoresMapa, chaveProfessorMapa, type DistribuicaoDia } from './distribuicao-mapa';

export default function ModalDistribuicaoUnidades({
    data, dataFormatada, professores, unidades, distribuicao, escuro, onFechar, onSalvo,
}: {
    data: string;
    dataFormatada: string;
    professores: ProfessorAdmin[];
    unidades: UnidadeAdmin[];
    distribuicao: DistribuicaoDia;
    escuro: boolean;
    onFechar: () => void;
    onSalvo: (distribuicao: DistribuicaoDia) => void;
}) {
    const dialogo = useRef<HTMLDialogElement>(null);
    const [busca, setBusca] = useState('');
    const [filtroUnidade, setFiltroUnidade] = useState(0);
    const [somenteRemanejados, setSomenteRemanejados] = useState(false);
    const [rascunho, setRascunho] = useState<DistribuicaoDia>(distribuicao);
    const [salvando, setSalvando] = useState(false);
    const [erro, setErro] = useState('');
    const reduzirMovimento = useReducedMotion();

    useEffect(() => {
        const elemento = dialogo.current;
        elemento?.showModal();
        return () => elemento?.close();
    }, []);

    const unidadesAtivas = unidades.filter(u => u.ativa && !u.unidade_presencial_id);
    const grupos = agruparProfessoresMapa(professores, unidades);
    const ativos = [...grupos.values()].map(([principal]) => principal)
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    const unidadeBase = (id: number) => unidades.find(u => u.id === id)?.unidade_presencial_id ?? id;
    const nomeUnidade = (id: number) => unidades.find(u => u.id === id)?.nome;
    function unidadeRemanejada(p: ProfessorAdmin, dia: DistribuicaoDia) {
        return grupos.get(chaveProfessorMapa(p))?.map(vinculo => dia[vinculo.id]).find(Boolean);
    }
    const visiveis = ativos.filter(p => {
        const remanejada = unidadeRemanejada(p, rascunho);
        const padroes = grupos.get(chaveProfessorMapa(p))?.map(vinculo => unidadeBase(vinculo.unidade_id)) ?? [];
        return p.nome.toLocaleLowerCase('pt-BR').includes(busca.trim().toLocaleLowerCase('pt-BR')) &&
            (!filtroUnidade || (remanejada ? unidadeBase(remanejada) === filtroUnidade : padroes.includes(filtroUnidade))) &&
            (!somenteRemanejados || Boolean(remanejada));
    });
    const alteracoes = professores.filter(p => p.ativo &&
        (rascunho[p.id] ?? null) !== (distribuicao[p.id] ?? null))
        .map(p => ({ professor_id: p.id, unidade_id: rascunho[p.id] ?? null }));

    function atualizarUnidade(professor: ProfessorAdmin, unidade: number) {
        setRascunho(atual => {
            const proximo = { ...atual };
            for (const vinculo of grupos.get(chaveProfessorMapa(professor)) ?? []) delete proximo[vinculo.id];
            if (unidade) proximo[professor.id] = unidade;
            return proximo;
        });
    }

    async function salvar() {
        if (!alteracoes.length || salvando) return;
        setSalvando(true);
        setErro('');
        try {
            const resposta = await fetch('/api/admin/distribuicao-unidades', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ data, alteracoes }),
            });
            if (!resposta.ok) {
                const respostaErro = await resposta.json().catch(() => null);
                throw new Error(respostaErro?.error || 'Não foi possível salvar a distribuição.');
            }
            onSalvo(rascunho);
        } catch (falha) {
            setErro(falha instanceof Error ? falha.message : 'Não foi possível salvar a distribuição.');
        } finally {
            setSalvando(false);
        }
    }

    const controle = 'rounded-xl border px-3 py-2 transition-colors focus-visible:outline-2 focus-visible:outline-sky-500 disabled:opacity-50 ' +
        (escuro ? 'border-slate-700 bg-slate-900 text-slate-100 hover:border-sky-500' : 'border-slate-200 bg-white text-slate-800 hover:border-sky-500');
    const suave = escuro ? 'text-slate-400' : 'text-slate-500';
    const destaque = escuro ? 'bg-sky-950/60 text-[#38BDF8]' : 'bg-sky-50 text-[#0284C7]';

    return (
        <dialog ref={dialogo} aria-labelledby="titulo-distribuicao-unidades"
            onCancel={evento => { evento.preventDefault(); if (!salvando) onFechar(); }}
            className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-4xl overflow-visible rounded-2xl bg-transparent p-0 backdrop:bg-black/50 backdrop:backdrop-blur-sm">
            <motion.section
                initial={reduzirMovimento ? false : { opacity: 0, scale: 0.95, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ duration: 0.22, ease: 'easeOut' }}
                className={`flex max-h-[calc(100dvh-2rem)] flex-col overflow-hidden rounded-2xl shadow-xl ${escuro ? 'bg-[#151E32] text-slate-100' : 'bg-white text-slate-900'}`}>
                <header className="flex items-start gap-3 p-4 sm:p-6">
                    <span className={`rounded-xl p-2.5 ${destaque}`}><ArrowRightLeft size={20} aria-hidden="true" /></span>
                    <div className="grow">
                        <h2 id="titulo-distribuicao-unidades" className="text-base font-semibold sm:text-lg">Distribuição de Professores por Unidade</h2>
                        <p className={`mt-1 text-sm ${suave}`}>Organize a exibição dos professores no Mapa do Dia em {dataFormatada}.</p>
                    </div>
                    <button type="button" aria-label="Fechar distribuição" disabled={salvando} onClick={onFechar} className={controle}><X size={16} /></button>
                </header>
                <div className="space-y-3 px-4 pb-4 text-sm sm:px-6">
                    <label className={`flex items-center gap-2 ${controle}`}>
                        <Search size={16} aria-hidden="true" />
                        <input type="search" aria-label="Buscar professor" placeholder="Buscar professor..." value={busca}
                            onChange={evento => setBusca(evento.target.value)} className="min-w-0 grow bg-transparent outline-none" />
                    </label>
                    <div className="flex flex-wrap gap-1.5" aria-label="Filtrar por unidade" role="group">
                        {[{ id: 0, nome: 'Todas' }, ...unidadesAtivas].map(u => (
                            <button key={u.id} type="button" aria-pressed={filtroUnidade === u.id} onClick={() => setFiltroUnidade(u.id)}
                                className={`rounded-full px-3 py-1 text-xs transition-colors ${filtroUnidade === u.id ? destaque : suave + ' hover:bg-sky-500/10'}`}>{u.nome}</button>
                        ))}
                        <button type="button" aria-pressed={somenteRemanejados} onClick={() => setSomenteRemanejados(atual => !atual)}
                            className={`rounded-full px-3 py-1 text-xs transition-colors ${somenteRemanejados ? destaque : suave + ' hover:bg-sky-500/10'}`}>Remanejados no dia</button>
                    </div>
                </div>
                <ul className={`min-h-0 flex-1 divide-y overflow-y-auto px-4 sm:px-6 ${escuro ? 'divide-slate-800' : 'divide-slate-100'}`}>
                    {visiveis.map(p => {
                        const padrao = unidadeBase(p.unidade_id);
                        const remanejada = unidadeRemanejada(p, rascunho);
                        return (
                        <li key={p.id} className="flex flex-wrap items-center gap-3 py-3">
                            <span className={`relative grid size-9 shrink-0 place-items-center overflow-hidden rounded-full text-xs font-semibold ${destaque}`}>
                                {p.nome.split(/\s+/).slice(0, 2).map(parte => parte[0]).join('').toUpperCase()}
                                {p.foto_url && (
                                    /* eslint-disable-next-line @next/next/no-img-element */
                                    <img src={p.foto_url} alt="" loading="lazy" className="absolute inset-0 size-full object-cover"
                                        onError={evento => { evento.currentTarget.hidden = true; }} />
                                )}
                            </span>
                            <div className="min-w-32 flex-1">
                                <p className="text-sm font-semibold">{p.nome}</p>
                                <p className={`text-xs ${suave}`}>Unidade padrão: {nomeUnidade(padrao) ?? 'Sem unidade'}</p>
                                {remanejada && <span className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[11px] ${destaque}`}>Remanejado hoje</span>}
                            </div>
                            <select value={remanejada ? unidadeBase(remanejada) : 0} disabled={salvando}
                                aria-label={`Unidade do dia para ${p.nome}`} className={`min-w-32 text-sm ${controle}`}
                                onChange={evento => atualizarUnidade(p, Number(evento.target.value))}>
                                <option value={0}>Padrão do perfil</option>
                                {unidadesAtivas.map(u => <option key={u.id} value={u.id}>{u.nome}</option>)}
                            </select>
                            {remanejada && <button type="button" title="Restaurar unidade padrão" aria-label={`Restaurar unidade padrão de ${p.nome}`}
                                className={controle} disabled={salvando} onClick={() => atualizarUnidade(p, 0)}><RotateCcw size={16} /></button>}
                        </li>
                        );
                    })}
                    {!visiveis.length && <li className={`py-6 text-center text-sm ${suave}`}>Nenhum professor encontrado.</li>}
                </ul>
                <footer className={`flex flex-wrap items-center justify-end gap-2 border-t p-4 text-sm sm:px-6 ${escuro ? 'border-slate-800' : 'border-slate-100'}`}>
                    {erro && <p role="alert" className="w-full text-sm">{erro}</p>}
                    <button type="button" disabled={salvando} onClick={onFechar} className={controle}>Cancelar</button>
                    <button type="button" disabled={salvando || !alteracoes.length} onClick={() => void salvar()}
                        className="rounded-xl bg-[#0284C7] px-5 py-2.5 font-medium text-white transition-colors hover:bg-[#0369A1] disabled:opacity-50">
                        {salvando ? 'Salvando…' : 'Salvar distribuição'}
                    </button>
                </footer>
            </motion.section>
        </dialog>
    );
}
