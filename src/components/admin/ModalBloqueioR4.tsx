'use client';

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { AlcaGavetaProfessor, classeGavetaProfessor } from './MovimentoInicioProfessor';
import { Ban, X } from 'lucide-react';
import { formatarDuracaoLabel } from '@/lib/agenda-status-r4';
import { horaParaMinutos, obterAgoraBahia } from '@/lib/horarios-reforco';
import type { BloqueioAdmin, ProfessorAdmin, UnidadeAdmin } from './types';

export const movimentoBloqueio = 'transition-all duration-150 ease-out active:scale-[0.98] motion-reduce:transition-none disabled:opacity-50';
const botao = 'min-h-11 cursor-pointer rounded-xl px-3 py-2 text-sm font-semibold ' + movimentoBloqueio;
const azul = 'bg-sky-700 text-white hover:brightness-110 hover:shadow-md';
const secundaria = 'border border-slate-500/40 hover:bg-sky-500/10';

function DialogoBloqueio({ escuro, titulo, onFechar, ocupado, children, gaveta }: {
    escuro: boolean; titulo: string; onFechar: () => void; ocupado: boolean; children: ReactNode; gaveta?: boolean;
}) {
    const ref = useRef<HTMLDialogElement>(null);
    const tituloId = useId();
    useEffect(() => {
        const dialogo = ref.current;
        dialogo?.showModal();
        return () => dialogo?.close();
    }, []);

    return <dialog ref={ref} aria-labelledby={tituloId} onCancel={(e) => { e.preventDefault(); if (!ocupado) onFechar(); }}
        className={`${gaveta ? classeGavetaProfessor : ''} fixed inset-0 m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_1.5rem)] max-w-lg overflow-y-auto rounded-2xl border p-4 shadow-2xl backdrop:bg-black/70 sm:p-6 motion-safe:transition-[opacity,scale] motion-safe:duration-200 motion-safe:ease-out motion-safe:starting:opacity-0 motion-safe:starting:scale-95 ${
            escuro ? 'border-slate-700 bg-[#151E32] text-slate-100 [color-scheme:dark]' : 'border-slate-200 bg-white text-slate-900'
        }`}>
        {gaveta && <AlcaGavetaProfessor fechar={onFechar} ocupado={ocupado} />}
        <header className="mb-4 flex items-center gap-2.5">
            <span className="rounded-xl bg-sky-500/15 p-2.5 text-sky-600"><Ban size={20} aria-hidden="true" /></span>
            <h2 id={tituloId} className="flex-1 text-lg font-bold">{titulo}</h2>
            <button type="button" disabled={ocupado} aria-label="Fechar" onClick={onFechar}
                className={`grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl hover:bg-sky-500/10 ${movimentoBloqueio}`}><X size={20} /></button>
        </header>
        {children}
    </dialog>;
}

type SelecaoProfessor = {
    unidades: UnidadeAdmin[]; professores: ProfessorAdmin[]; unidadeInicial: number;
};
const tempos = [30, 60, 90, 120];
const horas = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const minutos = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

export function revisarHorarioBloqueio(data: string, hora: string, duracao: number | '') {
    if (!duracao || duracao < 10 || duracao > 840 || horaParaMinutos(hora) + duracao >= 1440) {
        throw new Error('Informe uma duração de 10 minutos a 14 horas, com término no mesmo dia.');
    }
    const inicio = new Date(data + 'T' + hora + ':00-03:00').getTime();
    if (!Number.isFinite(inicio)) throw new Error('Informe uma data e um horário válidos.');
    return inicio - Date.now() < 24 * 60 * 60 * 1000;
}

export async function gravarBloqueioR4({ id, professorId, motivo, descricao, data, hora, duracao, semanas }: {
    id?: number; professorId: number; motivo: string; descricao: string; data: string; hora: string;
    duracao: number | ''; semanas: number;
}) {
    const res = await fetch('/api/admin/bloqueios', {
        method: id ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, professor_id: professorId, motivo, descricao,
            data, hora_inicio: hora, duracao_minutos: duracao, recorrencia_semanas: semanas, confirmado: true }),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || 'Não foi possível salvar o bloqueio.');
    window.dispatchEvent(new Event('r4:atualizar-avisos-equipe'));
}

export default function ModalBloqueioR4({ escuro, professorIdInicial, professorNome, selecao, dataInicial,
    horaInicial = '08:00', bloqueio, gaveta, onAlternarParaAula, onFechar, onSalvo }: {
    escuro: boolean; professorIdInicial: number; professorNome?: string; selecao?: SelecaoProfessor;
    gaveta?: boolean; dataInicial: string; horaInicial?: string; bloqueio?: BloqueioAdmin; onAlternarParaAula?: () => void;
    onFechar: () => void; onSalvo: (data: string) => void | Promise<void>;
}) {
    const [professorId, setProfessorId] = useState(professorIdInicial);
    const [unidade, setUnidade] = useState(selecao?.unidadeInicial ?? 0);
    const [motivo, setMotivo] = useState(bloqueio?.motivo || 'Indisponível');
    const [descricao, setDescricao] = useState(bloqueio?.descricao ?? '');
    const [data, setData] = useState(bloqueio?.data ?? dataInicial);
    const [hora, setHora] = useState((bloqueio?.hora_inicio ?? horaInicial).slice(0, 5));
    const [duracao, setDuracao] = useState<number | ''>(bloqueio ?
        (horaParaMinutos(bloqueio.hora_fim) - horaParaMinutos(bloqueio.hora_inicio) + 1440) % 1440 : 60);
    const [semanas, setSemanas] = useState(1);
    const [confirmando, setConfirmando] = useState(false);
    const [urgente, setUrgente] = useState(false);
    const [salvando, setSalvando] = useState(false);
    const [erro, setErro] = useState('');
    const confirmacao = useRef<HTMLButtonElement>(null);
    const envio = useRef(false);
    const hoje = obterAgoraBahia().dataISO;
    const campo = `min-h-11 w-full min-w-0 rounded-xl border px-3 py-2 text-base transition-all duration-150 ease-out focus:border-sky-500 focus:ring-2 focus:ring-sky-500/30 ${
        escuro ? 'border-slate-600 bg-[#151E32]' : 'border-slate-300 bg-[#F8FAFC]'
    }`;
    const primario = escuro ? 'bg-[#38BDF8] text-[#0B0F19] hover:brightness-110 hover:shadow-md' : azul;
    const professoresDaUnidade = (id: number) => selecao?.professores.filter((p) => p.ativo &&
        (!id || p.unidade_id === id || p.unidade_id === selecao.unidades.find((u) => u.id === id)?.unidade_presencial_id)) ?? [];

    useEffect(() => { if (confirmando) confirmacao.current?.focus(); }, [confirmando]);

    function revisar(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        setErro('');
        if (!professorId && !bloqueio) { setErro('Selecione o professor.'); return; }
        try {
            setUrgente(revisarHorarioBloqueio(data, hora, duracao));
            setConfirmando(true);
        } catch (falha) {
            setErro(falha instanceof Error ? falha.message : 'Confira os dados do bloqueio.');
        }
    }

    async function salvar() {
        if (envio.current) return;
        envio.current = true;
        setSalvando(true);
        setErro('');
        try {
            await gravarBloqueioR4({ id: bloqueio?.id, professorId, motivo, descricao, data, hora, duracao, semanas });
        } catch (falha) {
            setErro(falha instanceof Error ? falha.message : 'Falha ao salvar o bloqueio.');
            envio.current = false;
            setSalvando(false);
            return;
        }
        onFechar();
        await onSalvo(data);
    }

    return <DialogoBloqueio gaveta={gaveta} escuro={escuro} titulo={bloqueio ? 'Editar Bloqueio' : 'Novo Bloqueio de Agenda'} ocupado={salvando} onFechar={onFechar}>
        {confirmando ? <section className="grid gap-4">
            <div className={`rounded-xl border p-4 text-sm leading-relaxed ${urgente
                ? escuro ? 'border-amber-400/60 bg-amber-400/15 text-amber-100' : 'border-amber-500 bg-amber-50 text-amber-950'
                : 'border-sky-500/35 bg-sky-500/10'}`}>
                {urgente && <p className="mb-2 font-bold">O início escolhido está a menos de 24 horas.</p>}
                <p><strong>Atenção:</strong> os bloqueios devem ser realizados com pelo menos 24 horas de antecedência para que os atendentes não encontrem problemas com os agendamentos. Deseja confirmar mesmo {bloqueio ? 'a alteração deste bloqueio?' : 'a criação deste bloqueio?'}</p>
            </div>
            {erro && <p role="alert" className="text-sm text-rose-500">{erro}</p>}
            <div className="grid grid-cols-[auto_1fr] gap-2">
                <button ref={confirmacao} type="button" className={botao + ' ' + secundaria} disabled={salvando}
                    onClick={() => { setConfirmando(false); setErro(''); }}>Voltar</button>
                <button type="button" className={botao + ' ' + primario} disabled={salvando}
                    onClick={() => void salvar()}>{salvando ? 'Salvando…' : 'Sim, confirmar bloqueio'}</button>
            </div>
        </section> : <form onSubmit={revisar} className="grid gap-4">
            {onAlternarParaAula && <button type="button" onClick={onAlternarParaAula}
                className={botao + ' ' + secundaria}>Trocar para Agendar aula</button>}
            {selecao ? <div className="grid grid-cols-2 gap-2">
                <label className="grid min-w-0 gap-1 text-sm font-medium">Unidade
                    <select className={campo} value={unidade} onChange={(e) => {
                        const id = Number(e.target.value);
                        setUnidade(id);
                        setProfessorId(professoresDaUnidade(id)[0]?.id ?? 0);
                    }}>
                        <option value={0}>Todas</option>
                        {selecao.unidades.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
                    </select>
                </label>
                <label className="grid min-w-0 gap-1 text-sm font-medium">Professor(a)
                    <select className={campo} value={professorId} onChange={(e) => setProfessorId(Number(e.target.value))} required>
                        <option value={0} disabled>Selecione</option>
                        {professoresDaUnidade(unidade).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
                    </select>
                </label>
            </div> : <p className="w-fit rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-1 text-sm font-medium">{professorNome}</p>}
            <label className="grid gap-1 text-sm font-medium">Título do Bloqueio
                <input required className={campo} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Indisponível" />
            </label>
            <label className="grid gap-1 text-sm font-medium">Descrição (opcional)
                <textarea className={campo} rows={2} value={descricao} onChange={(e) => setDescricao(e.target.value)} />
            </label>
            <label className="grid min-w-0 gap-1 text-sm font-medium">Data de início
                <input type="date" required className={campo} value={data} onChange={(e) => setData(e.target.value)}
                    min={!bloqueio && !selecao ? hoje : undefined} />
            </label>
            <fieldset className="min-w-0">
                <legend className="mb-1 text-sm font-medium">Horário de início</legend>
                <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
                    <select aria-label="Hora de início" className={campo} value={hora.slice(0, 2)}
                        onChange={(e) => setHora(e.target.value + hora.slice(2))}>
                        {horas.map((h) => <option key={h}>{h}</option>)}
                    </select>
                    <span aria-hidden="true">:</span>
                    <select aria-label="Minuto de início" className={campo} value={hora.slice(3, 5)}
                        onChange={(e) => setHora(hora.slice(0, 3) + e.target.value)}>
                        {minutos.map((m) => <option key={m}>{m}</option>)}
                    </select>
                </div>
            </fieldset>
            <fieldset>
                <legend className="mb-1 text-sm font-medium">Duração</legend>
                <div className="mb-2 grid grid-cols-4 gap-1.5">
                    {tempos.map((tempo, i) => <button type="button" key={tempo} aria-pressed={duracao === tempo} onClick={() => setDuracao(tempo)}
                        className={botao + ' ' + secundaria + ' aria-pressed:border-sky-500 aria-pressed:bg-sky-500/15'}>{['30m', '1h', '1h30', '2h'][i]}</button>)}
                </div>
                <label className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 text-sm">
                    <input aria-label="Duração em minutos" type="number" inputMode="numeric" min={10} max={840} required
                        className={campo} value={duracao} onChange={(e) => setDuracao(e.target.value === '' ? '' : Number(e.target.value))} />
                    <output className="rounded-xl bg-sky-500/10 px-2.5 py-2 font-semibold">{duracao ? formatarDuracaoLabel(duracao) : 'minutos'}</output>
                </label>
            </fieldset>
            <label className="grid gap-1 text-sm font-medium">Recorrência
                {bloqueio ? <span className="rounded-xl border border-slate-500/35 p-2.5">
                    {bloqueio.recorrencia_semanas && bloqueio.recorrencia_semanas > 1
                        ? 'Semanal · edição apenas desta ocorrência' : 'Ocorrência única'}
                </span> : <select className={campo} value={semanas} onChange={(e) => setSemanas(Number(e.target.value))}>
                    {[1, 2, 4, 8].map((n) => <option key={n} value={n}>{n === 1 ? 'Não se repete' : `Semanalmente por ${n} semanas`}</option>)}
                </select>}
            </label>
            {erro && <p role="alert" className="text-sm text-rose-500">{erro}</p>}
            <div className="grid grid-cols-[auto_1fr] gap-2">
                <button type="button" className={botao + ' ' + secundaria} onClick={onFechar}>Cancelar</button>
                <button type="submit" className={botao + ' ' + primario}>Salvar Bloqueio</button>
            </div>
        </form>}
    </DialogoBloqueio>;
}

export function ExcluirBloqueioR4({ gaveta, bloqueio, escuro, onFechar, onExcluido }: {
    gaveta?: boolean; bloqueio: BloqueioAdmin; escuro: boolean; onFechar: () => void; onExcluido: () => void | Promise<void>;
}) {
    const [ocupado, setOcupado] = useState(false);
    const [erro, setErro] = useState('');
    const envio = useRef(false);
    async function excluir() {
        if (envio.current) return;
        envio.current = true;
        setErro('');
        setOcupado(true);
        try {
            const res = await fetch('/api/admin/bloqueios?id=' + bloqueio.id, { method: 'DELETE' });
            if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || 'Não foi possível excluir o bloqueio.');
        } catch (falha) {
            setErro(falha instanceof Error ? falha.message : 'Falha ao excluir o bloqueio.');
            envio.current = false;
            setOcupado(false);
            return;
        }
        onFechar();
        await onExcluido();
    }
    return <DialogoBloqueio gaveta={gaveta} escuro={escuro} titulo="Excluir bloqueio?" ocupado={ocupado} onFechar={onFechar}>
        <p className="mb-4 text-sm">O bloqueio <strong>{bloqueio.motivo || 'Indisponível'}</strong> será removido desta data.</p>
        {erro && <p className="mb-3 text-sm text-rose-500" role="alert">{erro}</p>}
        <div className="grid grid-cols-2 gap-2">
            <button type="button" className={botao + ' ' + secundaria} disabled={ocupado} onClick={onFechar}>Voltar</button>
            <button type="button" className={botao + ' bg-rose-700 text-white hover:brightness-110 hover:shadow-md'}
                disabled={ocupado} onClick={() => void excluir()}>{ocupado ? 'Excluindo…' : 'Excluir bloqueio'}</button>
        </div>
    </DialogoBloqueio>;
}
