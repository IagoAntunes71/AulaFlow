'use client';

import ModuleLoadingState from '@/components/ui/ModuleLoadingState';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'motion/react';
import { ContadorProfessor, IndicadorProfessor, molaInicio } from './MovimentoInicioProfessor';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Ban, BookOpen, CalendarDays, Camera, ChevronDown, ChevronLeft, ChevronRight, CircleCheck, CircleDollarSign, Clock3, Eye, EyeOff, Home, LogOut, MessageSquareText, Moon, Plus, Sun, UserRound } from 'lucide-react';
import { obterMetaStatusR4 } from '@/lib/agenda-status-r4';
import { adicionarDiasISO, obterAgoraBahia } from '@/lib/horarios-reforco';
import { CORES_STATUS_R4, type OperacaoR4 } from '@/lib/operacao-r4';
import { DiscordTopicsButton, GitHubStarButton } from '@/components/CommunityButtons';
import MetaFeedbackR4 from './MetaFeedbackR4';
import CardFeedbackProfessorR4 from './CardFeedbackProfessorR4';
import PerfilProfessorR4, { ConfirmarSaidaProfessorR4 } from './PerfilProfessorR4';
import ModalDetalhesAulaR4 from './ModalDetalhesAulaR4';
import ModalBloqueioR4 from './ModalBloqueioR4';
import BloqueiosProfessorR4 from './BloqueiosProfessorR4';
import { formatarDataBR, obterIniciais, type AgendamentoAdmin, type AlunoAdmin, type BloqueioAdmin, type PerfilAdmin, type ProfessorAdmin, type UnidadeAdmin } from './types';
import css from './PainelProfessorR4.module.css';

const diasSemana = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const mesExtenso = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const real = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const estadosCancelados = new Set(['cancelado', 'cancelada', 'cancelled']);

function estadoNaAgenda(status: AgendamentoAdmin['status']) {
    const normalizado = status?.trim().toLowerCase() ?? '';
    return estadosCancelados.has(normalizado) ? 'cancelado' : obterMetaStatusR4(normalizado).valor;
}

const abas = [
    { id: 'inicio', rotulo: 'Início', Icone: Home },
    { id: 'bloqueios', rotulo: 'Bloqueios', Icone: Ban },
    { id: 'valores', rotulo: 'Valores', Icone: CircleDollarSign },
    { id: 'feedbacks', rotulo: 'Feedbacks', Icone: MessageSquareText },
    { id: 'perfil', rotulo: 'Perfil', Icone: UserRound },
] as const;
const movimento = 'transition-[color,background-color,transform] duration-150 ease-out active:scale-[0.98] motion-reduce:transition-none';
const entradaSecao = 'motion-safe:transition-[opacity,scale] motion-safe:duration-150 motion-safe:ease-out motion-safe:starting:scale-[0.98] motion-safe:starting:opacity-0';

type AbaProfessor = (typeof abas)[number]['id'];
type FiltroFeedback = 'feitos' | 'faltam';
type FiltroRepasse = 'todas' | 'apuradas' | 'previstas';

type Meta = { professor: string; feitos: number; total: number; vencidos: number };
type Repasses = {
    somas: { repassePrevisto: number; repasseApurado: number };
    resultados: { id: number; aluno: string; materia: string; data: string; repasse: number; previsao: boolean }[];
    temMais: boolean;
    total: number;
};

function useRelatorio<T>(painel: string, mes: string, revisao: number, offset = 0, habilitado = true, filtroRepasse: FiltroRepasse = 'todas') {
    const chave = new URLSearchParams({ painel, mes, offset: String(offset), revisao: String(revisao), filtroRepasse }).toString();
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
    alternarTema: () => void; escuro: boolean; trocarFoto: () => void; abrirPush?: () => void;
    onPerfilAtualizado: (perfil: PerfilAdmin) => void; unidades: UnidadeAdmin[];
    professores: ProfessorAdmin[]; alunos: AlunoAdmin[]; operacao: OperacaoR4; notificacoes: ReactNode;
}) {
    const hoje = obterAgoraBahia().dataISO;
    const [aba, setAba] = useState<AbaProfessor>('inicio');
    const [filtroFeedback, setFiltroFeedback] = useState<FiltroFeedback>('faltam');
    const [acaoFeedbackAberta, setAcaoFeedbackAberta] = useState<number | null>(null);
    const painel = useRef<HTMLElement>(null);
    const dialogoSaida = useRef<HTMLDialogElement>(null);
    const pedirSaida = () => dialogoSaida.current?.showModal();
    const tituloFeedbacks = useRef<HTMLHeadingElement>(null);
    const [mesExpandido, setMesExpandido] = useState(false);
    const reduzido = useReducedMotion();
    const transicaoInicio = reduzido ? { duration: 0 } : molaInicio;
    const toqueInicio = reduzido ? undefined : { scale: 0.97 };
    const [dia, setDia] = useState(hoje);
    const [diaBloqueio, setDiaBloqueio] = useState<string | null>(null);
    const [bloqueioEditando, setBloqueioEditando] = useState<BloqueioAdmin | null>(null);
    const [selecionada, setSelecionada] = useState<{ aula: AgendamentoAdmin; iniciarNoFeedback?: boolean } | null>(null);
    const [revisao, setRevisao] = useState(0);
    const [offset, setOffset] = useState(0);
    const [filtroRepasse, setFiltroRepasse] = useState<FiltroRepasse>('todas');
    const [ocultarValores, setOcultarValores] = useState(false);
    const metas = useRelatorio<{ metas: Meta[] }>('metas', mes, revisao, 0, aba === 'inicio');
    const repasses = useRelatorio<Repasses>('recepcao', mes, revisao, offset, aba === 'valores' && operacao.exibirRepasses, filtroRepasse);
    const inicioMes = mes + '-01';
    const dataMes = new Date(inicioMes + 'T12:00:00Z');
    const inicioGrade = adicionarDiasISO(inicioMes, -((dataMes.getUTCDay() + 6) % 7));
    const aulasPorDia = new Map<string, AgendamentoAdmin[]>();
    const totaisPorDia = new Map<string, number>();
    for (const aula of aulas) {
        const grupo = aulasPorDia.get(aula.data) ?? [];
        grupo.push(aula);
        aulasPorDia.set(aula.data, grupo);
        if (estadoNaAgenda(aula.status) !== 'cancelado') {
            totaisPorDia.set(aula.data, (totaisPorDia.get(aula.data) ?? 0) + 1);
        }
    }
    const dataAtiva = dia.startsWith(mes) ? dia : inicioMes;
    const inicioSemana = adicionarDiasISO(dataAtiva, -((new Date(dataAtiva + 'T12:00:00Z').getUTCDay() + 6) % 7));
    const aulasDoDia = aulasPorDia.get(dataAtiva) ?? [];
    const diasBloqueados = new Set(bloqueios.map(({ data }) => data));
    const bloqueiosDoDia = [...new Map(bloqueios.filter(({ data }) => data === dataAtiva).map((bloqueio) => [
        JSON.stringify([bloqueio.hora_inicio, bloqueio.hora_fim, bloqueio.motivo, bloqueio.descricao, bloqueio.origem]),
        bloqueio,
    ])).values()];
    const aulasDeFeedback: Record<FiltroFeedback, AgendamentoAdmin[]> = { faltam: [], feitos: [] };
    if (aba === 'feedbacks') {
        for (const aula of aulas) {
            if (aula.data <= hoje && obterMetaStatusR4(aula.status).valor === 'realizado') {
                aulasDeFeedback[aula.feedback_feito === true ? 'feitos' : 'faltam'].push(aula);
            }
        }
    }
    const somasMes = repasses?.dados?.somas;
    const formatarRepasse = (valor: number) => ocultarValores ? 'R$ •••••' : real.format(valor);
    const textoSecundarioValores = escuro ? 'text-slate-300' : 'text-slate-600';
    const tomApurado = escuro ? 'border-emerald-400/25 bg-emerald-400/10 text-emerald-200' : 'border-emerald-200 bg-emerald-50/85 text-emerald-800';
    const tomPrevisto = escuro ? 'border-sky-400/25 bg-sky-400/10 text-[#38BDF8]' : 'border-sky-200 bg-sky-50/85 text-sky-800';
    const estados = [...new Set(aulas.map((aula) => estadoNaAgenda(aula.status)))];
    const nomeCurto = perfil.nome.trim().split(/\s+/)[0];
    const corStatus = (estado: (typeof estados)[number]) =>
        estado === 'realizado' ? '#65a30d' : operacao.status[estado]?.cor || CORES_STATUS_R4[estado];

    function mudarMes(novo: string, novoDia?: string) {
        if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(novo)) return;
        setAcaoFeedbackAberta(null);
        onMes(novo);
        setDia(novoDia ?? (hoje.startsWith(novo) ? hoje : novo + '-01'));
        setOffset(0);
    }

    function navegar(direcao: number) {
        const data = new Date(dataMes);
        data.setUTCMonth(data.getUTCMonth() + direcao);
        mudarMes(data.toISOString().slice(0, 7));
    }

    function navegarInicio(direcao: number) {
        if (mesExpandido) {
            navegar(direcao);
            return;
        }
        const destino = adicionarDiasISO(dataAtiva, direcao * 7);
        if (destino.startsWith(mes)) setDia(destino);
        else mudarMes(destino.slice(0, 7), destino);
    }

    function selecionarFiltroFeedback(filtro: FiltroFeedback) {
        if (filtro === filtroFeedback) return;
        setFiltroFeedback(filtro);
        setAcaoFeedbackAberta(null);
    }

    function abrirAba(proxima: AbaProfessor, filtro?: FiltroFeedback) {
        if (filtro) selecionarFiltroFeedback(filtro);
        if (proxima === aba) return;
        setAcaoFeedbackAberta(null);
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

    async function atualizarBloqueio(data: string) {
        if (data.startsWith(mes)) {
            setDia(data);
            await atualizar();
        } else {
            mudarMes(data.slice(0, 7), data);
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
                <div className={css.tituloInicio}>
                    <h2 id="agenda-professor"><CalendarDays size={19} aria-hidden="true" /> Minha agenda</h2>
                    <div className="flex flex-wrap gap-2">
                        <motion.button type="button" className={css.pilulaInicio} whileTap={toqueInicio}
                            onClick={() => mudarMes(hoje.slice(0, 7), hoje)}>Hoje</motion.button>
                        {perfil.professor_id && <motion.button type="button" className={css.bloquearInicio} whileTap={toqueInicio}
                            onClick={() => setDiaBloqueio(dataAtiva < hoje ? hoje : dataAtiva)}>
                            <Plus size={15} aria-hidden="true" /> Bloquear horário
                        </motion.button>}
                    </div>
                </div>
                <div className={css.navegacaoInicio}>
                    <motion.button type="button" className={css.pilulaInicio} whileTap={toqueInicio}
                        aria-label={mesExpandido ? 'Mês anterior' : 'Semana anterior'} onClick={() => navegarInicio(-1)}><ChevronLeft size={17} /></motion.button>
                    <motion.button type="button" className={css.pilulaInicio} whileTap={toqueInicio}
                        aria-expanded={mesExpandido} aria-controls="mapa-mensal-professor" onClick={() => setMesExpandido(!mesExpandido)}>
                        <CalendarDays size={15} aria-hidden="true" />
                        <span className="capitalize">{mesExtenso.format(dataMes)}</span>
                        <motion.span animate={{ rotate: mesExpandido ? 180 : 0 }} transition={transicaoInicio}><ChevronDown size={14} /></motion.span>
                    </motion.button>
                    <motion.button type="button" className={css.pilulaInicio} whileTap={toqueInicio}
                        aria-label={mesExpandido ? 'Próximo mês' : 'Próxima semana'} onClick={() => navegarInicio(1)}><ChevronRight size={17} /></motion.button>
                </div>
                <motion.div drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragMomentum={false}
                    dragElastic={reduzido ? 0 : 0.12} dragTransition={{ bounceStiffness: 380, bounceDamping: 30 }}
                    className={css.areaCalendario}
                    onDragEnd={(_, { offset }) => {
                        if (offset.y > 38) setMesExpandido(true);
                        if (offset.y < -38) setMesExpandido(false);
                    }}>
                    <LayoutGroup>
                        <div className={css.semanaInicio} aria-label="Calendário semanal">
                            {diasSemana.map((rotulo, indice) => {
                                const data = adicionarDiasISO(inicioSemana, indice);
                                const ativa = data === dataAtiva;
                                const quantidade = totaisPorDia.get(data) ?? 0;
                                const bloqueado = diasBloqueados.has(data);
                                const disponivel = !carregando && !erro && data.startsWith(mes);
                                const texto = disponivel ? `${quantidade} ${quantidade === 1 ? 'aula' : 'aulas'}` : '—';
                                return <motion.button key={data} type="button" className={css.diaInicio} whileTap={toqueInicio}
                                    aria-pressed={ativa} aria-current={data === hoje ? 'date' : undefined}
                                    aria-label={`${rotulo}, ${formatarDataBR(data)}${disponivel ? ', ' + texto : ''}${bloqueado ? ', com bloqueio' : ''}`}
                                    onClick={() => data.startsWith(mes) ? setDia(data) : mudarMes(data.slice(0, 7), data)}>
                                    {ativa && <motion.span layoutId={reduzido ? undefined : 'dia-ativo-professor'} className={css.diaAtivoInicio} transition={transicaoInicio} />}
                                    <span>{rotulo}</span><strong>{Number(data.slice(-2))}</strong>
                                    <small aria-hidden="true">{disponivel && quantidade === 0 ? null : texto}</small>
                                </motion.button>;
                            })}
                        </div>
                    </LayoutGroup>
                    <div id="mapa-mensal-professor">
                        <AnimatePresence initial={false}>
                            {mesExpandido && <motion.div key="mapa" initial={reduzido ? false : { height: 0, opacity: 0 }}
                                animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                                transition={transicaoInicio} className="overflow-hidden">
                                <div className={css.barra}>
                                    <label className="text-xs font-semibold">Ir para o mês{' '}
                                        <input type="month" value={mes} onChange={(e) => mudarMes(e.target.value)} className="rounded-lg border border-[var(--linha)] px-2 py-1" />
                                    </label>
                                    {(estados.length > 0 || diasBloqueados.size > 0) && <ul className={css.legenda} aria-label="Legenda da agenda">
                                        {estados.map((estado) => <li key={estado}><i style={{ backgroundColor: corStatus(estado) }} />{obterMetaStatusR4(estado).rotulo}</li>)}
                                        {diasBloqueados.size > 0 && <li><i className="bg-amber-500" /> Bloqueio</li>}
                                    </ul>}
                                </div>
                                <div className={css.calendario} aria-label="Calendário mensal">
                                    {diasSemana.map((semana) => <span className={css.diaSemana} key={semana}>{semana}</span>)}
                                    {Array.from({ length: 42 }, (_, indice) => {
                                        const data = adicionarDiasISO(inicioGrade, indice);
                                        const dentro = data.startsWith(mes);
                                        const marcacoes = aulasPorDia.get(data) ?? [];
                                        const cores = [...new Set(marcacoes.map((aula) => estadoNaAgenda(aula.status)))];
                                        const total = totaisPorDia.get(data) ?? 0;
                                        const textoTotal = `${total} ${total === 1 ? 'aula' : 'aulas'}`;
                                        return <motion.button whileTap={toqueInicio} type="button" key={data} className={css.celula} data-fora={!dentro} aria-current={data === hoje ? 'date' : undefined}
                                            aria-pressed={data === dataAtiva} aria-label={`${formatarDataBR(data)}${dentro && !carregando && !erro ? ', ' + textoTotal : ''}${diasBloqueados.has(data) ? ', com bloqueio' : ''}`}
                                            onClick={() => dentro ? setDia(data) : mudarMes(data.slice(0, 7), data)}>
                                            <span className={css.numeroDia}>{Number(data.slice(-2))}</span>
                                            {total > 0 && <small className={css.totalAulas} aria-hidden="true">{textoTotal}</small>}
                                            <span className={css.marcas} aria-hidden="true">
                                                {cores.map((estado) => <i key={estado} style={{ backgroundColor: corStatus(estado) }} />)}
                                                {diasBloqueados.has(data) && <i className="bg-amber-500" />}
                                            </span>
                                        </motion.button>;
                                    })}
                                </div>
                            </motion.div>}
                        </AnimatePresence>
                    </div>
                    <button type="button" className={css.alcaInicio} aria-expanded={mesExpandido} aria-controls="mapa-mensal-professor"
                        aria-label={mesExpandido ? 'Recolher calendário' : 'Expandir calendário'}
                        onClick={() => setMesExpandido(!mesExpandido)}><span /></button>
                </motion.div>
                <div className={css.timelineInicio} aria-busy={carregando}>
                    <h3>Aulas de {formatarDataBR(dataAtiva)}</h3>
                    {carregando ? <ModuleLoadingState title="Carregando aulas…..." /> : erro ?
                        <p role="alert">{erro} <button type="button" onClick={() => void atualizarTudo()}>Tentar novamente</button></p> :
                        aulasDoDia.length === 0 ? <p>Nenhuma aula neste dia.</p> :
                            <div key={dataAtiva}>{[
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
                                    <ul className="grid gap-2.5">{aulasGrupo.map((aula, indice) => {
                                        const status = obterMetaStatusR4(aula.status);
                                        return <motion.li key={aula.id} initial={reduzido ? false : { opacity: 0, y: 10 }}
                                            animate={{ opacity: 1, y: 0 }} transition={{ ...transicaoInicio, delay: reduzido ? 0 : Math.min(indice, 10) * 0.035 }}>
                                            <motion.button type="button" whileTap={toqueInicio} className={css.aulaInicio} onClick={() => setSelecionada({ aula })}>
                                                <span className={css.horaInicio}><strong>{(aula.hora_inicio || aula.horario).slice(0, 5)}</strong>
                                                    {aula.hora_fim && <small>{aula.hora_fim.slice(0, 5)}</small>}</span>
                                                <span className={css.cartaoAulaInicio}>
                                                    <span className={css.identidadeAulaInicio}>
                                                        <span className={css.iconeAulaInicio}><BookOpen size={17} aria-hidden="true" /></span>
                                                        <span className="min-w-0"><strong className="block break-words">{aula.nome_aluno}</strong>
                                                            <small className="block break-words">{[aula.materia, aula.unidade_nome].filter(Boolean).join(' • ')}</small></span>
                                                    </span>
                                                    <span className={css.rodapeAulaInicio}>
                                                        <span className={css.situacaoInicio}><i style={{ backgroundColor: corStatus(status.valor) }} />{status.rotulo}</span>
                                                        <span className={css.acaoAulaInicio}>{status.valor === 'realizado'
                                                            ? aula.feedback_feito ? 'Feedback Feito' : 'Ver aula'
                                                            : 'Detalhes'} <ChevronRight size={13} aria-hidden="true" /></span>
                                                    </span>
                                                </span>
                                            </motion.button>
                                        </motion.li>;
                                    })}</ul>
                                </section>;
                            })}</div>}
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

            <div className={css.resumos}>
                <section aria-labelledby="feedback-professor">
                    <h2 id="feedback-professor">Meta de feedbacks</h2>
                    {!metas ? <ModuleLoadingState title="Carregando meta…..." /> : metas.erro ?
                        <p role="alert">{metas.erro} <button type="button" onClick={() => setRevisao((valor) => valor + 1)}>Tentar novamente</button></p> :
                        metas.dados?.metas[0] ? <MetaFeedbackR4 {...metas.dados.metas[0]} compacto animado onFiltrar={(filtro) => abrirAba('feedbacks', filtro)} /> : <p>Nenhuma aula realizada neste mês.</p>}
                </section>
            </div>
            <div className="flex justify-center pb-2">
                <DiscordTopicsButton />
            </div>
        </div>}

        {aba === 'bloqueios' && <BloqueiosProfessorR4 key={mes} mes={mes} bloqueios={bloqueios} escuro={escuro}
            carregando={carregando} erro={erro} seletorMes={seletorMes}
            onNovo={perfil.professor_id ? () => setDiaBloqueio(dataAtiva < hoje ? hoje : dataAtiva) : undefined}
            onEditar={setBloqueioEditando} onAtualizar={atualizar} />}

        {aba === 'valores' && <section aria-labelledby="repasse-professor"
            className={`grid gap-5 ${entradaSecao} ${escuro ? 'text-slate-100' : 'text-slate-900'}`}>
            <header className="flex flex-wrap items-center justify-between gap-3">
                <h2 id="repasse-professor" className="text-lg font-bold">Valores das minhas aulas</h2>
                {operacao.exibirRepasses && seletorMes}
            </header>

            {!operacao.exibirRepasses ? <p>A consulta de valores está indisponível para este perfil.</p> : <>
                <section aria-label="Resumo de repasses do mês" className={`rounded-2xl border bg-linear-to-br p-4 shadow-sm sm:p-6 ${
                    escuro ? 'border-sky-500/30 from-[#151E32] to-[#0F172A]' : 'border-sky-200 from-sky-50 to-slate-100'
                }`}>
                    <div className="mb-4 flex items-start justify-between gap-3">
                        <div>
                            <h3 className={`text-sm font-semibold ${textoSecundarioValores}`}>Total do mês</h3>
                            <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums sm:text-4xl">
                                {somasMes ? ocultarValores ? 'R$ •••••' : <ContadorProfessor valor={somasMes.repasseApurado + somasMes.repassePrevisto} formatar={real.format} /> : '—'}
                            </p>
                        </div>
                        <button type="button" aria-label={ocultarValores ? 'Exibir valores' : 'Ocultar valores'}
                            title={ocultarValores ? 'Exibir valores' : 'Ocultar valores'}
                            onClick={() => setOcultarValores((oculto) => !oculto)}
                            className={`grid size-11 shrink-0 place-items-center rounded-xl border hover:brightness-110 ${movimento} ${
                                escuro ? 'border-sky-500/30 bg-sky-400/10 text-sky-300' : 'border-sky-200 bg-white/80 text-sky-800'
                            }`}>
                            {ocultarValores ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
                        </button>
                    </div>
                    <dl className="grid grid-cols-2 gap-2 sm:gap-3">
                        {([
                            { titulo: 'Repasse apurado', valor: somasMes?.repasseApurado, Icone: CircleCheck, cor: tomApurado },
                            { titulo: 'Repasse previsto', valor: somasMes?.repassePrevisto, Icone: Clock3, cor: tomPrevisto },
                        ]).map(({ titulo, valor, Icone, cor }) => <div key={titulo} className={`min-w-0 rounded-xl border p-2.5 sm:p-3 ${cor}`}>
                            <dt className="flex flex-wrap items-center gap-1.5 text-xs font-medium sm:text-sm">
                                <Icone size={15} aria-hidden="true" />{titulo}
                            </dt>
                            <dd className="mt-1 text-sm font-bold break-words tabular-nums sm:text-xl">
                                {valor === undefined ? '—' : ocultarValores ? 'R$ •••••' : <ContadorProfessor valor={valor} formatar={real.format} />}
                            </dd>
                        </div>)}
                    </dl>
                </section>

                <section aria-labelledby="extrato-professor" className="grid gap-3">
                    <h3 id="extrato-professor" className="text-base font-bold">Valores por aula</h3>
                    <div role="group" aria-label="Filtrar valores por aula" className="flex flex-wrap gap-2">
                        {([
                            ['todas', 'Todas'], ['apuradas', 'Apuradas'], ['previstas', 'Previstas'],
                        ] as const).map(([filtro, rotulo]) => <motion.button whileTap={toqueInicio} key={filtro} type="button" aria-pressed={filtroRepasse === filtro}
                            onClick={() => { if (filtroRepasse !== filtro) { setFiltroRepasse(filtro); setOffset(0); } }}
                            className={`relative isolate min-h-10 cursor-pointer rounded-full border px-3.5 text-sm font-semibold transition-colors duration-200 ease-in-out active:scale-[0.98] ${
                                filtroRepasse === filtro
                                    ? escuro ? 'border-sky-400 text-[#0B0F19]' : 'border-sky-700 text-white'
                                    : escuro ? 'border-slate-700 bg-[#151E32] text-slate-200 '
                                        : 'border-slate-200 bg-white text-slate-700 '
                            }`}>{filtroRepasse === filtro && <IndicadorProfessor id="repasseProfessor" className={escuro ? 'bg-[#38BDF8]' : 'bg-sky-700'} />}{rotulo}</motion.button>)}
                    </div>

                    {!repasses ? <ModuleLoadingState title="Carregando valores..." /> : repasses.erro ?
                        <p role="alert">{repasses.erro}{' '}
                            <button type="button" className={`underline ${movimento}`} onClick={() => setRevisao((valor) => valor + 1)}>Tentar novamente</button>
                        </p> : repasses.dados && <>
                            {repasses.dados.resultados.length ? <ul className="grid gap-2.5">
                                {repasses.dados.resultados.map((item, indice) => {
                                    const cor = item.previsao ? tomPrevisto : tomApurado;
                                    return <motion.li key={item.id} initial={reduzido ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ ...transicaoInicio, delay: reduzido ? 0 : Math.min(indice, 10) * 0.035 }} whileTap={reduzido ? undefined : { scale: 0.98 }} className={`relative flex min-w-0 items-start gap-2.5 overflow-hidden rounded-xl border py-3 pl-3.5 pr-3 transition-[color,background-color,transform] duration-200 ease-out active:scale-[0.98] motion-reduce:transition-none sm:gap-3 sm:p-4 ${
                                        escuro ? 'border-slate-700 bg-[#151E32]' : 'border-slate-200 bg-white'
                                    }`}>
                                        <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-1 ${item.previsao ? 'bg-[#38BDF8]' : 'bg-emerald-500'}`} />
                                        <span className={`grid size-8 shrink-0 place-items-center rounded-lg border sm:size-10 ${cor}`}>
                                            <BookOpen size={16} aria-hidden="true" />
                                        </span>
                                        <div className="min-w-0 flex-1">
                                            <p className="break-words text-sm font-bold">{item.aluno || 'Aluno'}</p>
                                            <p className={`break-words text-xs ${textoSecundarioValores}`}>{item.materia}</p>
                                            <time dateTime={item.data} className={`text-xs ${textoSecundarioValores}`}>{formatarDataBR(item.data)}</time>
                                        </div>
                                        <div className="grid shrink-0 justify-items-end gap-1.5 text-right">
                                            <strong className="whitespace-nowrap text-sm tabular-nums">{formatarRepasse(item.repasse)}</strong>
                                            <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${cor}`}>
                                                <span aria-hidden="true">•</span> {item.previsao ? 'Previsto' : 'Apurado'}
                                            </span>
                                        </div>
                                    </motion.li>;
                                })}
                            </ul> : <p className={textoSecundarioValores}>{filtroRepasse === 'todas' ? 'Nenhum lançamento neste mês.' : 'Nenhum lançamento para este filtro.'}</p>}
                            {(offset > 0 || repasses.dados.temMais) && <div className={css.paginacao}>
                                <button type="button" disabled={!offset} className={movimento} onClick={() => setOffset(offset - 50)}>Anterior</button>
                                <span>Página {offset / 50 + 1}</span>
                                <button type="button" disabled={!repasses.dados.temMais} className={movimento} onClick={() => setOffset(offset + 50)}>Próxima</button>
                            </div>}
                        </>}
                </section>
            </>}
        </section>}

        {aba === 'feedbacks' && <section aria-labelledby="feedbacks-professor"
            className={`grid gap-4 ${entradaSecao} ${escuro ? 'text-slate-100' : 'text-slate-900'}`}>
            <header className="flex flex-wrap items-center justify-between gap-3">
                <h2 id="feedbacks-professor" ref={tituloFeedbacks} tabIndex={-1} className="text-lg font-bold">Feedbacks das minhas aulas</h2>
                {seletorMes}
            </header>
            <div role="group" aria-label="Filtrar feedbacks" className={`relative isolate grid grid-cols-2 rounded-xl border p-1 ${
                escuro ? 'border-slate-700 bg-[#151E32]' : 'border-slate-200 bg-slate-100'
            }`}>
                {([
                    ['faltam', 'Faltam'], ['feitos', 'Feitos'],
                ] as const).map(([filtro, rotulo]) => <motion.button whileTap={toqueInicio} key={filtro} type="button" aria-pressed={filtroFeedback === filtro}
                    onClick={() => selecionarFiltroFeedback(filtro)}
                    className={`relative isolate min-h-11 cursor-pointer rounded-lg px-2 text-sm font-semibold transition-colors duration-200 ease-in-out
                        motion-safe:active:scale-[0.98] motion-reduce:transition-none focus-visible:outline-2 focus-visible:-outline-offset-2
                        ${filtroFeedback === filtro
                        ? escuro ? 'text-[#0B0F19] focus-visible:outline-slate-900' : 'text-white focus-visible:outline-white'
                        : escuro ? 'text-slate-300 hover:text-sky-300 focus-visible:outline-sky-400' : 'text-slate-700 hover:text-sky-800 focus-visible:outline-sky-700'}`}>
                    {filtroFeedback === filtro && <IndicadorProfessor id="feedbackProfessor" className={escuro ? 'bg-[#38BDF8]' : 'bg-sky-700'} />}{rotulo}{!carregando && !erro && <> (<ContadorProfessor valor={aulasDeFeedback[filtro].length} />)</>}
                </motion.button>)}
            </div>
            {carregando ? <ModuleLoadingState title="Carregando aulas..." /> : erro ?
                <p role="alert">{erro}{' '}
                    <button type="button" className={`cursor-pointer underline ${movimento}`} onClick={() => void atualizarTudo()}>
                        Tentar novamente
                    </button>
                </p> : aulasDeFeedback[filtroFeedback].length ? <ul key={filtroFeedback} className={`grid gap-3 ${entradaSecao}`}>
                    {aulasDeFeedback[filtroFeedback].map((aula, indice) => <CardFeedbackProfessorR4 indice={indice} key={aula.id}
                        aula={aula} escuro={escuro} revelado={acaoFeedbackAberta === aula.id}
                        onRevelar={(revelar) => setAcaoFeedbackAberta(revelar ? aula.id : null)}
                        onAbrir={() => {
                            setAcaoFeedbackAberta(null);
                            setSelecionada({ aula, iniciarNoFeedback: true });
                        }} />)}
                </ul> : <p className={escuro ? 'text-slate-300' : 'text-slate-600'}>
                    {filtroFeedback === 'feitos' ? 'Nenhum feedback feito neste mês.' : 'Nenhum feedback pendente neste mês.'}
                </p>}
        </section>}

        {aba === 'perfil' && <>
            <PerfilProfessorR4 perfil={perfil} onSalvo={onPerfilAtualizado}
                trocarFoto={trocarFoto} abrirPush={abrirPush} pedirSaida={pedirSaida} />
            <div className="flex justify-center pb-2">
                <GitHubStarButton />
            </div>
        </>}

        <ConfirmarSaidaProfessorR4 dialogo={dialogoSaida} sair={sair} />
        <nav aria-label="Navegação do professor" className="fixed inset-x-0 bottom-0 z-10 border-t border-[var(--linha)] bg-[var(--r4-painel)] pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_22px_rgba(0,0,0,0.09)]">
            <ul className="mx-auto grid max-w-lg grid-cols-5 gap-1 px-[max(0.5rem,env(safe-area-inset-left),env(safe-area-inset-right))] py-1.5">
                {abas.map(({ id, rotulo, Icone }) => <li key={id}>
                    <motion.button whileTap={reduzido ? undefined : { scale: 0.92 }} type="button" onClick={() => abrirAba(id)} aria-current={aba === id ? 'page' : undefined}
                        className={`relative isolate mx-auto flex min-h-12 w-full min-w-0 max-w-24 flex-col items-center justify-center gap-1 rounded-xl px-0.5 py-1.5 text-[11px] leading-tight whitespace-nowrap font-semibold text-[var(--muted)] hover:bg-[var(--suave)] aria-[current=page]:text-[var(--r4-botao-texto)] ${movimento}`}>
                        {aba === id && <IndicadorProfessor id="professorBottomNavActive" className="bg-[var(--r4-botao)]" />}
                        <Icone size={20} aria-hidden="true" />
                        {rotulo}
                    </motion.button>
                </li>)}
            </ul>
        </nav>
        {(diaBloqueio || bloqueioEditando) && perfil.professor_id && <ModalBloqueioR4
            gaveta escuro={escuro} professorIdInicial={perfil.professor_id} professorNome={perfil.nome}
            dataInicial={diaBloqueio ?? bloqueioEditando?.data ?? hoje} bloqueio={bloqueioEditando ?? undefined}
            onFechar={() => { setDiaBloqueio(null); setBloqueioEditando(null); }} onSalvo={atualizarBloqueio} />}
        <ModalDetalhesAulaR4 gaveta aula={selecionada?.aula ?? null} iniciarNoFeedback={selecionada?.iniciarNoFeedback} roleUsuario="professor" unidades={unidades} professores={professores}
            alunos={alunos} escuro={escuro} onFecharAction={() => setSelecionada(null)} onAtualizadoAction={atualizarTudo} />
    </main>;
}
