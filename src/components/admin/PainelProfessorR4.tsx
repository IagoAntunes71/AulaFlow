'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Ban, CalendarDays, Camera, ChevronLeft, ChevronRight, CircleDollarSign, Home, LogOut, MessageSquareText, Moon, Sun, UserRound } from 'lucide-react';
import { obterMetaStatusR4 } from '@/lib/agenda-status-r4';
import { adicionarDiasISO, obterAgoraBahia } from '@/lib/horarios-reforco';
import { CORES_STATUS_R4, type OperacaoR4 } from '@/lib/operacao-r4';
import MetaFeedbackR4 from './MetaFeedbackR4';
import PerfilProfessorR4, { ConfirmarSaidaProfessorR4 } from './PerfilProfessorR4';
import ModalDetalhesAulaR4 from './ModalDetalhesAulaR4';
import ModalNovoAgendamentoR4 from './ModalNovoAgendamentoR4';
import ExcecoesBloqueioR4 from './ExcecoesBloqueioR4';
import { formatarDataBR, obterIniciais, type AgendamentoAdmin, type AlunoAdmin, type BloqueioAdmin, type PerfilAdmin, type ProfessorAdmin, type UnidadeAdmin } from './types';
import css from './PainelProfessorR4.module.css';

const diasSemana = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const mesExtenso = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const real = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

const abas = [
    { id: 'inicio', rotulo: 'Início', Icone: Home },
    { id: 'valores', rotulo: 'Valores', Icone: CircleDollarSign },
    { id: 'feedbacks', rotulo: 'Feedbacks', Icone: MessageSquareText },
    { id: 'perfil', rotulo: 'Perfil', Icone: UserRound },
] as const;
const movimento = 'transition-all duration-150 ease-out active:scale-[0.98] motion-reduce:transition-none';
const entradaSecao = 'motion-safe:transition-[opacity,scale] motion-safe:duration-150 motion-safe:ease-out motion-safe:starting:scale-[0.98] motion-safe:starting:opacity-0';

type AbaProfessor = (typeof abas)[number]['id'];
type FiltroFeedback = 'feitos' | 'faltam';

type Meta = { professor: string; feitos: number; total: number; vencidos: number };
type Repasses = {
    somas: { repassePrevisto: number; repasseApurado: number };
    resultados: { id: number; materia: string; data: string; repasse: number; previsao: boolean }[];
    temMais: boolean;
    total: number;
};

function useRelatorio<T>(painel: string, mes: string, revisao: number, offset = 0, habilitado = true) {
    const chave = new URLSearchParams({ painel, mes, offset: String(offset), revisao: String(revisao) }).toString();
    const [resultado, setResultado] = useState<{ chave: string; dados?: T; erro?: string } | null>(null);
    useEffect(() => {
        if (!habilitado) return;
        const pedido = new AbortController();
        async function carregar() {
            try {
                const res = await fetch('/api/admin/operacao?' + chave, { signal: pedido.signal, cache: 'no-store' });
                const dados = await res.json();
                if (!res.ok) throw new Error(dados.error || 'Falha ao consultar os dados.');
                if (!pedido.signal.aborted) setResultado({ chave, dados });
            } catch (erro) {
                if (!pedido.signal.aborted) setResultado({ chave, erro: erro instanceof Error ? erro.message : 'Falha ao consultar os dados.' });
            }
        }
        void carregar();
        return () => pedido.abort();
    }, [chave, habilitado]);
    return habilitado && resultado?.chave === chave ? resultado : null;
}

export default function PainelProfessorR4({ perfil, mes, onMes, aulas, bloqueios, carregando, erro, atualizar, sair,
    alternarTema, escuro, trocarFoto, abrirPush, onPerfilAtualizado, unidades, professores, alunos, operacao, notificacoes }: {
    perfil: PerfilAdmin; mes: string; onMes: (mes: string) => void; aulas: AgendamentoAdmin[]; bloqueios: BloqueioAdmin[];
    carregando: boolean; erro?: string; atualizar: () => Promise<void>; sair: () => Promise<void>;
    alternarTema: () => void; escuro: boolean; trocarFoto: () => void; abrirPush: () => void;
    onPerfilAtualizado: (perfil: PerfilAdmin) => void; unidades: UnidadeAdmin[];
    professores: ProfessorAdmin[]; alunos: AlunoAdmin[]; operacao: OperacaoR4; notificacoes: ReactNode;
}) {
    const hoje = obterAgoraBahia().dataISO;
    const [aba, setAba] = useState<AbaProfessor>('inicio');
    const [filtroFeedback, setFiltroFeedback] = useState<FiltroFeedback>('faltam');
    const painel = useRef<HTMLElement>(null);
    const dialogoSaida = useRef<HTMLDialogElement>(null);
    const pedirSaida = () => dialogoSaida.current?.showModal();
    const tituloFeedbacks = useRef<HTMLHeadingElement>(null);
    const [dia, setDia] = useState(hoje);
    const [diaBloqueio, setDiaBloqueio] = useState<string | null>(null);
    const [pedidosAbertos, setPedidosAbertos] = useState(false);
    const [revisaoPedidos, setRevisaoPedidos] = useState(0);
    const [selecionada, setSelecionada] = useState<AgendamentoAdmin | null>(null);
    const [revisao, setRevisao] = useState(0);
    const [offset, setOffset] = useState(0);
    const metas = useRelatorio<{ metas: Meta[] }>('metas', mes, revisao, 0, aba === 'inicio');
    const repasses = useRelatorio<Repasses>('recepcao', mes, revisao, offset, aba === 'valores' && operacao.exibirRepasses);
    const inicioMes = mes + '-01';
    const dataMes = new Date(inicioMes + 'T12:00:00Z');
    const inicioGrade = adicionarDiasISO(inicioMes, -((dataMes.getUTCDay() + 6) % 7));
    const aulasPorDia = new Map<string, AgendamentoAdmin[]>();
    for (const aula of aulas) {
        const grupo = aulasPorDia.get(aula.data) ?? [];
        grupo.push(aula);
        aulasPorDia.set(aula.data, grupo);
    }
    const dataAtiva = dia.startsWith(mes) ? dia : inicioMes;
    const aulasDoDia = aulasPorDia.get(dataAtiva) ?? [];
    const vinculo = professores.find((professor) => professor.id === perfil.professor_id);
    const diasBloqueados = new Set(bloqueios.map(({ data }) => data));
    const bloqueiosDoDia = [...new Map(bloqueios.filter(({ data }) => data === dataAtiva).map((bloqueio) => [
        JSON.stringify([bloqueio.hora_inicio, bloqueio.hora_fim, bloqueio.motivo, bloqueio.descricao, bloqueio.origem]),
        bloqueio,
    ])).values()];
    const aulasDeFeedback = aba === 'feedbacks' ? aulas.filter((aula) =>
        aula.data <= hoje && obterMetaStatusR4(aula.status).valor === 'realizado'
        && (aula.feedback_feito === true) === (filtroFeedback === 'feitos')) : [];
    const aulasPorId = new Map(aulas.map((aula) => [aula.id, aula]));
    const estados = [...new Set(aulas.map((aula) => obterMetaStatusR4(aula.status).valor))];
    const nomeCurto = perfil.nome.trim().split(/\s+/)[0];
    const corStatus = (estado: (typeof estados)[number]) =>
        estado === 'realizado' ? '#65a30d' : operacao.status[estado]?.cor || CORES_STATUS_R4[estado];

    function mudarMes(novo: string, novoDia?: string) {
        if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(novo)) return;
        onMes(novo);
        setDia(novoDia ?? (hoje.startsWith(novo) ? hoje : novo + '-01'));
        setOffset(0);
    }

    function navegar(direcao: number) {
        const data = new Date(dataMes);
        data.setUTCMonth(data.getUTCMonth() + direcao);
        mudarMes(data.toISOString().slice(0, 7));
    }

    function abrirAba(proxima: AbaProfessor, filtro?: FiltroFeedback) {
        if (filtro) setFiltroFeedback(filtro);
        if (proxima === aba) return;
        setAba(proxima);
        painel.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
        if (filtro) requestAnimationFrame(() => tituloFeedbacks.current?.focus({ preventScroll: true }));
    }

    const seletorMes = <div className={css.mes}>
        <button type="button" className={movimento} onClick={() => navegar(-1)} aria-label="Mês anterior"><ChevronLeft size={17} /></button>
        <label><span>{mesExtenso.format(dataMes)}</span>
            <input type="month" aria-label="Selecionar mês" value={mes} min="2000-01" max="2099-12" onChange={(e) => mudarMes(e.target.value)} />
        </label>
        <button type="button" className={movimento} onClick={() => navegar(1)} aria-label="Próximo mês"><ChevronRight size={17} /></button>
    </div>;

    async function atualizarTudo() {
        setRevisao((valor) => valor + 1);
        await atualizar();
    }

    async function atualizarBloqueio(resultado?: { data: string; solicitado: boolean }) {
        if (!resultado) return;
        if (resultado.solicitado) {
            setPedidosAbertos(true);
            setRevisaoPedidos((valor) => valor + 1);
            return;
        }
        if (resultado.data.startsWith(mes)) {
            setDia(resultado.data);
            await atualizar();
        } else {
            mudarMes(resultado.data.slice(0, 7), resultado.data);
        }
    }

    return <main ref={painel} className={css.painel} data-navegacao-professor data-aba-professor={aba}>
        <header className={css.topo} data-inativo={aba !== 'inicio'}>
            <div>
                <h1>Olá, <span>{nomeCurto}</span></h1>
                <p>Veja sua agenda e acompanhe suas aulas.</p>
            </div>
            <div className={css.perfil}>
                <button type="button" className={css.icone} onClick={alternarTema} aria-label={escuro ? 'Tema claro' : 'Tema escuro'}>
                    {escuro ? <Sun size={17} /> : <Moon size={17} />}
                </button>
                <div className={css.identidade}>
                    <button type="button" className={css.avatar} onClick={trocarFoto} aria-label="Alterar foto do perfil">
                        {perfil.foto_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={perfil.foto_url} alt="" />
                        ) : obterIniciais(perfil.nome)}
                        <Camera size={11} aria-hidden="true" />
                    </button>
                    <button type="button" onClick={() => abrirAba('perfil')} className={css.conta} aria-label="Meu perfil">
                        <strong>{perfil.nome}</strong><small>Professor · R4 Ensina</small>
                    </button>
                </div>
                <div className={css.notificacoes}>{notificacoes}</div>
                <button type="button" className={css.icone} onClick={pedirSaida} aria-label="Sair do painel"><LogOut size={17} /></button>
            </div>
        </header>

        {aba === 'inicio' && <div className={`grid gap-[18px] ${entradaSecao}`}>
            <section className={css.agenda} aria-labelledby="agenda-professor">
                <div className={css.tituloAgenda}>
                    <h2 id="agenda-professor"><CalendarDays size={17} /> Minha agenda</h2>
                    <div className="flex flex-wrap justify-end gap-2">
                        <button type="button" className={movimento} onClick={() => mudarMes(hoje.slice(0, 7), hoje)}>Hoje</button>
                        {perfil.professor_id && <button type="button"
                            className={'inline-flex items-center gap-1.5 hover:brightness-110 hover:shadow-md ' + movimento}
                            onClick={() => setDiaBloqueio(dataAtiva < hoje ? hoje : dataAtiva)}>
                            <Ban size={14} aria-hidden="true" /> Bloquear horário
                        </button>}
                    </div>
                </div>
                <div className={css.barra}>
                    {seletorMes}
                    {(estados.length > 0 || diasBloqueados.size > 0) && <ul className={css.legenda} aria-label="Legenda da agenda">
                        {estados.map((s) => <li key={s}><i style={{ backgroundColor: corStatus(s) }} />{obterMetaStatusR4(s).rotulo}</li>)}
                        {diasBloqueados.size > 0 && <li><i className="bg-amber-500" /> Bloqueio</li>}
                    </ul>}
                </div>
                <div className={css.calendario} aria-label="Calendário mensal">
                    {diasSemana.map((semana) => <span className={css.diaSemana} key={semana}>{semana}</span>)}
                    {Array.from({ length: 42 }, (_, indice) => {
                        const data = adicionarDiasISO(inicioGrade, indice);
                        const dentro = data.startsWith(mes);
                        const marcacoes = aulasPorDia.get(data) ?? [];
                        const cores = [...new Set(marcacoes.map((aula) => obterMetaStatusR4(aula.status).valor))];
                        return <button type="button" key={data} className={css.celula} data-fora={!dentro} aria-current={data === hoje ? 'date' : undefined}
                            aria-pressed={data === dataAtiva} aria-label={`${formatarDataBR(data)}${dentro && !carregando && !erro ? ', ' + marcacoes.length + ' aulas' : ''}${diasBloqueados.has(data) ? ', com bloqueio' : ''}`}
                            onClick={() => dentro ? setDia(data) : mudarMes(data.slice(0, 7), data)}>
                            <span>{Number(data.slice(-2))}</span>
                            {marcacoes.length > 0 && <small aria-hidden="true">{marcacoes.length}</small>}
                            <span className={css.marcas} aria-hidden="true">
                                {cores.map((estado) => <i key={estado} style={{ backgroundColor: corStatus(estado) }} />)}
                                {diasBloqueados.has(data) && <i className="bg-amber-500" />}
                            </span>
                        </button>;
                    })}
                </div>
                <div className={css.detalhes} aria-busy={carregando}>
                    <h3>Aulas de {formatarDataBR(dataAtiva)}</h3>
                    {carregando ? <p role="status">Carregando aulas…</p> : erro ?
                        <p role="alert">{erro} <button type="button" onClick={() => void atualizarTudo()}>Tentar novamente</button></p> :
                        aulasDoDia.length === 0 ? <p>Nenhuma aula neste dia.</p> :
                            <>{[
                                { rotulo: 'Agendadas', status: ['agendado', 'confirmado', 'reservado', 'pendente'] },
                                { rotulo: 'Realizadas', status: ['realizado'] },
                                { rotulo: 'Outras situações', status: [] },
                            ].map(({ rotulo, status: estadosGrupo }) => {
                                const aulasGrupo = aulasDoDia.filter((aula) => {
                                    const estado = obterMetaStatusR4(aula.status).valor;
                                    return estadosGrupo.length ? estadosGrupo.includes(estado)
                                        : !['agendado', 'confirmado', 'reservado', 'pendente', 'realizado'].includes(estado);
                                });
                                return aulasGrupo.length > 0 && <section key={rotulo}>
                                    <h4 className="mb-2 mt-3 text-sm font-semibold">{rotulo}</h4>
                                    <ul>{aulasGrupo.map((aula) => {
                                        const status = obterMetaStatusR4(aula.status);
                                        return <li key={aula.id}><button type="button" className="transition-all duration-150 ease-out active:scale-[0.98] hover:-translate-y-0.5 hover:shadow-md hover:border-sky-500/40" onClick={() => setSelecionada(aula)}>
                                            <strong>{(aula.hora_inicio || aula.horario).slice(0, 5)}{aula.hora_fim && '–' + aula.hora_fim.slice(0, 5)}</strong>
                                            <span><b>{aula.nome_aluno}</b><small>{[aula.materia, aula.unidade_nome].filter(Boolean).join(' · ')}</small></span>
                                            <span className={css.indicadoresAula}>
                                                {status.valor === 'realizado' && <span className={css.feedbackAula}
                                                    data-feito={aula.feedback_feito === true}>
                                                    {aula.feedback_feito ? 'Feedback Feito' : 'Sem Feedback'}
                                                </span>}
                                                <span className={css.situacao}><i style={{ backgroundColor: corStatus(status.valor) }} />{status.rotulo}</span>
                                            </span>
                                        </button></li>;
                                    })}</ul>
                                </section>;
                            })}</>}
                    {!carregando && !erro && bloqueiosDoDia.length > 0 && <section className="mt-4 border-t border-[var(--linha)] pt-3">
                        <h4 className="mb-2 text-sm font-semibold">Bloqueios do dia</h4>
                        <ul className="space-y-2">
                            {bloqueiosDoDia.map((bloqueio) => <li key={bloqueio.id}
                                className="flex items-start gap-2 rounded-lg border border-[var(--linha)] px-3 py-2 text-sm">
                                <Ban size={15} className="mt-0.5 shrink-0 text-amber-600" aria-hidden="true" />
                                <div>
                                    <strong>{bloqueio.hora_inicio}–{bloqueio.hora_fim}</strong>
                                    {' · '}{bloqueio.origem === 'manual' ? bloqueio.motivo || 'Bloqueio de agenda' : 'Bloqueio Clin Care'}
                                    {bloqueio.origem === 'manual' && bloqueio.descricao && <small>{bloqueio.descricao}</small>}
                                </div>
                            </li>)}
                        </ul>
                    </section>}
                </div>
            </section>

            {perfil.professor_id && <details open={pedidosAbertos}
                onToggle={(e) => setPedidosAbertos(e.currentTarget.open)} className={css.agenda}>
                <summary className="cursor-pointer rounded-xl px-4 py-3 text-sm font-semibold transition-colors duration-200 ease-in-out hover:bg-[var(--suave)]">Pedidos de bloqueio</summary>
                {pedidosAbertos && <ExcecoesBloqueioR4 key={revisaoPedidos} podeDecidir={false} onAtualizar={atualizar} />}
            </details>}

            <div className={css.resumos}>
                <section aria-labelledby="feedback-professor">
                    <h2 id="feedback-professor">Meta de feedbacks</h2>
                    {!metas ? <p role="status">Carregando meta…</p> : metas.erro ?
                        <p role="alert">{metas.erro} <button type="button" onClick={() => setRevisao((valor) => valor + 1)}>Tentar novamente</button></p> :
                        metas.dados?.metas[0] ? <MetaFeedbackR4 {...metas.dados.metas[0]} compacto onFiltrar={(filtro) => abrirAba('feedbacks', filtro)} /> : <p>Nenhuma aula realizada neste mês.</p>}
                </section>
            </div>
        </div>}

        {aba === 'valores' && <div className={`${css.resumos} ${entradaSecao}`}>
            <section aria-labelledby="repasse-professor">
                <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <h2 id="repasse-professor">Valores das minhas aulas</h2>
                    {operacao.exibirRepasses && seletorMes}
                </div>
                {!operacao.exibirRepasses ? <p>A consulta de valores está indisponível para este perfil.</p> : !repasses ? <p role="status">Carregando valores…</p> : repasses.erro ?
                    <p role="alert">{repasses.erro} <button type="button" onClick={() => setRevisao((valor) => valor + 1)}>Tentar novamente</button></p> :
                    repasses.dados && <>
                        <dl className={css.valores}>
                            <div><dt>Repasse apurado</dt><dd>{real.format(repasses.dados.somas.repasseApurado)}</dd></div>
                            <div><dt>Repasse previsto</dt><dd>{real.format(repasses.dados.somas.repassePrevisto)}</dd></div>
                        </dl>
                        {repasses.dados.resultados.length > 0 ? <details className={css.repasses} open={offset > 0 || undefined}>
                            <summary className={movimento}>Ver valores por aula ({repasses.dados.total})</summary>
                            <ul>{repasses.dados.resultados.map((item) => <li key={item.id}>
                                <span>{aulasPorId.get(item.id)?.nome_aluno || item.materia}<small>{formatarDataBR(item.data)} · {item.previsao ? 'Previsto' : 'Apurado'}</small></span>
                                <strong>{real.format(item.repasse)}</strong>
                            </li>)}</ul>
                            {(offset > 0 || repasses.dados.temMais) && <div className={css.paginacao}>
                                <button type="button" disabled={!offset} className={movimento} onClick={() => setOffset(offset - 50)}>Anterior</button>
                                <span>Página {offset / 50 + 1}</span>
                                <button type="button" disabled={!repasses.dados.temMais} className={movimento} onClick={() => setOffset(offset + 50)}>Próxima</button>
                            </div>}
                        </details> : <p>Nenhum lançamento neste mês.</p>}
                    </>}
            </section>
        </div>}

        {aba === 'feedbacks' && <div className={`${css.resumos} ${entradaSecao}`}>
            <section aria-labelledby="feedbacks-professor">
                <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <h2 id="feedbacks-professor" ref={tituloFeedbacks} tabIndex={-1}>Feedbacks das minhas aulas</h2>
                    {seletorMes}
                </div>
                <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Filtrar feedbacks">
                    {([
                        ['faltam', 'Faltam'],
                        ['feitos', 'Feitos'],
                    ] as const).map(([filtro, rotulo]) => <button key={filtro} type="button"
                        aria-pressed={filtroFeedback === filtro} onClick={() => setFiltroFeedback(filtro)}
                        className="min-h-11 rounded-full border border-[var(--linha)] px-4 text-sm font-semibold transition-colors duration-200 ease-in-out hover:bg-[var(--suave)] aria-pressed:border-[var(--r4-principal)] aria-pressed:bg-[var(--r4-botao)] aria-pressed:text-[var(--r4-botao-texto)] motion-reduce:transition-none">{rotulo}</button>)}
                </div>
                {carregando ? <p role="status">Carregando aulas…</p> : erro ?
                    <p role="alert">{erro} <button type="button" onClick={() => void atualizarTudo()}>Tentar novamente</button></p> :
                    aulasDeFeedback.length ? <ul className="grid gap-2">
                        {aulasDeFeedback.map((aula) => <li key={aula.id}>
                            <button type="button" onClick={() => setSelecionada(aula)}
                                className={`flex w-full items-center justify-between gap-3 rounded-xl border border-[var(--linha)] px-3 py-3 text-left hover:-translate-y-0.5 hover:border-sky-500/40 hover:bg-[var(--suave)] hover:shadow-md ${movimento}`}>
                                <span className="min-w-0">
                                    <strong className="block break-words text-sm">{aula.nome_aluno}</strong>
                                    <small className="block text-[var(--muted)]">{[formatarDataBR(aula.data), (aula.hora_inicio || aula.horario).slice(0, 5), aula.materia, aula.unidade_nome].filter(Boolean).join(' · ')}</small>
                                </span>
                                <ChevronRight className="shrink-0 text-[var(--r4-principal)]" size={17} aria-hidden="true" />
                            </button>
                        </li>)}
                    </ul> : <p>{filtroFeedback === 'feitos' ? 'Nenhum feedback feito neste mês.' : 'Nenhum feedback pendente neste mês.'}</p>}
            </section>
        </div>}

        {aba === 'perfil' && <PerfilProfessorR4 perfil={perfil} onSalvo={onPerfilAtualizado}
            trocarFoto={trocarFoto} abrirPush={abrirPush} pedirSaida={pedirSaida} />}

        <ConfirmarSaidaProfessorR4 dialogo={dialogoSaida} sair={sair} />
        <nav aria-label="Navegação do professor" className="fixed inset-x-0 bottom-0 z-10 border-t border-[var(--linha)] bg-[var(--r4-painel)] pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_22px_rgba(0,0,0,0.09)]">
            <ul className="mx-auto grid max-w-lg grid-cols-4 gap-1 px-[max(0.5rem,env(safe-area-inset-left),env(safe-area-inset-right))] py-1.5">
                {abas.map(({ id, rotulo, Icone }) => <li key={id}>
                    <button type="button" onClick={() => abrirAba(id)} aria-current={aba === id ? 'page' : undefined}
                        className={`mx-auto flex min-h-12 w-full max-w-24 flex-col items-center justify-center gap-1 rounded-xl px-1.5 py-1.5 text-[11px] leading-tight font-semibold text-[var(--muted)] hover:bg-[var(--suave)] aria-[current=page]:bg-[var(--r4-botao)] aria-[current=page]:text-[var(--r4-botao-texto)] ${movimento}`}>
                        <Icone size={20} aria-hidden="true" />
                        {rotulo}
                    </button>
                </li>)}
            </ul>
        </nav>
        {diaBloqueio && perfil.professor_id && <ModalNovoAgendamentoR4
            aberto somenteBloqueio modoInicial="bloqueio" roleUsuario="professor"
            professorTravadoId={perfil.professor_id} professorInicialId={perfil.professor_id}
            unidadeInicialId={vinculo?.unidade_id ?? 0} dataInicial={diaBloqueio}
            unidades={unidades} professores={professores} alunos={alunos}
            onFecharAction={() => setDiaBloqueio(null)} onSucessoAction={atualizarBloqueio}
            classes={{
                clsCard: 'r4-painel',
                clsSubCard: 'r4-painel-secundario',
                clsInput: escuro ? 'border-slate-600 bg-[#151E32] text-slate-100 [color-scheme:dark]' : 'border-slate-300 bg-white text-slate-900',
                clsTitulo: 'r4-texto',
                clsSubtexto: 'r4-subtexto',
            }} />}
        <ModalDetalhesAulaR4 aula={selecionada} roleUsuario="professor" unidades={unidades} professores={professores}
            alunos={alunos} escuro={escuro} onFecharAction={() => setSelecionada(null)} onAtualizadoAction={atualizarTudo} />
    </main>;
}
