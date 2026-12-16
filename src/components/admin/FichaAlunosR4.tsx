'use client';

import { eventoPacotesR4 } from '@/lib/pacotesSaldo';
import { PilulaSaldoPacote } from './SaldoPacoteR4';
import { InlineLoadingState, useModuleEntryLoading } from '@/components/ui/ModuleLoadingState';
import { useTituloAbaR4 } from '@/lib/use-titulo-aba-r4';
import { materiaAposentada } from '@/lib/materia-aula';

import { corAgendaAluno } from '@/lib/cor-agenda-aluno';
import { useLayoutR4 } from './EditorLayoutR4';
import { TextoLayoutR4 } from './ConteudoLayoutR4';
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Info, Pencil, Star, Copy, KeyRound, Trash2, UserPlus, X, ArrowLeft, ArrowUpRight, Building2, Cake, CalendarDays, Check, ChevronRight, Clock3, ClipboardList, Contact, GraduationCap, Mail, Phone, UserRound, UserRoundX } from 'lucide-react';
import { formatarTelefone, normalizarTelefone, SERIES_ESCOLARES } from '@/lib/cliente-helpers';
import { obterMetaStatusR4 } from '@/lib/agenda-status-r4';
import { adicionarDiasISO, obterAgoraBahia } from '@/lib/horarios-reforco';
import { comprimirImagemAvatar, formatarDataBR, obterIniciais } from './types';
import ListaAlunosR4, { hojeLocal, idadeExibida, nomeParaExibicao, type Aluno } from './ListaAlunosR4';
import { lerEvolucao, montarEvolucao, TOPICOS_EVOLUCAO } from '@/lib/evolucao-modelo';
import NovoAlunoR4 from './NovoAlunoR4';
import ModalDetalhesAulaR4 from './ModalDetalhesAulaR4';
import type { AgendamentoAdmin } from './types';
import type { ComponentProps } from 'react';

type ContextoModalAgenda = Pick<ComponentProps<typeof ModalDetalhesAulaR4>, 'roleUsuario' | 'unidades' | 'professores' | 'alunos' | 'escuro'>;

import css from './FichaAlunosR4.module.css';

type Contato = { id: number; endereco?: string; nome: string; parentesco: string; telefone: string; email: string; cpf: string; observacoes: string };
type Ficha = Aluno & { responsavel_observacoes?: string; unidade_preferencial_id?: number; cadastro?: string; responsavel_cpf?: string; responsavel_parentesco?: string; foto_ficha: string; cpf: string; sexo: string; email: string; endereco: string; plano: string; orientacoes: string };
type Aula = { id: number; data: string; inicio: string; fim: string; materia: string; professor: string; unidade: string; status: string; feedback: string | null; observacoes?: string; professor_foto?: string };
type Base = { alunos: Aluno[]; colegios?: string[]; podeEditar: boolean; podeCriar: boolean; podeAdministrar: boolean };
const secoes = [
    { id: 'perfil', nome: 'Perfil', descricao: 'Dados pessoais e escolares', Icone: UserRound },
    { id: 'contatos', nome: 'Responsável', descricao: 'Responsável e acesso ao portal', Icone: Contact },
    { id: 'calendario', nome: 'Calendário', descricao: 'Aulas do aluno', Icone: CalendarDays },
    { id: 'controle', nome: 'Controle', descricao: 'Feedbacks e orientações', Icone: ClipboardList },
    { id: 'historico', nome: 'Histórico', descricao: 'Alterações no perfil e nos agendamentos', Icone: ClipboardList },
    { id: 'situacao', nome: 'Situação', descricao: 'Inativar ou reativar', Icone: UserRoundX },
];
const caminho = (id?: number, secao?: string) => '/admin/alunos' + (id ? '?aluno=' + id + (secao ? '&secao=' + secao : '') : '');
const limpar = (v: string) => (v || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase().replace(/\s+/g,' ');

async function ler<T>(url: string, opcoes?: RequestInit): Promise<T> {
    const res = await fetch(url, { cache: 'no-store', ...opcoes });
    const dados = await res.json();
    if (!res.ok) throw new Error(dados.error || 'Não foi possível concluir a operação.');
    return dados;
}

function useConsulta<T>(url: string, revisao: number) {
    const chave = url + '#' + revisao;
    const [resultado, setResultado] = useState<{ chave: string; dados?: T; erro?: string }>();
    useEffect(() => {
        if (!url) return;
        const pedido = new AbortController();
        ler<T>(url, { signal: pedido.signal }).then((dados) => {
            if (!pedido.signal.aborted) setResultado({ chave, dados });
        }).catch((e: Error) => {
            if (!pedido.signal.aborted) setResultado({ chave, erro: e.message });
        });
        return () => pedido.abort();
    }, [url, chave]);
    return resultado?.chave === chave ? resultado : undefined;
}

function salvar(dados: object) {
    return ler<{ id?: number; existente?: boolean }>('/api/admin/ficha-aluno', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dados),
    });
}


function Campo({ nome, name, valor, tipo = 'text', bloqueado = false }: { nome: string; name: string; valor?: string | null; tipo?: string; bloqueado?: boolean }) {
    return <label>{nome}<input type={tipo} name={name} defaultValue={valor || ''} disabled={bloqueado} maxLength={254} required={name === 'nome_aluno'} /></label>;
}

function DadosEscolares({ aluno, bloqueado }: { aluno?: Aluno; bloqueado?: boolean }) {
    const [previaCor, setPreviaCor] = useState<string>();
    const cor = previaCor ?? corAgendaAluno(aluno?.cor_agenda);
    return <>
        <Campo nome="Nome completo" name="nome_aluno" valor={aluno?.nome_aluno} bloqueado={bloqueado} />
        <Campo nome="Colégio" name="colegio_nome" valor={aluno?.colegio_nome} bloqueado={bloqueado} />
        <label>Série<input name="serie" list="series-ficha-r4" defaultValue={aluno?.serie || ''} disabled={bloqueado} /></label>
        {aluno && <div className={css.linhaCor}>
            <label htmlFor="cor-agenda-aluno">Cor na agenda</label>
            <div className="flex flex-wrap items-center gap-3">
                <span className="rounded border border-[var(--linha)] p-0.5" aria-hidden="true">
                    <span className="block size-6 rounded-sm" style={{ backgroundColor: cor }} />
                </span>
                <label className="relative block h-7 w-16 rounded focus-within:ring-2 focus-within:ring-sky-500 focus-within:ring-offset-2 motion-safe:transition-shadow duration-150 hover:shadow-md"
                    style={{ backgroundColor: cor }}>
                    <input id="cor-agenda-aluno" type="color" name="cor_agenda"
                        aria-label="Cor na agenda" value={cor} onChange={e => setPreviaCor(e.target.value.toUpperCase())}
                        disabled={bloqueado} className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-default" />
                </label>
                <span className="text-xs text-[var(--muted)]">{cor}</span>
            </div>
        </div>}
        <datalist id="series-ficha-r4">{SERIES_ESCOLARES.map((serie) => <option key={serie} value={serie} />)}</datalist>
    </>;
}

const parentescos = ['Mãe', 'Pai', 'Madrasta', 'Padrasto', 'Avó', 'Avô', 'Tia', 'Tio', 'Irmã', 'Irmão',
    'Cuidador(a)', 'Professor(a)', 'Coordenador(a)', 'Responsável legal', 'Outro'];

const modalResponsavel = 'm-auto max-h-[90dvh] w-[92vw] rounded-2xl border border-[var(--linha)] bg-[var(--superficie)] p-5 text-[var(--texto)] shadow-2xl motion-safe:transition-all motion-safe:duration-300 motion-safe:starting:opacity-0 motion-safe:starting:scale-95 backdrop:bg-slate-950/55 backdrop:backdrop-blur-sm';
const botaoModal = 'rounded-full! px-5! py-2.5! text-sm font-medium transition-all duration-150 ease-out hover:brightness-110 motion-safe:active:scale-[0.98]';

function Parentesco({ name, valor, bloqueado }: { name: string; valor?: string | null; bloqueado?: boolean }) {
    return <label>Parentesco<select name={name} defaultValue={valor || ''} disabled={bloqueado}
        className="transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-sky-500/30">
        <option value="">Selecione o título</option>
        {valor && !parentescos.includes(valor) && <option>{valor}</option>}
        {parentescos.map(item => <option key={item}>{item}</option>)}
    </select></label>;
}

function Formulario({ acao, id, children, atualizado, texto = 'Salvar', voltar, lateral, cancelar }: {
    acao: string; id?: number; children: ReactNode; atualizado: (id?: number) => void; texto?: string; voltar?: string; lateral?: ReactNode; cancelar?: () => void;
}) {
    const [ocupado, setOcupado] = useState(false);
    const [erro, setErro] = useState('');
    async function enviar(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        const campos = Object.fromEntries(new FormData(e.currentTarget));
        setOcupado(true); setErro('');
        try {
            const foto = campos.foto;
            delete campos.foto;
            if (foto instanceof File && foto.size) {
                if (!['image/jpeg','image/png','image/webp'].includes(foto.type) || foto.size > 5_000_000) {
                    throw new Error('Use uma imagem JPEG, PNG ou WebP de até 5 MB.');
                }
                campos.foto_ficha = await comprimirImagemAvatar(foto);
            }
            atualizado((await salvar({ ...campos, id, acao })).id);
        }
        catch (e) { setErro((e as Error).message); }
        finally { setOcupado(false); }
    }
    return <form className={voltar ? "flex flex-col items-start gap-5 lg:flex-row" : css.formulario} onSubmit={enviar}><div className={voltar ? css.formulario + " " + css.formularioHorizontal : css.formulario}>{children}</div>
        <div className={voltar ? "flex w-full gap-3 lg:w-32 lg:shrink-0 lg:flex-col" : cancelar ? "flex flex-wrap items-center justify-end gap-3" : "grid content-start gap-2"}>
            {cancelar && <button type="button" className={botaoModal} disabled={ocupado} onClick={cancelar}>Cancelar</button>}
            {voltar && <Link href={voltar} className={css.acaoLateral + ' transition-all duration-200 motion-safe:hover:-translate-y-0.5 hover:shadow-md hover:border-sky-500/40 active:scale-[0.98]'}>
                <span className="grid size-7 place-items-center rounded-full bg-amber-400 text-slate-900"><ArrowLeft size={15} aria-hidden="true" /></span>
                <strong>VOLTAR</strong><small>Cancelar edição e voltar ao menu.</small>
            </Link>}
        {texto && <button className={voltar ? css.acaoLateral + ' transition-all duration-150 ease-out hover:brightness-110 hover:shadow-md active:scale-[0.98]' : cancelar ? 'r4-acao ' + botaoModal : 'r4-acao transition-all duration-150 ease-out hover:brightness-110 hover:shadow-md active:scale-[0.98]'} disabled={ocupado}>
                {voltar && <span className="grid size-7 place-items-center rounded-full bg-emerald-600 text-white"><Check size={15} aria-hidden="true" /></span>}
                <strong>{ocupado ? 'Salvando…' : texto}</strong>
                {voltar && <small>Salvar alterações e voltar ao menu.</small>}
            </button>}
            {lateral}
        </div>
        {erro && <p role="alert">{erro}</p>}
    </form>;
}

function Calendario({ id, controle, ficha, contextoAgenda, atualizarPainel }: {
    id: number; controle: boolean; ficha: Ficha; contextoAgenda: ContextoModalAgenda; atualizarPainel: () => Promise<void>;
}) {
    const hoje = obterAgoraBahia().dataISO;
    const [data, setData] = useState(hoje);
    const [detalheAula, abrirAula] = useState<Aula>();
    const [visao, setVisao] = useState('semana');
    const [de, setDe] = useState(adicionarDiasISO(hoje,-30));
    const [ate, setAte] = useState(hoje);
    const [status, setStatus] = useState('');
    const [feedback, setFeedback] = useState('');
    const [materia, setMateria] = useState('');
    const [revisao, setRevisao] = useState(0);
    const mes = data.slice(0,7) + '-01';
    const semana = adicionarDiasISO(data, -new Date(data + 'T12:00:00Z').getUTCDay());
    const fimMes = new Date(Date.UTC(Number(data.slice(0,4)), Number(data.slice(5,7)), 0)).toISOString().slice(0,10);
    const inicio = controle ? de : visao === 'dia' ? data : visao === 'semana' ? semana : mes;
    const fim = controle ? ate : visao === 'dia' ? data : visao === 'semana' ? adicionarDiasISO(semana,6) : fimMes;
    const retorno = useConsulta<{ aulas: Aula[] }>(inicio && fim ? '/api/admin/ficha-aluno?id=' + id + '&inicio=' + inicio + '&fim=' + fim : '', revisao);
    const consultaDetalhe = useConsulta<{ aula: Omit<AgendamentoAdmin, 'id' | 'horario'> }>(
        controle && detalheAula ? '/api/admin/agendamentos?id=' + detalheAula.id : '', 0);
    const detalhes = consultaDetalhe?.dados?.aula;
    const aulaModal = useMemo(() => detalhes && detalheAula
        ? { ...detalhes, id: detalheAula.id, horario: detalhes.hora_inicio }
        : null, [detalhes, detalheAula]);
    const aulas = retorno?.dados?.aulas || [];
    const filtradas = aulas.filter((aula) => {
        const actual = obterMetaStatusR4(aula.status).valor;
        return (!status || status === actual) && (!materia || aula.materia === materia) &&
            (!feedback || Boolean(aula.feedback?.trim()) === (feedback === 'sim'));
    });
    const dias = visao === 'mes'
        ? Array.from({ length: Number(fimMes.slice(-2)) }, (_, i) => adicionarDiasISO(mes,i))
        : Array.from({ length: visao === 'semana' ? 7 : 1 }, (_, i) => adicionarDiasISO(inicio,i));
    const statusDisponiveis = [...new Set(aulas.map((aula) => obterMetaStatusR4(aula.status).valor))];

    function mover(passo: number) {
        if (visao === 'dia' || visao === 'semana') {
            const novo = adicionarDiasISO(data, passo * (visao === 'dia' ? 1 : 7));
            if (/^20/.test(novo)) setData(novo);
            return;
        }
        const valor = new Date(mes + 'T12:00:00Z');
        valor.setUTCMonth(valor.getUTCMonth() + passo);
        if (valor.getUTCFullYear() >= 2000 && valor.getUTCFullYear() <= 2099) setData(valor.toISOString().slice(0,10));
    }
    function aulaLinha(aula: Aula) {
        return <button type="button" className={css.aula + ' my-2 grid w-full gap-3 rounded-xl border p-3 text-left transition-all duration-200 hover:border-sky-500/40 hover:shadow-md active:scale-[0.98] md:grid-cols-[minmax(12rem,1fr)_2fr]'}
            key={aula.id} onClick={() => abrirAula(aula)}>
            <span className="flex items-start gap-3"><AvatarProfessor aula={aula} />
                <span><strong className="block">{aula.materia}</strong><span className="block text-sm">{aula.professor}</span>
                    <span className="block text-xs">{formatarDataBR(aula.data)} · {aula.inicio} – {aula.fim}</span>
                    <span className="block text-xs">Status: {obterMetaStatusR4(aula.status).rotulo}</span></span>
            </span>
        </button>;
    }
    return <section className={css.painel}>
        {detalheAula && (controle ? aulaModal ? <ModalDetalhesAulaR4
            {...contextoAgenda} origemControle
            aula={aulaModal}
            onFecharAction={() => abrirAula(undefined)}
            onAtualizadoAction={async () => {
                setRevisao(r => r + 1);
                await atualizarPainel();
            }} /> : <div role={consultaDetalhe?.erro ? 'alert' : 'status'} className="flex items-center gap-3">
                <p>{consultaDetalhe?.erro || 'Carregando detalhes do agendamento…'}</p>
                <button type="button" onClick={() => abrirAula(undefined)}>Fechar</button>
            </div> : <DetalheDaFicha key={detalheAula.id} aula={detalheAula} ficha={ficha}
                fechar={() => abrirAula(undefined)} atualizar={() => setRevisao(r => r + 1)} />)}
        <h2>{controle ? 'Controle pedagógico' : 'Calendário de aulas'}</h2>
        {controle ? <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 [&_label]:grid [&_label]:min-w-0 [&_label]:gap-1 [&_label]:text-sm [&_input]:w-full [&_select]:w-full">
                <label>De<input type="date" value={de} onChange={(e) => setDe(e.target.value)} /></label>
                <label>Até<input type="date" value={ate} onChange={(e) => setAte(e.target.value)} /></label>
                <label>Matéria<select value={materia} onChange={(e) => setMateria(e.target.value)}><option value="">Todas</option>
                    {[...new Set(aulas.map((a) => a.materia))].filter((item) => !materiaAposentada(item)).map((item) => <option key={item}>{item}</option>)}
                </select></label>
                <label>Status<select value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Todos</option>
                    {statusDisponiveis.map((item) => <option key={item} value={item}>{obterMetaStatusR4(item).rotulo}</option>)}
                </select></label>
                <label>Feedback<select value={feedback} onChange={(e) => setFeedback(e.target.value)}><option value="">Todos</option><option value="sim">Com feedback</option><option value="nao">Sem feedback</option></select></label>
            </div>
            <div className={css.numeros}><span className="rounded-xl bg-sky-500/10"><strong>{filtradas.filter(a => ["agendado", "confirmado", "reservado", "pendente"].includes(obterMetaStatusR4(a.status).valor)).length}</strong> Aulas agendadas</span><span className="rounded-xl bg-emerald-500/10"><strong>{filtradas.filter((a) => obterMetaStatusR4(a.status).valor === 'realizado').length}</strong> Aulas realizadas</span><span className="rounded-xl bg-rose-500/10"><strong>{filtradas.filter((a) => /^(cancelado|desmarcado)/.test(obterMetaStatusR4(a.status).valor)).length}</strong> Aulas desmarcadas</span></div>
        </> : <div className={css.acoes}>
            <button type="button" onClick={() => mover(-1)} aria-label="Período anterior">←</button>
            <input type="date" aria-label="Data do calendário" value={data} onChange={(e) => /^20\d{2}-\d{2}-\d{2}$/.test(e.target.value) && setData(e.target.value)} />
            <button type="button" onClick={() => mover(1)} aria-label="Próximo período">→</button>
            <button type="button" onClick={() => setData(hoje)}>Hoje</button>
            <span className="text-sm">{formatarDataBR(inicio)}{inicio !== fim && " – " + formatarDataBR(fim)}</span><select className="ml-auto" aria-label="Visualização" value={visao} onChange={(e) => setVisao(e.target.value)}><option value="dia">Calendário diário</option><option value="semana">Calendário semanal</option><option value="mes">Calendário mensal</option><option value="lista">Lista do mês</option></select>
        </div>}
        {!inicio || !fim ? <p>Selecione o período.</p> : !retorno ? <InlineLoadingState title="Carregando aulas…" /> : retorno.erro ?
            <p role="alert">{retorno.erro} <button type="button" onClick={() => setRevisao(revisao + 1)}>Atualizar</button></p> :
            controle ? <section aria-labelledby="historico-feedbacks" className="mt-2 grid gap-3">
                <h3 id="historico-feedbacks">Histórico de feedbacks</h3>
                {filtradas.length ? <ol className="relative grid gap-3 pl-12 before:absolute before:bottom-0 before:left-5 before:top-5 before:w-px before:bg-[var(--linha)]">
                    {[...filtradas].sort((a, b) => b.data.localeCompare(a.data) || (b.inicio ?? '').localeCompare(a.inicio ?? '') || b.id - a.id)
                        .map(aula => <RegistroFeedback key={aula.id} aula={aula} abrir={() => abrirAula(aula)} />)}
                </ol> : <p>Nenhuma aula neste período.</p>}
            </section> :
            visao === 'lista' ? (filtradas.length ? <div>{[...filtradas].reverse().map(aulaLinha)}</div> : <p>Nenhuma aula neste período.</p>) :
            visao === 'dia' || visao === 'semana' ? <GradeHoraria dias={dias} hoje={hoje} aulas={aulas} abrir={abrirAula} cor={ficha.cor_agenda} /> :
            <div className={css.calendario} data-dia={false}>
                {visao === 'mes' && Array.from({ length: new Date(mes + 'T12:00:00Z').getUTCDay() }, (_, indice) => <div key={'vazio' + indice} />)}
                {dias.map((dia) => <section key={dia}><h3>{new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'UTC' }).format(new Date(dia + 'T12:00:00Z'))} · {formatarDataBR(dia).slice(0,5)}</h3>
                    {aulas.filter((a) => a.data === dia).map(aulaLinha)}
                </section>)}
            </div>}
    </section>;
}

function AvatarProfessor({ aula }: { aula: Aula }) {
    return <span className={css.avatar} aria-hidden="true">{aula.professor_foto ?
        // eslint-disable-next-line @next/next/no-img-element
        <img src={aula.professor_foto} alt="" /> : obterIniciais(aula.professor || 'Professor')}</span>;
}

const dataFeedback = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'short', day: '2-digit', month: 'short', year: '2-digit', timeZone: 'UTC',
});

function RegistroFeedback({ aula, abrir }: { aula: Aula; abrir: () => void }) {
    const [copia, setCopia] = useState<'pronta' | 'copiada' | 'erro'>('pronta');
    const meta = obterMetaStatusR4(aula.status);
    const barra = meta.valor === 'realizado' ? 'border-l-emerald-500'
        : meta.valor === 'confirmado' ? 'border-l-sky-500'
        : /^(desmarcado|cancelado)/.test(meta.valor) ? 'border-l-rose-500' : 'border-l-slate-500';
    const texto = aula.feedback?.trim();
    const topicos = texto ? lerEvolucao(texto) : [];
    const estruturado = Boolean(texto && topicos[0] !== texto);
    const rotulos = ['🖼️ Conteúdo Trabalhado', '✅ Desempenho', '🎯 Pontos de Atenção', '📌 Recomendação', '📎 Entrega de Material'];

    return <li className={'relative isolate grid cursor-pointer rounded-xl border border-[var(--linha)] border-l-4 bg-[var(--superficie)] transition-shadow duration-200 hover:shadow-md focus-within:shadow-md md:grid-cols-[38%_minmax(0,1fr)] ' + barra}
        onClick={abrir}>
        <span className="absolute -left-[3.25rem] top-2 isolate rounded-full bg-[var(--superficie)] ring-2 ring-[var(--superficie)]">
            <AvatarProfessor aula={aula} />
        </span>
        <button type="button" onClick={evento => { evento.stopPropagation(); abrir(); }}
            aria-label={'Abrir detalhes de ' + aula.materia + ', ' + formatarDataBR(aula.data)}
            className="absolute inset-0 z-10 rounded-xl border-0! bg-transparent! p-0! focus-visible:ring-2 focus-visible:ring-sky-500" />
        <div className="grid content-start gap-1.5 px-4 py-3">
            <div className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--muted)]">
                <time dateTime={aula.data} className="inline-flex items-center gap-1.5"><CalendarDays size={13} aria-hidden="true" />
                    {dataFeedback.format(new Date(aula.data + 'T12:00:00Z'))}</time>
                <span className="inline-flex items-center gap-1.5"><Clock3 size={13} aria-hidden="true" />{aula.inicio} ~ {aula.fim}</span>
            </div>
            <strong className="text-sm">{aula.materia}</strong>
            <span className="text-sm font-medium text-[var(--acento)]">{aula.professor}</span>
            <span className="text-xs text-[var(--muted)]"><strong>Status:</strong> {meta.rotulo}</span>
        </div>
        <div className="min-w-0 border-t border-[var(--linha)] md:border-l md:border-t-0">
            <div className="flex min-h-10 items-center justify-between border-b border-[var(--linha)] px-4">
                <strong className="text-sm">Feedback</strong>
                {texto && <button type="button" className="relative z-20 rounded-lg! p-1.5! text-[var(--acento)] transition-colors duration-150 hover:bg-sky-500/10 motion-safe:active:scale-[0.98]"
                    aria-label={copia === 'copiada' ? 'Feedback copiado' : 'Copiar feedback'} title="Copiar feedback"
                    onClick={async evento => {
                        evento.stopPropagation();
                        try {
                            await navigator.clipboard.writeText(aula.feedback ?? '');
                            setCopia('copiada');
                        } catch { setCopia('erro'); }
                    }}>{copia === 'copiada' ? <Check size={15} /> : <Copy size={15} />}</button>}
            </div>
            <div className="space-y-2 break-words px-4 py-3 text-sm">
                {!texto ? <p>Sem feedback cadastrado.</p> : estruturado
                    ? topicos.map((valor, indice) => valor.trim() && <p key={rotulos[indice]} className="whitespace-pre-wrap">
                        <strong>{rotulos[indice]}:</strong> {valor}
                    </p>)
                    : <p className="whitespace-pre-wrap">{texto}</p>}
                {copia === 'copiada' && <span role="status" className="sr-only">Feedback copiado.</span>}
                {copia === 'erro' && <p role="status">Não foi possível copiar o feedback.</p>}
            </div>
        </div>
    </li>;
}

function DetalheDaFicha({ aula, ficha, fechar, atualizar }: {
    aula: Aula; ficha: Ficha; fechar: () => void; atualizar: () => void;
}) {
    const [modo, editar] = useState<'agenda' | 'feedback'>();
    const [ocupado, ocupar] = useState(false);
    const [erro, definirErro] = useState('');
    async function gravar(evento: FormEvent<HTMLFormElement>) {
        evento.preventDefault();
        if (ocupado) return;
        const campos = new FormData(evento.currentTarget);
        const dados = modo === 'feedback'
            ? { feedback_professor: montarEvolucao(TOPICOS_EVOLUCAO.map((_, i) => String(campos.get('topico' + i) ?? ''))) }
            : Object.fromEntries(campos);
        ocupar(true);
        definirErro('');
        try {
            await ler('/api/admin/agendamentos?id=' + aula.id, {
                method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dados),
            });
            atualizar();
            fechar();
        } catch (falha) { definirErro(falha instanceof Error ? falha.message : 'Não foi possível salvar a aula.'); }
        finally { ocupar(false); }
    }

    return <dialog ref={el => { if (el && !el.open) el.showModal(); }} aria-labelledby="detalhes-aula-ficha"
        onCancel={e => { e.preventDefault(); if (!ocupado) fechar(); }}
        className="font-sans antialiased m-auto max-h-[90dvh] w-[min(92vw,32rem)] rounded-2xl border border-[var(--linha)] bg-white p-6 text-slate-900 shadow-2xl transition-all duration-150 ease-out starting:scale-95 starting:opacity-0 motion-reduce:transition-none backdrop:bg-slate-950/60 [.r4-admin[data-tema=escuro]_&]:bg-[#151E32] [.r4-admin[data-tema=escuro]_&]:text-slate-100">
        <header className="flex items-center gap-3 border-b border-[var(--linha)] pb-4">
            <span className={css.avatar} aria-hidden="true">{ficha.foto_ficha ?
                // eslint-disable-next-line @next/next/no-img-element
                <img src={ficha.foto_ficha} alt="" /> : obterIniciais(ficha.nome_aluno)}</span>
            <div className="min-w-0">
                <h3 id="detalhes-aula-ficha" className="text-lg font-semibold">{ficha.nome_aluno}</h3>
                <p className="text-sm">{[ficha.serie, ficha.colegio_nome].filter(Boolean).join(' · ')}</p>
            </div>
        </header>
        <div className="mt-4 overflow-hidden rounded-xl border border-[var(--linha)]">
            <div className="flex flex-wrap items-center gap-3 border-b border-[var(--linha)] p-3">
                <AvatarProfessor aula={aula} />
                <div><small className="block text-[var(--muted)]">Professor</small><strong>{aula.professor}</strong></div>
                <span className="ml-auto rounded-full bg-sky-500/15 px-3 py-1 text-xs text-[var(--acento)]">• {obterMetaStatusR4(aula.status).rotulo}</span>
            </div>
            <dl className="grid grid-cols-2 gap-px bg-[var(--linha)]">{[
                { rotulo: 'Data', valor: formatarDataBR(aula.data), Icone: CalendarDays },
                { rotulo: 'Horário', valor: aula.inicio + ' – ' + aula.fim, Icone: Clock3 },
                { rotulo: 'Matéria', valor: aula.materia, Icone: GraduationCap },
                { rotulo: 'Unidade', valor: aula.unidade, Icone: Building2 },
            ].map(({ rotulo, valor, Icone }) => <div key={rotulo} className="flex min-w-0 items-center gap-2 bg-[var(--superficie)] p-3">
                <Icone size={17} className="shrink-0 text-[var(--acento)]" aria-hidden="true" />
                <div className="min-w-0 break-words"><dt className="text-[11px] uppercase text-[var(--muted)]">{rotulo}</dt>
                    <dd className="text-sm font-medium">{valor}</dd></div>
            </div>)}</dl>
        </div>
        <div className={css.observacoes}><h4 className="font-semibold">Observações</h4><p className="whitespace-pre-wrap text-sm">{aula.observacoes || 'Sem observações.'}</p></div>
        <div className="my-4 flex flex-wrap gap-2">
            <button type="button" disabled={ocupado} className="rounded-lg border p-2 transition-all duration-150 ease-out hover:border-sky-500/40 active:scale-[0.98]" onClick={() => editar('agenda')}>Editar agendamento</button>
            <button type="button" disabled={ocupado} className="r4-acao rounded-lg p-2 transition-all duration-150 ease-out hover:brightness-110 hover:shadow-md active:scale-[0.98]" onClick={() => editar('feedback')}>Ver / Editar feedback</button>
            <button type="button" disabled={ocupado} className="rounded-lg border p-2" onClick={fechar}>Fechar</button>
        </div>
        {modo && <form key={modo} onSubmit={gravar} className={css.formulario}>
            {modo === 'agenda' ? <>
                <Campo nome="Data" name="data" tipo="date" valor={aula.data} />
                <label>Horário<input required name="hora_inicio" type="time" defaultValue={aula.inicio} /></label>
                <label>Observações<textarea name="observacoes" maxLength={10000} defaultValue={aula.observacoes} /></label>
            </> : lerEvolucao(aula.feedback || '').map((valor, indice) =>
                <label key={TOPICOS_EVOLUCAO[indice]}>{TOPICOS_EVOLUCAO[indice]}
                    <textarea name={'topico' + indice} defaultValue={valor} maxLength={1800} /></label>)}
            <button type="submit" disabled={ocupado} className="r4-acao rounded-lg p-2">{ocupado ? 'Salvando…' : 'Salvar alterações'}</button>
        </form>}
        {erro && <p role="alert" className="mt-2 text-sm">{erro}</p>}
    </dialog>;
}
function GradeHoraria({ dias, hoje, aulas, abrir, cor }: {
    dias: string[]; hoje: string; aulas: Aula[]; abrir: (aula: Aula) => void; cor?: string | null;
}) {
    const horas = Array.from({ length: 14 }, (_, indice) => indice + 8);
    const minutos = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5));
    const inicioGrade = 480;
    const fimGrade = 1320;
    const corValida = corAgendaAluno(cor);
    return <div className="overflow-x-auto rounded-xl border border-[var(--linha)]">
        <div className="grid" style={{ minWidth: dias.length * 124 + 64, gridTemplateColumns: '64px repeat(' + dias.length + ', minmax(0,1fr))' }}>
            <div aria-hidden="true" />
            {dias.map(dia => <h3 key={dia} className={css.diaTitulo} aria-current={dia === hoje ? 'date' : undefined}>
                {new Date(dia + 'T12:00:00Z').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'UTC' })}
            </h3>)}
            <div>{horas.map(hora => <div className={css.horaGrade + " h-14 px-2 pt-1 tabular-nums"} key={hora}>{String(hora).padStart(2, '0')}:00</div>)}</div>
            {dias.map(dia => <div key={dia} className={css.diaGrade} data-hoje={dia === hoje}>
                {horas.map(hora => <div className={css.horaGrade + " h-14"} key={hora} />)}
                {aulas.filter(a => a.data === dia && a.inicio).map(aula => {
                    const inicio = Math.max(inicioGrade, minutos(aula.inicio));
                    const fim = Math.min(fimGrade, aula.fim ? minutos(aula.fim) : minutos(aula.inicio) + 60);
                    if (fim <= inicio) return null;
                    return <button key={aula.id} type="button" onClick={() => abrir(aula)}
                        className="absolute inset-x-1 overflow-hidden rounded-lg border-l-4 bg-sky-50 px-2.5 py-1.5 text-left text-xs shadow-xs transition-colors duration-200 hover:bg-sky-100 [.r4-admin[data-tema=escuro]_&]:bg-sky-950 [.r4-admin[data-tema=escuro]_&]:hover:bg-sky-900 focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-sky-400"
                        style={{ top: (inicio - inicioGrade) * 56 / 60, height: (fim - inicio) * 56 / 60, borderLeftColor: corValida }}
                        title={[aula.inicio, aula.fim, aula.materia, aula.professor, aula.unidade].filter(Boolean).join(' · ')}>
                        <strong className="block truncate">{aula.inicio} · {aula.materia}</strong>
                        <span className="block truncate">{aula.professor}</span>
                        <span className="block truncate">{aula.unidade}</span>
                    </button>;
                })}
            </div>)}
        </div>
    </div>;
}
function ResponsaveisFicha({ aluno, contatos, atualizar, pode, podeAdministrar }: {
    aluno: Ficha; contatos: Contato[]; atualizar: () => void; pode: boolean; podeAdministrar: boolean;
}) {
    const [modal, setModal] = useState<{ tipo: 'novo' | 'editar' | 'excluir' | 'promover'; contato?: Contato }>();
    const [ocupado, setOcupado] = useState(false);
    const [erro, setErro] = useState('');
    const nome = aluno.responsavel_nome || '';
    const principal: Contato = {
        id: 0, nome, telefone: aluno.telefone || '', email: aluno.email || '', cpf: aluno.responsavel_cpf || '',
        parentesco: aluno.responsavel_parentesco || '', endereco: aluno.endereco, observacoes: aluno.responsavel_observacoes || '',
    };
    const possuiPrincipal = Boolean(aluno.responsavel_id || Object.values(principal).some(Boolean));
    const registros = possuiPrincipal ? [principal, ...contatos] : contatos;
    const escolhido = modal?.contato;
    const alterarVinculo = Boolean(aluno.responsavel_id && (modal?.tipo === 'promover' || escolhido?.id === 0));
    const fechar = () => { setModal(undefined); setErro(''); };
    const acaoBotao = 'inline-grid size-9 place-items-center rounded-lg border border-[var(--linha)] p-0! transition-all duration-150 hover:bg-sky-500/10 motion-safe:active:scale-[0.96]';

    async function confirmar() {
        if (!modal || !escolhido || ocupado) return;
        setOcupado(true);
        setErro('');
        try {
            await salvar({
                id: aluno.id, contato_id: escolhido.id, confirmado: 'on',
                desvincular: alterarVinculo ? 'on' : undefined,
                acao: modal.tipo === 'promover' ? 'promover_contato' : escolhido.id ? 'remover_contato' : 'remover_principal',
            });
            fechar();
            atualizar();
        } catch (falha) {
            setErro(falha instanceof Error ? falha.message : 'Não foi possível atualizar o responsável.');
        } finally {
            setOcupado(false);
        }
    }

    return <section className={css.painel} aria-labelledby="responsaveis-ficha">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--linha)] pb-3">
            <div><h3 id="responsaveis-ficha" className="text-[var(--acento)]">Responsáveis</h3>
                <p>Cadastre todas as pessoas responsáveis pelo aluno.</p></div>
            {pode && <button type="button" className={'r4-acao ' + botaoModal} onClick={() => setModal({ tipo: 'novo' })}>+ Novo responsável</button>}
        </header>
        {!registros.length && <p>Nenhum responsável cadastrado.</p>}
        <ul className="grid gap-2">
            {registros.map(item => <li key={item.id} className="grid items-center gap-3 rounded-lg border border-[var(--linha)] p-3 transition-shadow duration-200 hover:shadow-sm lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
                <div className="flex min-w-0 items-center gap-3">
                    <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-sky-500/10 text-[11px] font-bold text-[var(--acento)]">
                        {item.parentesco && item.parentesco.length <= 3 ? item.parentesco.toUpperCase() : obterIniciais(item.nome)}
                    </span>
                    <div className="min-w-0 break-words">
                        <strong className="text-sm text-[var(--acento)]">{item.nome || 'Responsável sem nome'}</strong>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted)]">
                            {item.parentesco && <span className="rounded-full bg-sky-500/10 px-2 py-0.5">{item.parentesco}</span>}
                            {item.id === 0 && <span>• Responsável principal</span>}
                        </div>
                    </div>
                </div>
                <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--muted)]">
                    {item.telefone && <span className="inline-flex items-center gap-1.5"><Phone size={14} />{formatarTelefone(item.telefone)}</span>}
                    {item.email && <span className="inline-flex min-w-0 items-center gap-1.5"><Mail size={14} className="shrink-0" /><span className="break-all">{item.email}</span></span>}
                </div>
                <div className="flex gap-1.5">
                    <button type="button" className={acaoBotao} disabled={!item.id || !pode} aria-label={item.id ? 'Tornar responsável principal' : 'Responsável principal'}
                        onClick={() => setModal({ tipo: 'promover', contato: item })}>
                        <Star size={16} className={item.id ? 'text-[var(--muted)]' : 'fill-amber-400 text-amber-400'} />
                    </button>
                    <button type="button" className={acaoBotao} disabled={!pode} aria-label="Editar responsável"
                        onClick={() => setModal({ tipo: 'editar', contato: item })}><Pencil size={15} /></button>
                    <button type="button" className={acaoBotao + ' text-rose-600'} disabled={!pode} aria-label="Excluir responsável"
                        onClick={() => setModal({ tipo: 'excluir', contato: item })}><Trash2 size={15} /></button>
                </div>
            </li>)}
        </ul>
        <div className="flex items-start gap-2 rounded-lg bg-sky-500/10 px-4 py-2.5 text-xs text-[var(--muted)]">
            <Info size={15} className="shrink-0" aria-hidden="true" />
            Cadastre quantos responsáveis precisar — o acesso ao Portal do Aluno é vinculado ao responsável principal.
        </div>
        {modal && <dialog ref={el => { if (el && !el.open) el.showModal(); }} aria-labelledby="titulo-responsavel-ficha"
            className={modalResponsavel + ' max-w-lg'} onCancel={e => { e.preventDefault(); if (!ocupado) fechar(); }}>
            <header className="mb-4 flex items-center justify-between gap-3 border-b border-[var(--linha)] pb-3">
                <h3 id="titulo-responsavel-ficha" className="font-semibold">
                    {{ novo: 'Novo responsável', editar: 'Editar responsável', excluir: 'Excluir responsável', promover: 'Definir responsável principal' }[modal.tipo]}
                </h3>
                <button type="button" aria-label="Fechar" disabled={ocupado} onClick={fechar} className={acaoBotao}><X size={16} /></button>
            </header>
            {modal.tipo === 'novo' || modal.tipo === 'editar' ?
                <Formulario acao={escolhido?.id === 0 ? 'contatos' : 'contato_extra'} id={aluno.id}
                    atualizado={() => { fechar(); atualizar(); }} texto="Salvar responsável" cancelar={fechar}>
                    {escolhido?.id ? <input type="hidden" name="contato_id" value={escolhido.id} /> : null}
                    <label>Nome completo<input name={escolhido?.id === 0 ? 'responsavel_nome' : 'nome'} required maxLength={180}
                        disabled={escolhido?.id === 0 && Boolean(aluno.responsavel_id)} defaultValue={escolhido?.nome} /></label>
                    <Parentesco name={escolhido?.id === 0 ? 'responsavel_parentesco' : 'parentesco'} valor={escolhido?.parentesco} />
                    <Campo nome="Telefone (WhatsApp)" name="telefone" tipo="tel" valor={formatarTelefone(escolhido?.telefone || '')}
                        bloqueado={escolhido?.id === 0 && Boolean(aluno.responsavel_id)} />
                    <Campo nome="E-mail" name="email" tipo="email" valor={escolhido?.email} />
                    <Campo nome="CPF" name={escolhido?.id === 0 ? 'responsavel_cpf' : 'cpf'} valor={escolhido?.cpf} />
                    <label>Endereço<textarea name="endereco" maxLength={1000} defaultValue={escolhido?.endereco} /></label>
                    {escolhido && <label>Observações<textarea name="observacoes" maxLength={1000} defaultValue={escolhido.observacoes} /></label>}
                </Formulario> : <div className="grid gap-4">
                    <p>{modal.tipo === 'excluir' ? 'Excluir o contato de' : 'Definir como responsável principal'} <strong>{escolhido?.nome}</strong>?</p>
                    {alterarVinculo && <p>{podeAdministrar
                        ? 'Ao confirmar, este aluno será desvinculado da conta atual do Portal. O novo responsável poderá ser vinculado na ficha.'
                        : 'Um administrador deve confirmar a desvinculação da conta atual do Portal.'}</p>}
                    {erro && <p role="alert">{erro}</p>}
                    <div className="flex flex-wrap justify-end gap-2">
                        <button type="button" disabled={ocupado} onClick={fechar} className={botaoModal}>Cancelar</button>
                        <button type="button" disabled={ocupado || (alterarVinculo && !podeAdministrar)}
                            onClick={() => void confirmar()} className={'r4-acao ' + botaoModal}>{ocupado ? 'Salvando…' : 'Confirmar'}</button>
                    </div>
                </div>}
        </dialog>}
    </section>;
}

function ExcluirAluno({ aluno, aoExcluir, lateral = false }: { aluno: Ficha; aoExcluir: () => void; lateral?: boolean }) {
    const [aberto, setAberto] = useState(false);
    const [ocupado, setOcupado] = useState(false);
    const [erro, setErro] = useState('');
    async function excluir() {
        if (ocupado) return;
        setOcupado(true);
        setErro('');
        try {
            await ler('/api/admin/alunos?id=' + aluno.id, { method: 'DELETE' });
            aoExcluir();
        } catch (falha) {
            setErro(falha instanceof Error ? falha.message : 'Não foi possível excluir o aluno.');
        } finally { setOcupado(false); }
    }
    const fechar = () => { setAberto(false); setErro(''); };
    return <>
        <button type="button" onClick={() => setAberto(true)}
            className={(lateral ? css.acaoLateral + ' w-full' : 'rounded-lg border px-3 py-2') + ' transition-all duration-200 hover:shadow-md motion-safe:hover:-translate-y-0.5 motion-safe:active:scale-[0.98]'}>
            {lateral ? <><span className="grid size-7 place-items-center rounded-full bg-rose-600 text-white"><Trash2 size={15} /></span>
                <strong>EXCLUIR</strong><small>Excluir aluno definitivamente.</small></> : 'Excluir aluno definitivamente'}
        </button>
        {aberto && <dialog ref={el => { if (el && !el.open) el.showModal(); }}
            aria-labelledby="titulo-excluir-aluno" className={modalResponsavel + ' max-w-sm'}
            onCancel={e => { e.preventDefault(); if (!ocupado) fechar(); }}>
            <div className="relative grid justify-items-center gap-3 pt-4 text-center">
                <button type="button" aria-label="Fechar" disabled={ocupado} onClick={fechar}
                    className="absolute right-0 top-0 rounded-full! transition-colors hover:bg-slate-500/10"><X size={16} /></button>
                <span className="grid size-12 place-items-center rounded-xl bg-rose-50 text-rose-600 [.r4-admin[data-tema=escuro]_&]:bg-rose-500/15 [.r4-admin[data-tema=escuro]_&]:text-rose-300"><Trash2 size={23} /></span>
                <h3 id="titulo-excluir-aluno" className="text-lg font-bold">Excluir aluno</h3>
                <p>Tem certeza que deseja excluir definitivamente este aluno?</p>
                <strong className="text-sm">{aluno.nome_aluno}</strong>
                <p>As aulas já registradas ficam no histórico.</p>
                {erro && <p role="alert">{erro}</p>}
                <div className="mt-2 grid w-full grid-cols-2 gap-3">
                    <button type="button" autoFocus disabled={ocupado} onClick={fechar} className={botaoModal + ' bg-slate-500/10'}>Cancelar</button>
                    <button type="button" disabled={ocupado} onClick={() => void excluir()}
                        className={botaoModal + ' bg-rose-700 text-white'}>{ocupado ? 'Excluindo…' : 'Confirmar'}</button>
                </div>
            </div>
        </dialog>}
    </>;
}

type EventoFicha = {
    id: number; criado_em: string; acao: string; responsavel: string;
    categoria: 'Agenda' | 'Aluno'; campos: string[]; aula_id: number | null;
};

const rotulosAgenda: Record<string, string> = {
    unidade_id: 'Unidade', professor_id: 'Professor', aluno_id: 'Aluno', materia: 'Matéria',
    data: 'Data da aula', hora_inicio: 'Início', hora_fim: 'Término', duracao_minutos: 'Duração',
    observacoes: 'Observações', feedback_professor: 'Feedback', status: 'Status', aluno_nome: 'Nome do aluno',
    responsavel_nome: 'Responsável', aluno_telefone: 'Telefone', colegio_nome: 'Colégio', serie: 'Série',
    excluido_em: 'Exclusão da agenda', notificado_whatsapp: 'Notificação por WhatsApp',
};

function HistoricoFicha({ nome, eventos, erro }: { nome: string; eventos?: EventoFicha[]; erro?: string }) {
    const [soPerfil, setSoPerfil] = useState(false);
    const visiveis = eventos?.filter(item => !soPerfil || item.categoria === 'Aluno');
    return <section className="grid gap-3" aria-label="Histórico do aluno">
        <div className={css.painel + ' grid gap-3'}>
            <h2 className="font-bold">Filtros</h2>
            <span className="w-fit rounded-full bg-sky-500/15 px-3 py-1 text-sm font-semibold">{nome}</span>
            <div role="group" aria-label="Eventos exibidos" className="flex w-fit flex-wrap gap-1 rounded-xl border border-[var(--linha)] p-1">
                {[false, true].map(perfil => <button key={String(perfil)} type="button" aria-pressed={soPerfil === perfil}
                    onClick={() => setSoPerfil(perfil)}
                    className={'rounded-lg px-4 py-2 text-sm font-semibold transition-colors duration-200 ease-in-out active:scale-[0.98] ' +
                        (soPerfil === perfil ? 'bg-sky-700 text-white' : 'hover:bg-sky-500/15')}>
                    {perfil ? 'Somente o perfil' : 'Perfil e agendamentos'}
                </button>)}
            </div>
        </div>
        {erro ? <p role="alert">{erro}</p> : !visiveis ? <InlineLoadingState title="Carregando histórico…" /> :
            visiveis.length === 0 ? <p role="status">Nenhuma alteração registrada para este filtro.</p> :
                visiveis.map(item => <article key={item.categoria + ':' + item.id} className={css.painel + ' grid gap-2 border-l-2 border-l-sky-500/30'}>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <time className="text-[var(--muted)]" dateTime={item.criado_em}>{new Date(item.criado_em).toLocaleString('pt-BR', { timeZone: 'America/Bahia' })}</time>
                        <span className="rounded-full bg-sky-500/15 px-3 py-1 text-xs font-semibold">{item.categoria}</span>
                    </div>
                    <p className="text-sm">Responsável pela ação · {item.responsavel}</p>
                    <strong>{item.acao}{item.aula_id ? ' · Aula #' + item.aula_id : ''}</strong>
                    {item.campos.length > 0 && <p className="text-sm">Campos alterados · {item.campos.map(campo =>
                        (item.categoria === 'Agenda' ? rotulosAgenda[campo] : undefined) ?? campo).join(', ')}</p>}
                </article>)}
    </section>;
}

function Situacao({ aluno, atualizar, pode }: { aluno: Ficha; atualizar: () => void; pode: boolean }) {
    const router = useRouter();
    const [confirmado, setConfirmado] = useState(false);
    const [ocupado, setOcupado] = useState(false);
    const [erro, setErro] = useState('');
    const fechar = () => router.replace(caminho(aluno.id));
    const consulta = useConsulta<{ aulas: number; pendencias: number }>(
        pode && aluno.ativo ? '/api/admin/ficha-aluno?id=' + aluno.id + '&impacto=1' : '', 0);
    const impacto = consulta?.dados;

    async function confirmar(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        if (!pode || !confirmado || ocupado || (aluno.ativo && !impacto)) return;
        setOcupado(true);
        setErro('');
        try {
            await salvar({ acao: 'situacao', id: aluno.id, ativo: String(!aluno.ativo), confirmado: 'on', ...impacto });
            atualizar();
            fechar();
        } catch (falha) {
            setErro(falha instanceof Error ? falha.message : 'Não foi possível alterar a situação.');
        } finally { setOcupado(false); }
    }

    return <dialog ref={el => { if (el && !el.open) el.showModal(); }}
        aria-labelledby="r4-situacao-aluno" onCancel={e => { e.preventDefault(); if (!ocupado) fechar(); }}
        className="font-sans antialiased m-auto max-h-[90dvh] w-[min(92vw,29rem)] rounded-2xl border border-[var(--linha)] bg-white p-6 text-slate-900 shadow-2xl motion-safe:transition-all motion-safe:duration-150 motion-safe:ease-out motion-safe:starting:scale-95 motion-safe:starting:opacity-0 [.r4-admin[data-tema=escuro]_&]:bg-[#151E32] [.r4-admin[data-tema=escuro]_&]:text-slate-100 backdrop:bg-slate-950/60 backdrop:backdrop-blur-sm">
        <form onSubmit={confirmar} className="grid gap-4">
            <h2 id="r4-situacao-aluno" className="text-lg font-bold">{aluno.ativo ? 'Inativar aluno' : 'Reativar aluno'}</h2>
            <div className={css.identidadeModal}>
                <span className={css.avatar}>{aluno.foto_ficha ?
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={aluno.foto_ficha} alt="" /> : obterIniciais(aluno.nome_aluno)}</span>
                <div><strong>{aluno.nome_aluno}</strong><p className="text-sm">{[aluno.email, formatarTelefone(aluno.telefone)].filter(Boolean).join(' · ')}</p></div>
            </div>
            {aluno.ativo ? <>
                <p className="font-semibold text-rose-600 [.r4-admin[data-tema=escuro]_&]:text-rose-300">O aluno não aparecerá mais na agenda!</p>
                {impacto ? <ul className="list-disc space-y-1 pl-5 text-sm">
                    <li>{impacto.aulas} agendamentos futuros excluídos.</li>
                    <li>{impacto.pendencias} pendências futuras excluídas.</li>
                    <li>Pendências vencidas e não pagas permanecem no fluxo.</li>
                </ul> : pode && <p role="status">{consulta?.erro || 'Calculando o impacto…'}</p>}
                <p className="text-sm">Reativar o aluno não desfaz estas exclusões.</p>
            </> : <p>O aluno volta à lista de ativos e pode receber novos agendamentos.</p>}
            {!pode && <p>Somente administradores podem alterar a situação do aluno.</p>}
            {pode && <label className="flex items-center gap-2"><input type="checkbox" checked={confirmado}
                disabled={ocupado} onChange={e => setConfirmado(e.target.checked)} /> Confirmar</label>}
            {erro && <p role="alert" className="text-sm">{erro}</p>}
            <div className="flex flex-col-reverse gap-2">
                <button type="button" disabled={ocupado} onClick={fechar}
                    className="r4-acao rounded-lg border px-4 py-2 transition-all duration-150 ease-out hover:brightness-110 hover:shadow-md active:scale-[0.98] uppercase">Cancelar</button>
                {pode && <button type="submit" disabled={ocupado || !confirmado || (aluno.ativo && !impacto)}
                    className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2 font-semibold transition-all duration-150 ease-out active:scale-[0.98] disabled:opacity-50 uppercase hover:bg-rose-500/20">
                    {ocupado ? 'Salvando…' : aluno.ativo ? 'Confirmar inativação' : 'Confirmar reativação'}
                </button>}
            </div>
        </form>
    </dialog>;
}

export default function FichaAlunosR4({ contas, atualizarPainel, contextoAgenda }: { contextoAgenda: ContextoModalAgenda; contas: (id?: number, atualizarFicha?: () => void) => ReactNode; atualizarPainel: () => Promise<void> }) {
    const [contaAberta, setContaAberta] = useState<number>();
    const params = useSearchParams();
    const router = useRouter();
    const id = Number(params.get('aluno')) || 0;
    const layout = useLayoutR4();
    const secao = secoes.find((item) => item.id === params.get('secao'))?.id;
    const [revisao, setRevisao] = useState(0);
    const [modo, setModo] = useState('alunos');
    useEffect(() => {
        const atualizarSaldo = () => setRevisao(valor => valor + 1);
        window.addEventListener(eventoPacotesR4, atualizarSaldo);
        return () => window.removeEventListener(eventoPacotesR4, atualizarSaldo);
    }, []);
    const base = useConsulta<Base>('/api/admin/ficha-aluno?semSaldos=1', revisao);
    const saldos = useConsulta<{ saldos: Record<number, Aluno['saldoPacote']> }>(
        !id && modo === 'alunos' && base?.dados ? '/api/admin/ficha-aluno?saldos=1' : '', revisao);
    const entradaAlunos = useModuleEntryLoading(!base && !id);
    const dados = useConsulta<{ aluno: Ficha; podeEditarControle: boolean; contatos: Contato[]; unidades: { id: number; nome: string }[]; historico: EventoFicha[] }>(id ? '/api/admin/ficha-aluno?id=' + id + (secao === 'contatos' ? '&contatos=1' : secao === 'historico' ? '&historico=1' : '') : '', revisao);
    const lista = base?.dados?.alunos;
    const saldosPorAluno = saldos?.dados?.saldos;
    const alunos = useMemo(() => !saldosPorAluno ? lista ?? [] :
        (lista ?? []).map(aluno => ({ ...aluno, saldoPacote: saldosPorAluno[aluno.id] })), [lista, saldosPorAluno]);
    const aluno = dados?.dados?.aluno;
    useTituloAbaR4(id ? (aluno?.id === id ? aluno.nome_aluno : 'Perfil de aluno') : modo === 'alunos' ? 'Alunos' : 'Contas do Portal');
    const atualizar = () => { setRevisao((r) => r + 1); void atualizarPainel(); };
    const erro = base?.erro || dados?.erro;
    const aposExcluir = () => { router.replace(caminho()); setModo('alunos'); atualizar(); };
    if (base?.erro && !id) return <div className={css.ficha + " font-sans antialiased"}><p role="alert">{base.erro} <button type="button" onClick={atualizar}>Atualizar</button></p>{contas()}</div>;
    return <div className={css.ficha + " font-sans antialiased"}>
        {id > 0 ? <>
            <nav className={css.breadcrumb} aria-label="Localização">
                <Link href={caminho()} onClick={() => setModo('alunos')}><ArrowLeft size={15} /> Alunos</Link>
                {aluno && <><ChevronRight size={13} aria-hidden="true" /><Link href={caminho(id)}>{aluno.nome_aluno}</Link></>}
                {secao && <><ChevronRight size={13} aria-hidden="true" /><span aria-current="page">{secoes.find((s) => s.id === secao)?.nome}</span></>}
                <time dateTime={hojeLocal()}>{new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full', timeZone: 'America/Bahia' }).format(new Date())}</time>
            </nav>
            {erro ? <p role="alert">{erro} <button onClick={atualizar}>Atualizar</button></p> : !aluno ? <InlineLoadingState title="Carregando ficha…" /> : <>
                <div className="grid min-w-0 gap-4 [&>[data-ficha-banner]]:order-first! [&>[data-ficha-atalhos]]:order-last!">
                <header data-ficha-banner style={{ borderTopColor: corAgendaAluno(aluno.cor_agenda), borderTopWidth: 4 }} className={css.cabecalho} data-compacto={secao === 'calendario'} {...layout?.item("ficha_cabecalho", "ficha", "Cabeçalho da ficha")}>
                    <span className={css.avatar}>{aluno.foto_ficha ?
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={aluno.foto_ficha} alt="" /> : obterIniciais(aluno.nome_aluno)}</span>
                    <div className={css.identidade}><h2>{nomeParaExibicao(aluno)}</h2>{!aluno.ativo && <span className="inline-flex rounded-full bg-slate-500/20 px-3 py-1 text-xs font-semibold">Inativo</span>}{aluno.nascimento && <>
                        <p><UserRound size={13} aria-hidden="true" />{idadeExibida(aluno.nascimento, hojeLocal())}</p>
                        <p><Cake size={13} aria-hidden="true" />{formatarDataBR(aluno.nascimento)}</p>
                    </>}
                    {aluno.colegio_nome && <p><Building2 size={13} aria-hidden="true" />{aluno.colegio_nome}</p>}
                    {aluno.serie && <p><GraduationCap size={13} aria-hidden="true" />{aluno.serie}</p>}
                    <PilulaSaldoPacote saldo={aluno.saldoPacote} />
                    </div>
                    <div className={css.contato}><small>Responsável principal</small><strong>{aluno.responsavel_nome || 'Sem responsável'}</strong><p><Phone size={12} aria-hidden="true" />{formatarTelefone(aluno.telefone) || "Telefone não cadastrado"}</p><p><Mail size={12} aria-hidden="true" />{aluno.email || "E-mail não cadastrado"}</p><small>{aluno.responsavel_id && aluno.tem_pin ? 'Portal ativo' : 'Sem acesso ao portal'}</small></div>
                </header>
                {!secao && <div className={css.atalhos} data-ficha-atalhos>{secoes.map(({ id: destino, nome, descricao, Icone }) => <Link key={destino} href={caminho(id,destino)} className="transition-all duration-200 hover:-translate-y-0.5 hover:border-sky-500/40 hover:shadow-md active:scale-[0.98]" {...layout?.item("ficha_aba_" + destino, "ficha_abas", nome)}>
                    <span className={css.atalhoIcones}><Icone size={21} aria-hidden="true" /><ArrowUpRight size={14} aria-hidden="true" /></span><strong>{destino === "situacao" ? (aluno.ativo ? "Inativar" : "Reativar") : <TextoLayoutR4 id={"ficha_aba_" + destino} campo="titulo" texto={nome} />}</strong><small>{descricao}</small>
                </Link>)}</div>}
                </div>
                {secao === 'perfil' && <section className={css.painel} {...layout?.item("secao_perfil", "ficha", "Perfil do aluno")}>
                    <h2><TextoLayoutR4 id="secao_perfil" campo="titulo" texto="Editar perfil" /></h2>
                    <Formulario voltar={caminho(id)} acao="perfil" id={id} atualizado={atualizar} texto={base?.dados?.podeEditar ? 'SALVAR' : ''}>
                        {base?.dados?.podeEditar && <label>Foto<span className="flex flex-wrap items-center gap-3"><span className={css.avatar} aria-hidden="true">{aluno.foto_ficha ?
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={aluno.foto_ficha} alt="" /> : obterIniciais(aluno.nome_aluno)}</span><input type="file" name="foto" accept="image/jpeg,image/png,image/webp" /></span></label>}
                        <DadosEscolares aluno={aluno} bloqueado={!base?.dados?.podeEditar} />
                        <label>Unidade preferencial<select name="unidade_preferencial_id" defaultValue={aluno.unidade_preferencial_id ?? ''} disabled={!base?.dados?.podeEditar}>
                            <option value="">Sem preferência</option>
                            {dados?.dados?.unidades.map(u => <option key={u.id} value={u.id}>{u.nome}</option>)}
                        </select><small>A preferência permite agendar normalmente em outras unidades.</small></label>
                        <Campo nome="Nascimento" name="nascimento" valor={aluno.nascimento} tipo="date" bloqueado={!base?.dados?.podeEditar} />
                    </Formulario>
                </section>}
                {secao === 'contatos' && <section className={css.painel} {...layout?.item("secao_contatos", "ficha", "Contatos")}>
                    <h2>Dados do Responsável Principal</h2>
                    <Formulario voltar={caminho(id)} acao="contatos" id={id} atualizado={atualizar}
                        texto={base?.dados?.podeEditar ? 'SALVAR' : ''}
                        lateral={base?.dados?.podeEditar && <ExcluirAluno aluno={aluno} aoExcluir={aposExcluir} lateral />}>
                        <Campo nome="Nome completo" name="responsavel_nome" valor={aluno.responsavel_nome} bloqueado={Boolean(aluno.responsavel_id) || !base?.dados?.podeEditar} />
                        <Campo nome="CPF" name="responsavel_cpf" valor={aluno.responsavel_cpf} bloqueado={!base?.dados?.podeEditar} />
                        <Campo nome="E-mail" name="email" valor={aluno.email} tipo="email" bloqueado={!base?.dados?.podeEditar} />
                        <Campo nome="Telefone (WhatsApp)" name="telefone" tipo="tel" valor={formatarTelefone(aluno.telefone)} bloqueado={Boolean(aluno.responsavel_id) || !base?.dados?.podeEditar} />
                        <Parentesco name="responsavel_parentesco" valor={aluno.responsavel_parentesco} bloqueado={!base?.dados?.podeEditar} />
                        <label>Endereço<textarea name="endereco" defaultValue={aluno.endereco} maxLength={1000} disabled={!base?.dados?.podeEditar} /></label>
                        {aluno.responsavel_id && <button type="button" className={botaoModal + ' my-3 inline-flex items-center gap-2 text-[var(--acento)]'}
                            onClick={() => setContaAberta(Number(aluno.responsavel_id))}><KeyRound size={16} /> Gerenciar Conta e PIN no Portal</button>}
                    </Formulario>
                    {contaAberta && <dialog ref={el => { if (el && !el.open) el.showModal(); }}
                        className={modalResponsavel + ' max-w-3xl'} aria-labelledby="titulo-conta-portal"
                        onCancel={e => { e.preventDefault(); setContaAberta(undefined); }}>
                        <header className="mb-3 flex items-center justify-between gap-2">
                            <h3 id="titulo-conta-portal">Conta do Portal</h3>
                            <button type="button" aria-label="Fechar conta do Portal" className="transition-colors hover:bg-sky-500/10" onClick={() => setContaAberta(undefined)}><X size={18} /></button>
                        </header>
                        {contas(contaAberta, () => setRevisao(r => r + 1))}
                    </dialog>}
                    {!aluno.responsavel_id && base?.dados?.podeAdministrar && <details>
                        <summary>Vincular responsável ao Portal</summary>
                        <Formulario acao="vincular" id={id} atualizado={atualizar} texto="Vincular responsável">
                            <Campo nome="WhatsApp da conta" name="telefone" valor={formatarTelefone(aluno.telefone)} tipo="tel" />
                            <label className={css.confirmar}><input required name="confirmado" type="checkbox" /> Confirmei o WhatsApp e que o responsável pode acessar este aluno</label>
                        </Formulario>
                    </details>}
                    <ResponsaveisFicha aluno={aluno} contatos={dados?.dados?.contatos || []} atualizar={atualizar}
                        pode={Boolean(base?.dados?.podeEditar)} podeAdministrar={Boolean(base?.dados?.podeAdministrar)} />
                </section>}
                {secao === 'historico' && <HistoricoFicha key={aluno.id} nome={aluno.nome_aluno}
                    eventos={dados?.dados?.historico} erro={dados?.erro} />}
                {secao === 'situacao' && <section {...layout?.item("secao_situacao", "ficha", "Situação")}>
                    <Situacao key={aluno.id + ":" + aluno.ativo} aluno={aluno} atualizar={atualizar} pode={Boolean(base?.dados?.podeAdministrar)} />
                    {base?.dados?.podeEditar && <ExcluirAluno aluno={aluno} aoExcluir={aposExcluir} />}
                </section>}
                {(secao === 'calendario' || secao === 'controle') && <section
                    {...layout?.item("secao_" + secao, "ficha", secao === 'calendario' ? "Calendário" : "Controle")}><Calendario key={id + secao} id={id} controle={secao === 'controle'} ficha={aluno} contextoAgenda={contextoAgenda} atualizarPainel={atualizarPainel} /></section>}
            </>}
        </> : <>
            <ListaAlunosR4 alunos={alunos} modo={modo} setModo={setModo} podeCriar={Boolean(base?.dados?.podeCriar)}
                carregando={!base} carregamentoInicial={entradaAlunos} revisao={revisao} />
            {modo === 'portal' ? <section {...layout?.item("contas_portal", "listagem", "Contas do Portal")}>{contas()}</section> :
                modo === 'novo' ? <NovoAlunoR4 colegios={base?.dados?.colegios ?? []}
                    fechar={() => setModo('alunos')}
                    cadastrar={async campos => {
                        const { id: novo } = await salvar({ acao: 'criar', ...campos });
                        if (!novo) throw new Error('O cadastro não retornou o aluno.');
                        router.push(caminho(novo));
                        setModo('alunos');
                        atualizar();
                    }} /> : null}
        </>}
    </div>;
}










