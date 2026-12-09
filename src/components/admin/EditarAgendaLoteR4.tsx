'use client';

import { useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Building2, CheckCircle2, Clock, Info, RefreshCw, Trash2, UserCog, X } from 'lucide-react';
import { materiasBase } from '@/lib/materia-aula';
import type { ProfessorAdmin, UnidadeAdmin } from './types';
import css from './RecepcaoR4.module.css';

export const acoesAgendaLote = {
    horario: { titulo: 'Alterar início e fim das aulas selecionadas', Icone: Clock },
    status: { titulo: 'Alterar status das aulas selecionadas', Icone: RefreshCw },
    professor: { titulo: 'Alterar professores e matérias das aulas selecionadas', Icone: UserCog },
    unidade: { titulo: 'Alterar unidade das aulas selecionadas', Icone: Building2 },
    excluir: { titulo: 'Excluir aulas selecionadas', Icone: Trash2 },
} as const;
export type AcaoAgendaLote = keyof typeof acoesAgendaLote;

export default function EditarAgendaLoteR4({ acao, ids, professores, unidades, status, escuro, fechar, concluir }: {
    acao: AcaoAgendaLote;
    ids: number[];
    professores: ProfessorAdmin[];
    unidades: UnidadeAdmin[];
    status: { valor: string; rotulo: string; cor: string }[];
    escuro: boolean;
    fechar: () => void;
    concluir: (sucessos: number, falhas: number[]) => void;
}) {
    const dialogo = useRef<HTMLDialogElement>(null);
    const enviando = useRef(false);
    const tituloId = useId();
    const reduzir = useReducedMotion();
    const [inicio, setInicio] = useState('');
    const [fim, setFim] = useState('');
    const [situacao, setSituacao] = useState('');
    const [professor, setProfessor] = useState('');
    const [materia, setMateria] = useState('');
    const [unidade, setUnidade] = useState('');
    const [progresso, setProgresso] = useState<number | null>(null);
    const [erros, setErros] = useState<{ id: number; mensagem: string }[]>([]);
    const { titulo, Icone } = acoesAgendaLote[acao];
    const excluir = acao === 'excluir';
    const ocupado = progresso !== null;
    const materias = [...new Set(professores.flatMap(p => materiasBase(p.materias)))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const podeConfirmar = !ocupado && ids.length > 0 && Boolean({
        horario: (inicio || fim) && (!inicio || !fim || inicio < fim),
        status: situacao,
        professor: professor || materia,
        unidade,
        excluir: true,
    }[acao]);

    useLayoutEffect(() => {
        const elemento = dialogo.current;
        elemento?.showModal();
        return () => elemento?.close();
    }, []);

    async function confirmar(evento: FormEvent<HTMLFormElement>) {
        evento.preventDefault();
        if (!podeConfirmar || enviando.current) return;
        enviando.current = true;
        setProgresso(0);
        setErros([]);
        const falhas: { id: number; mensagem: string }[] = [];
        const dados = {
            horario: { acao: 'horarioLote', hora_inicio: inicio || undefined, hora_fim: fim || undefined },
            status: { status: situacao },
            professor: { professor_id: professor ? Number(professor) : undefined, materia: materia || undefined },
            unidade: { unidade_id: Number(unidade) },
            excluir: {},
        }[acao];
        try {
            for (const [indice, id] of ids.entries()) {
                try {
                    const res = await fetch('/api/admin/agendamentos' + (excluir ? '?id=' + id : ''), excluir
                        ? { method: 'DELETE' }
                        : { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, ...dados }) });
                    if (!res.ok) {
                        const resposta = await res.json().catch(() => null);
                        throw new Error(resposta?.error || 'Não foi possível salvar esta aula.');
                    }
                } catch (erro) {
                    falhas.push({ id, mensagem: erro instanceof Error ? erro.message : 'Falha ao salvar.' });
                }
                setProgresso(indice + 1);
            }
            setErros(falhas);
            concluir(ids.length - falhas.length, falhas.map(falha => falha.id));
        } finally {
            setProgresso(null);
            enviando.current = false;
        }
    }

    return <motion.dialog ref={dialogo} className={css.edicaoLote} data-tema={escuro ? 'escuro' : 'claro'}
        data-excluir={excluir || undefined} aria-labelledby={tituloId}
        initial={reduzir ? false : { opacity: 0, y: 8, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={reduzir ? { duration: 0 } : { type: 'spring', stiffness: 400, damping: 30 }}
        onCancel={evento => { evento.preventDefault(); if (!enviando.current) fechar(); }}>
        <form onSubmit={confirmar}>
            <header><Icone size={19} aria-hidden="true" /><h2 id={tituloId}>{titulo}</h2>
                <button type="button" aria-label="Fechar" onClick={fechar} disabled={ocupado}><X size={18} /></button>
            </header>
            <p className={css.avisoLote}><Info size={16} aria-hidden="true" />
                <span>{ids.length === 1 ? '1 aula selecionada será alterada.' : `${ids.length} aulas selecionadas serão alteradas.`}</span>
            </p>
            <fieldset disabled={ocupado} className={css.camposLote}>
                {acao === 'horario' && <>
                    <p>Preencha um ou ambos os horários. O campo em branco mantém o horário atual de cada aula.</p>
                    <div className={css.horariosLote}>
                        <label>Nova hora de início<input type="time" value={inicio} onChange={e => setInicio(e.target.value)} /></label>
                        <label>Nova hora de fim<input type="time" value={fim} onChange={e => setFim(e.target.value)} /></label>
                    </div>
                    {inicio && fim && inicio >= fim && <p role="alert">O fim deve ser posterior ao início.</p>}
                </>}
                {acao === 'status' && <fieldset className={css.opcoesStatusLote}>
                    <legend>Selecione o novo status</legend>
                    {status.map(opcao => <label key={opcao.valor}>
                        <input type="radio" name="status-lote" checked={situacao === opcao.valor} onChange={() => setSituacao(opcao.valor)} />
                        <span className={css.pontoStatusLote} style={{ background: opcao.cor }} aria-hidden="true" />{opcao.rotulo}
                    </label>)}
                </fieldset>}
                {acao === 'professor' && <>
                    <p>Deixe em branco para não alterar o campo.</p>
                    <label>Professor<select value={professor} onChange={e => setProfessor(e.target.value)}>
                        <option value="">Selecionar professor...</option>
                        {professores.filter(p => p.ativo).map(p => <option key={p.id} value={p.id}>{p.nome} · {p.unidade_nome}</option>)}
                    </select></label>
                    <label>Matéria<select value={materia} onChange={e => setMateria(e.target.value)}>
                        <option value="">Selecionar matéria...</option>
                        {materias.map(nome => <option key={nome} value={nome}>{nome}</option>)}
                    </select></label>
                </>}
                {acao === 'unidade' && <label>Unidade<select value={unidade} onChange={e => setUnidade(e.target.value)}>
                    <option value="">Selecionar unidade...</option>
                    {unidades.filter(u => u.ativa).map(u => <option key={u.id} value={u.id}>{u.nome}</option>)}
                </select></label>}
                {excluir && <p>As aulas selecionadas serão <strong className={css.acaoDestrutiva}>excluídas</strong>. Esta ação pode ser revertida posteriormente usando a opção “Restaurar aulas excluídas”.</p>}
            </fieldset>
            {ocupado && <p role="status">Processando {progresso} de {ids.length} aulas.</p>}
            {!!erros.length && <div className={css.errosLote} role="alert">
                <strong>{erros.length} aula(s) ficaram pendentes.</strong>
                <ul>{erros.map(erro => <li key={erro.id}>Aula #{erro.id}: {erro.mensagem}</li>)}</ul>
            </div>}
            <footer>
                <button type="button" disabled={ocupado} onClick={fechar}>Cancelar</button>
                <motion.button type="submit" disabled={!podeConfirmar} whileTap={reduzir ? undefined : { scale: 0.97 }}>
                    <CheckCircle2 size={17} aria-hidden="true" />{ocupado ? 'Salvando…' : 'Confirmar'}
                </motion.button>
            </footer>
        </form>
    </motion.dialog>;
}
