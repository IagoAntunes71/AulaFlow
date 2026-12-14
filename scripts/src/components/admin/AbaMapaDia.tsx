'use client';
import ModuleLoadingState, { useModuleEntryLoading } from '@/components/ui/ModuleLoadingState';
import { useTituloAbaR4 } from '@/lib/use-titulo-aba-r4';
import { corAgendaAluno } from '@/lib/cor-agenda-aluno';
import type { CSSProperties } from 'react';
import ModalDistribuicaoUnidades from './ModalDistribuicaoUnidades';
import { agruparProfessoresMapa, chaveProfessorMapa, type DistribuicoesMapa } from './distribuicao-mapa';
import LogoR4 from '@/components/LogoR4';
import { useLayoutR4 } from './EditorLayoutR4';
import { useTextoR4 } from '@/components/TextosInterfaceR4';

import { materiaBase, materiasBase } from '@/lib/materia-aula';
import { useOperacaoR4 } from './OperacaoPainelR4';
import { CORES_STATUS_R4, podeOperacao } from '@/lib/operacao-r4';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { enderecoMapa } from '@/lib/admin-navegacao';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ArrowRightLeft,
    Ban,
    Building2,
    Calendar,
    CalendarPlus,
    BookOpen,
    ChevronLeft,
    ChevronRight,
    GraduationCap,
    Lock,
    Pencil,
    RotateCcw,
    Plus,
    Settings2,
    SlidersHorizontal,
    Trash2,
    User,
    X,
} from 'lucide-react';
import { CORES_MAPA_R4, FUNDOS_STATUS_MAPA_R4, textoSobreCorMapa } from '@/lib/visual-mapa';
import { RoleSistema } from '@/lib/admin-auth';
import {
    obterMetaStatusR4,
} from '@/lib/agenda-status-r4';
import { filtrarMateriasVisiveis } from '@/lib/cliente-helpers';
import { adicionarDiasISO, horaParaMinutos, minutosParaHora } from '@/lib/horarios-reforco';
import {
    distribuirSobreposicoes,
    intervaloAula,
    intervaloBloqueio,
    relogioBahia,
    consolidarBloqueiosMapa,
} from './mapa-dia-horarios';
import styles from './MapaDia.module.css';
import ModalDetalhesAulaR4 from './ModalDetalhesAulaR4';
import ModalNovoAgendamentoR4 from './ModalNovoAgendamentoR4';
import ModalBloqueioR4 from './ModalBloqueioR4';
import ToastClinCareR4, { type NotificacaoClinCare } from './ToastClinCareR4';
import {
    AgendamentoAdmin,
    AlunoAdmin,
    BloqueioAdmin,
    ProfessorAdmin,
    TemaClasses,
    UnidadeAdmin,
    formatarDataBR,
    obterIniciais,
} from './types';

const LARGURA_COLUNA_MAPA = 272;
const FUNDOS_SOLIDOS_MAPA: Record<string, string> = { ...FUNDOS_STATUS_MAPA_R4, confirmado: '#B2F29D', agendado: '#00E5FA' };

function escurecerCorSolida(cor: string) {
    const canais = [1, 3, 5].map((indice) =>
        Math.round(Number.parseInt(cor.slice(indice, indice + 2), 16) * 0.85).toString(16).padStart(2, '0'));
    return '#' + canais.join('');
}

function obterHojeISO() {
    return relogioBahia().data;
}

function datasComVizinhos(datasVisiveis: readonly string[], periodo: readonly string[]) {
    const dias = new Set(datasVisiveis);
    for (const data of [adicionarDiasISO(periodo[0], -1), adicionarDiasISO(periodo[periodo.length - 1], 1)]) {
        if (dias.size < 366 && /^\d{4}-\d{2}-\d{2}$/.test(data)) dias.add(data);
    }
    return [...dias].sort().join(',');
}

function correspondeProfessor(
    item: { professor_id: number | null; professor_grupo_professor?: string | null },
    professor: ProfessorAdmin,
) {
    return item.professor_id === professor.id ||
        Boolean(professor.grupo_professor && item.professor_grupo_professor === professor.grupo_professor);
}

function formatarDiaCurtoPT(dataISO: string): string {
    const [ano, mes, dia] = dataISO.split('-').map(Number);
    if (!ano || !mes || !dia) return dataISO;
    const dt = new Date(ano, mes - 1, dia);
    const dias = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
    return `${dias[dt.getDay()]} ${String(dia).padStart(2, '0')}/${String(mes).padStart(2, '0')}`;
}

function formatarDataExtensoPT(dataISO: string): string {
    const [ano, mes, dia] = dataISO.split('-').map(Number);
    if (!ano || !mes || !dia) return dataISO;
    const dt = new Date(ano, mes - 1, dia);
    const diasSemana = [
        'Domingo',
        'Segunda-feira',
        'Terça-feira',
        'Quarta-feira',
        'Quinta-feira',
        'Sexta-feira',
        'Sábado',
    ];
    const meses = [
        'Jan.',
        'Fev.',
        'Mar.',
        'Abr.',
        'Mai.',
        'Jun.',
        'Jul.',
        'Ago.',
        'Set.',
        'Out.',
        'Nov.',
        'Dez.',
    ];
    return `${diasSemana[dt.getDay()]}, ${String(dia).padStart(2, '0')} de ${
        meses[dt.getMonth()]
    } de ${ano}`;
}

function renderAvatar(prof: ProfessorAdmin) {
    return <>
        {obterIniciais(prof.nome)}
        {prof.foto_url && <img key={prof.foto_url} src={prof.foto_url} alt="" loading="lazy"
                               onError={(evento) => { evento.currentTarget.hidden = true; }} />}
    </>;
}

function duracaoDaAula(aula: AgendamentoAdmin) {
    const intervalo = intervaloAula(aula);
    return intervalo.fim - intervalo.inicio;
}

function modalidadeExibida(aula: AgendamentoAdmin) {
    const modalidade = aula.modalidade_repasse;
    if (modalidade === '50' || modalidade === '100' || modalidade === '50 X' || modalidade === '100 X') return modalidade;
    return duracaoDaAula(aula) >= 100 ? '100' : '50';
}

function formatarIntervaloCard(aula: AgendamentoAdmin): string {
    const ini = aula.hora_inicio || (aula.horario || '').slice(0, 5);
    if (!ini) return '';
    const dur = aula.duracao_minutos || 100;
    const fim = aula.hora_fim || minutosParaHora(horaParaMinutos(ini) + dur);
    return `${ini} – ${fim}`;
}

function normalizarTextoComparacao(valor: string): string {
    return String(valor || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase();
}

function formatarMotivoBloqueio(motivo: string): string {
    const limpo = String(motivo || '')
        .replace(/^(?:bloqueio\s*[-•:]\s*)+/i, '')
        .trim();
    return limpo ? `Bloqueio • ${limpo}` : 'Bloqueio';
}

interface OpcaoServicoTransferencia {
    id: string;
    materia: string;
    duracao: number;
    label: string;
}

interface TransferenciaPendente {
    aula: AgendamentoAdmin;
    professorDestino: ProfessorAdmin;
    novaData: string;
    novoHorario: string;
    novoHorarioFim: string;
    materiaIncompativel: boolean;
    opcoesServico: OpcaoServicoTransferencia[];
}

interface DragPreviewEstado {
    aula: AgendamentoAdmin;
    targetChave: string;
    targetProfessorId: number;
    targetData: string;
    startMinutes: number;
    endMinutes: number;
    durationMinutes: number;
    startTime: string;
    endTime: string;
}

interface HoverCardEstado {
    aula: AgendamentoAdmin;
    x: number;
    y: number;
}

export default function AbaMapaDia({
                                       roleUsuario = 'admin',
                                       carregandoPainel = false, datasCarregadas, erroPainel,
                                       professorTravadoId = null,
                                       unidades,
                                       professores,
                                       alunos,
                                       agendamentos,
                                       bloqueios,
                                       escuro,
                                       classes,
                                       modoTelaCheia = false,
                                       onRecarregarDadosAction,
                                       onDatasMapaChange,
                                   }: {
    roleUsuario?: RoleSistema;
    carregandoPainel?: boolean;
    datasCarregadas?: string;
    erroPainel?: string;
    professorTravadoId?: number | null;
    unidades: UnidadeAdmin[];
    professores: ProfessorAdmin[];
    alunos: AlunoAdmin[];
    agendamentos: AgendamentoAdmin[];
    bloqueios: BloqueioAdmin[];
    escuro: boolean;
    classes: TemaClasses;
    modoTelaCheia?: boolean;
    onDatasMapaChange: (datas: string) => void;
    onRecarregarDadosAction: () => Promise<void>;
}) {
    const textoR4 = useTextoR4();
    const { clsCard, clsSubCard, clsTitulo, clsSubtexto } = classes;
    const { cfg } = useOperacaoR4();
    const inicioMapa = 8 * 60;
    const fimMapa = Math.max(21, cfg.ultimaHora + 1) * 60;
    const [apresentacao, setApresentacao] = useState(false);
    const [somenteComAula, setSomenteComAula] = useState(false);
    const [nomeCompleto, setNomeCompleto] = useState(false);
    const [corAluno, setCorAluno] = useState(false);
    const [ocultarCanceladas, setOcultarCanceladas] = useState(false);
    const [copiando, setCopiando] = useState(false);
    const [mensagemCopia, setMensagemCopia] = useState('');
    const [manuais, setManuais] = useState<number[] | null>(null);
    const [rascunhoManual, setRascunhoManual] = useState<number[]>([]);
    const [unidadeManual, setUnidadeManual] = useState<number | 'todas'>('todas');
    const dialogoManual = useRef<HTMLDialogElement>(null);
    const gradeImagem = useRef<HTMLDivElement>(null);
    const [ocultos, setOcultos] = useState<number[]>([]);
    const [semanaExpandida, setSemanaExpandida] = useState<number | null>(null);
    const reguaRef = useRef<HTMLDivElement>(null);
    const mapaRef = useRef<HTMLElement>(null);
    const horariosGrade = Array.from({ length: Math.ceil((fimMapa - inicioMapa) / cfg.intervalo) }, (_, i) => inicioMapa + i * cfg.intervalo);
    const alturaGrade = (fimMapa - inicioMapa) * 52 / 60;
    const horasRegua = Array.from({ length: (fimMapa - inicioMapa) / 60 }, (_, i) => inicioMapa + i * 60);
    const posicao = (minuto: number) => (minuto - inicioMapa) * 52 / 60;
    const alturaEvento = (inicio: number, fim: number) => Math.max((fim - inicio) * 52 / 60 - 2, 22);
    const podeAgendar = podeOperacao(cfg, roleUsuario, 'agenda');
    const podeVerOutrasAgendas = podeOperacao(cfg, roleUsuario, 'outrasAgendas');
    const ehProfessor = roleUsuario === 'professor';

    const [modoVisualizacao, setModoVisualizacao] = useState<'dia' | 'semana'>('dia');
    const parametros = useSearchParams();
    const todasUnidades = parametros.get('unidade') === 'todas';
    const unidadeId = Number(parametros.get('unidade'));
    const [hojeInicial] = useState(obterHojeISO);
    const dataPedida = parametros.get('data') || '';
    const dataLida = new Date(dataPedida + 'T12:00:00Z');
    const dataGlobal = /^\d{4}-\d{2}-\d{2}$/.test(dataPedida) &&
    Number.isFinite(dataLida.getTime()) && dataLida.toISOString().slice(0, 10) === dataPedida
        ? dataPedida : hojeInicial;
    const [datasPorProfessor, setDatasPorProfessor] = useState<Record<number, string>>({});
    const [professorSemanaId, setProfessorSemanaId] = useState(0);

    const [erroBloqueio, setErroBloqueio] = useState('');
    const [erroTransferencia, setErroTransferencia] = useState('');
    const [notificacaoToast, setNotificacaoToast] = useState<NotificacaoClinCare | null>(null);

    const dispararNotificacaoClinCare = useCallback((subtitulo: string) => {
        setNotificacaoToast({
            id: Date.now() + Math.random(),
            titulo: 'Alteração realizada!',
            subtitulo,
        });
    }, []);

    const fecharNotificacaoClinCare = useCallback(() => {
        setNotificacaoToast(null);
    }, []);

    const [modalNovoAberto, setModalNovoAberto] = useState<boolean>(false);
    const [modalNovoModo, setModalNovoModo] = useState<'aula' | 'bloqueio'>('aula');
    const [modalProfInicial, setModalProfInicial] = useState<number>(0);
    const [modalDataInicial, setModalDataInicial] = useState<string>(() => obterHojeISO());
    const [modalHoraInicial, setModalHoraInicial] = useState<string>('08:00');
    const [painelOpcoes, setPainelOpcoes] = useState<'exibicao' | 'filtros'>('exibicao');
    const dialogoOpcoes = useRef<HTMLDialogElement>(null);
    const [aulaSelecionada, setAulaSelecionada] = useState<AgendamentoAdmin | null>(null);

    // Drag & Drop entre professores/horários
    const [aulaArrastando, setAulaArrastando] = useState<AgendamentoAdmin | null>(null);
    const [dragPreview, setDragPreview] = useState<DragPreviewEstado | null>(null);
    const grabOffsetYRef = useRef<number>(0);
    const dragImageVaziaRef = useRef<HTMLCanvasElement | null>(null);
    const [transferenciaPendente, setTransferenciaPendente] =
        useState<TransferenciaPendente | null>(null);
    const [servicoEscolhidoId, setServicoEscolhidoId] = useState<string>('');
    const [salvandoTransferencia, setSalvandoTransferencia] = useState<boolean>(false);

    // Modais de visualização/exclusão e edição de bloqueio
    const [bloqueioSelecionado, setBloqueioSelecionado] = useState<{
        bloqueio: BloqueioAdmin;
        professorNome: string;
    } | null>(null);
    const [bloqueioEditando, setBloqueioEditando] = useState<{ bloqueio: BloqueioAdmin; professorNome: string } | null>(null);
    const [salvandoBloqueio, setSalvandoBloqueio] = useState<boolean>(false);

    // Hover Card flutuante
    const [hoverCard, setHoverCard] = useState<HoverCardEstado | null>(null);

    const scrollGradeRef = useRef<HTMLDivElement | null>(null);
    const [rolagem, setRolagem] = useState({ anterior: false, proximo: false });
    const unidadesFiltro = unidades.filter((unidade) => unidade.ativa && !unidade.unidade_presencial_id);
    const unidadeBase = unidades.find((unidade) => unidade.id === unidadeId)?.unidade_presencial_id || unidadeId;
    const unidadeIdAtiva = todasUnidades ? 0 : unidadesFiltro.find((unidade) => unidade.id === unidadeBase)?.id || unidadesFiltro[0]?.id || 0;
    const unidadeEndereco = todasUnidades ? 'todas' : unidadeIdAtiva;
    const nomeUnidadeAba = unidadesFiltro.find((unidade) => unidade.id === unidadeIdAtiva)?.nome;
    useTituloAbaR4(nomeUnidadeAba ? 'Mapa do Dia · ' + nomeUnidadeAba : 'Mapa do Dia');

    useEffect(() => {
        function voltarNoMapa() { setDatasPorProfessor({}); }
        window.addEventListener('popstate', voltarNoMapa);
        return () => window.removeEventListener('popstate', voltarNoMapa);
    }, []);

    useEffect(() => {
        if (!ehProfessor && !unidadeEndereco) return;
        const endereco = enderecoMapa(dataGlobal, ehProfessor && !podeVerOutrasAgendas ? undefined : unidadeEndereco);
        if (window.location.pathname === '/admin/mapa' &&
            window.location.pathname + window.location.search !== endereco) {
            window.history.replaceState(null, '', endereco);
        }
    }, [dataGlobal, unidadeEndereco, ehProfessor, podeVerOutrasAgendas, parametros]);

    function atualizarEndereco(data: string, unidade: number | 'todas') {
        const endereco = enderecoMapa(data, ehProfessor && !podeVerOutrasAgendas ? undefined : unidade);
        if (endereco !== window.location.pathname + window.location.search) {
            window.history.pushState(null, '', endereco);
        }
    }
    const semana = modoVisualizacao === 'semana';

    useEffect(() => {
        const sair = () => {
            if (document.fullscreenElement !== mapaRef.current) setApresentacao(false);
        };
        const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') setApresentacao(false); };
        document.addEventListener('fullscreenchange', sair);
        document.addEventListener('keydown', tecla);
        return () => {
            document.removeEventListener('fullscreenchange', sair);
            document.removeEventListener('keydown', tecla);
        };
    }, []);

    async function alternarApresentacao() {
        if (apresentacao) {
            setApresentacao(false);
            if (document.fullscreenElement === mapaRef.current) await document.exitFullscreen();
            return;
        }
        setHoverCard(null);
        setApresentacao(true);
        await mapaRef.current?.requestFullscreen?.().catch(() => undefined);
    }

    async function copiarMapa() {
        const grade = gradeImagem.current;
        if (!grade || copiando) return;
        if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
            setMensagemCopia('O navegador não permite copiar imagens da agenda.');
            return;
        }
        setCopiando(true);
        setMensagemCopia('');
        try {
            const imagem = import('html-to-image').then(async ({ toBlob }) => {
                await document.fonts.ready;
                const largura = grade.scrollWidth;
                const altura = grade.scrollHeight;
                const blob = await toBlob(grade, {
                    width: largura, height: altura,
                    pixelRatio: Math.min(2, 12000 / Math.max(largura, altura)),
                    backgroundColor: escuro ? '#17212c' : '#fff',
                    filter: (node) => !(node instanceof HTMLElement && node.hasAttribute('data-fora-clipboard')),
                });
                if (!blob) throw new Error('Imagem indisponível.');
                return blob;
            });
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': imagem })]);
            setMensagemCopia('Imagem copiada. Cole no aplicativo em que deseja enviar.');
        } catch {
            setMensagemCopia('Não foi possível copiar a imagem. Confira a permissão da área de transferência.');
        } finally {
            setCopiando(false);
        }
    }

    const faixaDiasSemana = useMemo(() => {
        const diaSemana = new Date(dataGlobal + 'T12:00:00Z').getUTCDay();
        const segunda = adicionarDiasISO(dataGlobal, -((diaSemana + 6) % 7));
        return Array.from({ length: 7 }, (_, idx) => adicionarDiasISO(segunda, idx));
    }, [dataGlobal]);

    const periodoVisivel = semana || semanaExpandida !== null ? faixaDiasSemana : [dataGlobal];
    const datasVisiveis = [...new Set([...periodoVisivel, dataGlobal, ...Object.values(datasPorProfessor)])];
    const datasConsulta = datasComVizinhos(datasVisiveis, periodoVisivel);
    useEffect(() => { onDatasMapaChange(datasConsulta); }, [datasConsulta, onDatasMapaChange]);

    const [distribuicoes, setDistribuicoes] = useState<DistribuicoesMapa>({});
    const [consultaDistribuicao, setConsultaDistribuicao] = useState('');
    const [erroDistribuicao, setErroDistribuicao] = useState('');
    const [tentativaDistribuicao, setTentativaDistribuicao] = useState(0);
    const datasAgenda = useMemo(() => new Set(erroPainel ? [] : (datasCarregadas ?? '').split(',')), [datasCarregadas, erroPainel]);
    const datasDistribuicao = useMemo(() => new Set(consultaDistribuicao.split(',')), [consultaDistribuicao]);
    const aguardaMapa = carregandoPainel || datasVisiveis.some((data) => !datasAgenda.has(data) || !datasDistribuicao.has(data));
    const falhaMapa = datasCarregadas === datasConsulta ? erroPainel : undefined;
    const entradaMapa = useModuleEntryLoading(aguardaMapa && !falhaMapa);
    const [distribuirAberto, setDistribuirAberto] = useState(false);
    useEffect(() => {
        const controlador = new AbortController();
        fetch('/api/admin/distribuicao-unidades?datas=' + encodeURIComponent(datasConsulta), { signal: controlador.signal })
            .then(async resposta => {
                if (!resposta.ok) throw new Error('Falha ao carregar a distribuição do dia.');
                const resultado = await resposta.json() as { distribuicoes: Array<{ professor_id: number; data: string; unidade_id: number }> };
                if (controlador.signal.aborted) return;
                const porDia: DistribuicoesMapa = {};
                for (const item of resultado.distribuicoes) {
                    (porDia[item.data] ??= {})[item.professor_id] = item.unidade_id;
                }
                setDistribuicoes(porDia);
                setErroDistribuicao('');
                setConsultaDistribuicao(datasConsulta);
            }).catch(() => {
            if (!controlador.signal.aborted) {
                setErroDistribuicao('Não foi possível carregar a distribuição. Clique para tentar novamente.');
                setConsultaDistribuicao(datasConsulta);
            }
        });
        return () => controlador.abort();
    }, [datasConsulta, tentativaDistribuicao]);

    const gruposProfessores = useMemo(() => agruparProfessoresMapa(professores, unidades), [professores, unidades]);
    const distribuicoesPorGrupo = useMemo(() => {
        const resultado: DistribuicoesMapa = {};
        for (const [data, dia] of Object.entries(distribuicoes)) {
            for (const vinculos of gruposProfessores.values()) {
                const id = vinculos.map(prof => dia[prof.id]).find(Boolean);
                if (id) for (const prof of vinculos) (resultado[data] ??= {})[prof.id] = id;
            }
        }
        return resultado;
    }, [distribuicoes, gruposProfessores]);
    const totalRemanejados = [...gruposProfessores.values()]
        .filter(([prof]) => distribuicoesPorGrupo[dataGlobal]?.[prof.id]).length;

    const professoresVisiveis = useMemo(() => {
        if (ehProfessor && !podeVerOutrasAgendas) {
            const principal = professores.find(p => p.id === professorTravadoId);
            return principal ? [principal] : [];
        }
        const datasSemana = semana ? faixaDiasSemana : [dataGlobal];
        const naUnidade = professores.filter(p => p.ativo &&
            (semana ? datasSemana : [datasPorProfessor[p.id] || dataGlobal]).some(dia => {
                const id = distribuicoesPorGrupo[dia]?.[p.id] ?? p.unidade_id;
                return unidades.some(u => u.id === id && (unidadeIdAtiva
                    ? u.id === unidadeIdAtiva || u.unidade_presencial_id === unidadeIdAtiva : u.ativa));
            }));
        if (unidadeIdAtiva) {
            for (const aula of agendamentos) {
                if (!datasSemana.includes(aula.data)) continue;
                const unidade = unidades.find(u => u.id === aula.unidade_id);
                if ((unidade?.unidade_presencial_id ?? aula.unidade_id) !== unidadeIdAtiva ||
                    naUnidade.some(p => correspondeProfessor(aula, p))) continue;
                const professorDaAula = professores.find(p => p.ativo && p.id === aula.professor_id);
                if (professorDaAula && !distribuicoesPorGrupo[datasPorProfessor[professorDaAula.id] || aula.data]?.[professorDaAula.id]) naUnidade.push(professorDaAula);
            }
        }
        const unicos = new Map<string, ProfessorAdmin>();
        const ordem = (prof: ProfessorAdmin) => prof.unidade_id === unidadeIdAtiva ? 0 :
            unidades.some(u => u.id === prof.unidade_id && u.unidade_presencial_id) ? 2 : 1;
        for (const prof of naUnidade) {
            const chave = chaveProfessorMapa(prof);
            const anterior = unicos.get(chave);
            if (!anterior || ordem(prof) < ordem(anterior) ||
                (ordem(prof) === ordem(anterior) && prof.id < anterior.id)) unicos.set(chave, prof);
        }
        return [...unicos.values()];
    }, [ehProfessor, podeVerOutrasAgendas, professorTravadoId, professores, unidadeIdAtiva, unidades,
        agendamentos, dataGlobal, datasPorProfessor, distribuicoesPorGrupo, faixaDiasSemana, semana]);

    const professorSemana = professoresVisiveis.find(p => p.id === professorSemanaId) || professoresVisiveis[0];

    const colunasCalculadas = useMemo(() => {
        const professoresDoProprioPerfil = ehProfessor && professorSemana
            ? professores.filter((p) => correspondeProfessor({
                professor_id: professorSemana.id,
                professor_grupo_professor: professorSemana.grupo_professor,
            }, p))
            : [];
        const dias = semana
            ? (professorSemana ? faixaDiasSemana.map((data) => ({ prof: professorSemana, data })) : [])
            : professoresVisiveis.flatMap((prof) => prof.id === semanaExpandida
                ? faixaDiasSemana.map((data) => ({ prof, data }))
                : [{ prof, data: datasPorProfessor[prof.id] || dataGlobal }]);

        return dias.map(({ prof, data }) => {
            const perfis = ehProfessor && !podeVerOutrasAgendas ? professoresDoProprioPerfil : gruposProfessores.get(chaveProfessorMapa(prof)) ?? [prof];
            const recortarIntervalo = (intervalo: { inicio: number; fim: number }) => {
                const inicio = Math.max(inicioMapa, intervalo.inicio);
                const fim = Math.min(fimMapa, intervalo.fim);
                return fim > inicio ? { inicio, fim } : null;
            };
            const diaPronto = datasAgenda.has(data) && datasDistribuicao.has(data);
            const aulas = diaPronto ? agendamentos.flatMap((aula) => {
                if (aula.data !== data || !perfis.some((p) => correspondeProfessor(aula, p))) return [];
                if (!ehProfessor && unidadeIdAtiva && !distribuicoesPorGrupo[data]?.[prof.id]) {
                    const unidadeAula = unidades.find((unidade) => unidade.id === aula.unidade_id);
                    if ((unidadeAula?.unidade_presencial_id ?? aula.unidade_id) !== unidadeIdAtiva) return [];
                }
                const intervalo = recortarIntervalo(intervaloAula(aula));
                return intervalo ? [{ ...intervalo, aula }] : [];
            }) : [];
            const aulasVisiveis = ocultarCanceladas
                ? aulas.filter(({ aula }) => obterMetaStatusR4(aula.status).valor !== 'cancelado')
                : aulas;
            const bloqueiosVisiveis = diaPronto ? bloqueios.flatMap((bloqueio) => {
                if (!perfis.some((p) => ehProfessor ? correspondeProfessor(bloqueio, p) :
                    bloqueio.professor_id != null ? bloqueio.professor_id === p.id : correspondeProfessor(bloqueio, p))) return [];
                const original = intervaloBloqueio(bloqueio, data);
                const intervalo = original && recortarIntervalo(original);
                return intervalo ? [{ ...intervalo, bloqueio }] : [];
            }) : [];
            return {
                prof,
                data,
                chave: prof.id + '-' + data,
                aulas,
                bloqueiosOriginais: bloqueiosVisiveis,
                bloqueios: distribuirSobreposicoes(consolidarBloqueiosMapa(bloqueiosVisiveis, aulasVisiveis)),
                aulasExibidas: distribuirSobreposicoes(aulasVisiveis),
            };
        });
    }, [agendamentos, bloqueios, unidades, unidadeIdAtiva, dataGlobal, datasPorProfessor, ehProfessor, faixaDiasSemana,
        datasAgenda, datasDistribuicao, distribuicoesPorGrupo, gruposProfessores, professorSemana, professores, professoresVisiveis,
        semana, semanaExpandida, podeVerOutrasAgendas, inicioMapa, fimMapa, ocultarCanceladas]);

    const layout = useLayoutR4();
    const professoresComAula = new Set(colunasCalculadas.filter(({ aulas }) =>
        aulas.some(({ aula }) => obterMetaStatusR4(aula.status).ocupaHorario)).map(({ prof }) => prof.id));
    const colunasVisiveis = semana ? colunasCalculadas : colunasCalculadas.filter(({ prof }) =>
        !ocultos.includes(prof.id) && (!manuais || manuais.includes(prof.id)) && (!somenteComAula || professoresComAula.has(prof.id)));

    const gruposColunas = colunasVisiveis.reduce<{ id: string; dias: typeof colunasVisiveis }[]>((grupos, coluna) => {
        const id = semana ? 'dia_' + new Date(coluna.data + 'T12:00:00Z').getUTCDay() : 'professor_' + coluna.prof.id;
        const anterior = grupos.at(-1);
        if (anterior?.id === id) anterior.dias.push(coluna);
        else grupos.push({ id, dias: [coluna] });
        return grupos;
    }, []).filter(({ id }) => !layout?.layout[id]?.oculto)
        .sort((a, b) => (layout?.layout[a.id]?.order ?? 1000) - (layout?.layout[b.id]?.order ?? 1000));
    const colunas = gruposColunas.flatMap(({ dias }) => dias);
    const podeAdicionarProfissional = !semana && (!ehProfessor || podeVerOutrasAgendas);
    const larguraColunas = [
        ...gruposColunas.map(({ dias }) => `${dias.length * LARGURA_COLUNA_MAPA}px`),
        ...(podeAdicionarProfissional ? ['210px'] : []),
    ].join(' ');

    const resumoAulas = new Map(colunas.flatMap((coluna) =>
        coluna.aulasExibidas.map(({ aula }) => [aula.id, aula] as const)));
    const resumoBloqueios = new Set(colunas.flatMap((coluna) =>
        coluna.bloqueios.map(({ bloqueio }) => bloqueio.id)));
    const temColunas = colunas.length > 0;
    useEffect(() => {
        const regua = reguaRef.current;
        const grade = scrollGradeRef.current;
        const mapa = mapaRef.current;
        if (!regua || !grade || !mapa) return;
        const medir = () => {
            const alturaGradeVisivel = Math.max(260, Math.floor(window.innerHeight - grade.getBoundingClientRect().top - 8));
            grade.style.setProperty('--altura-mapa-visivel', alturaGradeVisivel + 'px');
        };
        medir();
        const observador = new ResizeObserver(medir);
        for (const elemento of [grade, regua.parentElement?.previousElementSibling, mapa.firstElementChild]) {
            if (elemento) observador.observe(elemento);
        }
        window.addEventListener('resize', medir);
        return () => {
            observador.disconnect();
            window.removeEventListener('resize', medir);
        };
    }, [temColunas, apresentacao, semana, semanaExpandida, aguardaMapa, falhaMapa]);

    useEffect(() => {
        const grade = scrollGradeRef.current;
        if (!grade) return;
        function medir() {
            if (!grade) return;
            setRolagem({
                anterior: grade.scrollLeft > 1,
                proximo: grade.scrollLeft + grade.clientWidth < grade.scrollWidth - 1,
            });
        }
        const observer = new ResizeObserver(medir);
        observer.observe(grade);
        if (grade.firstElementChild) observer.observe(grade.firstElementChild);
        grade.addEventListener('scroll', medir, { passive: true });
        medir();
        return () => {
            observer.disconnect();
            grade.removeEventListener('scroll', medir);
        };
    }, [colunas.length, aguardaMapa, falhaMapa]);

    function obterDataDoProfessor(profId: number): string {
        return datasPorProfessor[profId] || dataGlobal;
    }

    function alterarDataGlobal(novaData: string) {
        if (!novaData) return;
        atualizarEndereco(novaData, unidadeEndereco);
        setDatasPorProfessor({});
    }

    function alterarDataProfessor(profId: number, novaData: string) {
        if (!novaData) return;
        setDatasPorProfessor((prev) => {
            if (novaData === dataGlobal) {
                const copia = { ...prev };
                delete copia[profId];
                return copia;
            }
            return { ...prev, [profId]: novaData };
        });
    }

    const temDatasIndividuais = Object.keys(datasPorProfessor).length > 0;

    function abrirModalCriacao(
        modo: 'aula' | 'bloqueio',
        profId?: number,
        horaSlot?: string,
        dataSlot?: string
    ) {
        const pId = (ehProfessor && modo === 'bloqueio' ? professorTravadoId : profId) || (semana ? professorSemana?.id : colunas[0]?.prof.id ?? professoresVisiveis[0]?.id) || 0;
        setModalNovoModo(modo === 'aula' && !podeAgendar ? 'bloqueio' : modo);
        setModalProfInicial(pId);
        setModalDataInicial(dataSlot || (semana ? dataGlobal : obterDataDoProfessor(pId)));
        setModalHoraInicial(horaSlot || '08:00');
        setModalNovoAberto(true);
    }

    function abrirDetalhesBloqueio(
        bl: BloqueioAdmin,
        professorNome: string
    ) {
        setErroBloqueio('');
        setBloqueioSelecionado({ bloqueio: bl, professorNome });
    }

    function iniciarEdicaoBloqueio() {
        if (!bloqueioSelecionado) return;
        setBloqueioEditando(bloqueioSelecionado);
        setBloqueioSelecionado(null);
    }

    async function excluirBloqueioSelecionado() {
        if (!bloqueioSelecionado) return;
        setErroBloqueio('');
        setSalvandoBloqueio(true);
        try {
            const res = await fetch(
                `/api/admin/bloqueios?id=${bloqueioSelecionado.bloqueio.id}`,
                { method: 'DELETE' }
            );
            if (res.ok) {
                setBloqueioSelecionado(null);
                await onRecarregarDadosAction();
            } else {
                const resposta = await res.json().catch(() => null);
                setErroBloqueio(resposta?.error || 'Não foi possível excluir o bloqueio.');
            }
        } catch {
            setErroBloqueio('Falha na conexão. Tente novamente.');
        } finally {
            setSalvandoBloqueio(false);
        }
    }

    const calcularPreviewPorPosicaoY = useCallback(
        (
            clientY: number,
            colunaRect: DOMRect,
            aula: AgendamentoAdmin,
            targetChave: string,
            targetProfessorId: number,
            targetData: string,
        ): DragPreviewEstado => {
            const durationMinutes = Math.max(10, duracaoDaAula(aula));
            const rawMinutes = inicioMapa + ((clientY - colunaRect.top - grabOffsetYRef.current) / 52) * 60;
            const snappedRaw = Math.round(rawMinutes / 10) * 10;
            const maxStartMinutes = Math.max(inicioMapa, fimMapa - durationMinutes);
            const snappedStartMinutes = Math.max(inicioMapa, Math.min(maxStartMinutes, snappedRaw));
            const snappedEndMinutes = snappedStartMinutes + durationMinutes;
            return {
                aula,
                targetChave,
                targetProfessorId,
                targetData,
                startMinutes: snappedStartMinutes,
                endMinutes: snappedEndMinutes,
                durationMinutes,
                startTime: minutosParaHora(snappedStartMinutes),
                endTime: minutosParaHora(snappedEndMinutes),
            };
        },
        [inicioMapa, fimMapa],
    );

    function iniciarArrasteAula(
        e: React.DragEvent<HTMLButtonElement>,
        aula: AgendamentoAdmin,
        chaveOrigem: string,
        profOrigemId: number,
        dataOrigem: string,
    ) {
        if (ehProfessor || !podeAgendar) return;
        setHoverCard(null);
        const cardRect = e.currentTarget.getBoundingClientRect();
        const offsetCalculado = e.clientY > 0
            ? Math.max(0, Math.min(cardRect.height, e.clientY - cardRect.top))
            : grabOffsetYRef.current;
        grabOffsetYRef.current = offsetCalculado;

        const durationMinutes = Math.max(10, duracaoDaAula(aula));
        const intervaloInicial = intervaloAula(aula);
        const maxStartMinutes = Math.max(inicioMapa, fimMapa - durationMinutes);
        const startMinutes = Math.max(inicioMapa, Math.min(maxStartMinutes, intervaloInicial.inicio));
        const endMinutes = startMinutes + durationMinutes;

        setAulaArrastando(aula);
        setDragPreview({
            aula,
            targetChave: chaveOrigem,
            targetProfessorId: profOrigemId,
            targetData: dataOrigem,
            startMinutes,
            endMinutes,
            durationMinutes,
            startTime: minutosParaHora(startMinutes),
            endTime: minutosParaHora(endMinutes),
        });

        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(aula.id));
        if (typeof document !== 'undefined') {
            if (!dragImageVaziaRef.current) {
                const canvas = document.createElement('canvas');
                canvas.width = 1;
                canvas.height = 1;
                dragImageVaziaRef.current = canvas;
            }
            e.dataTransfer.setDragImage(dragImageVaziaRef.current, 0, 0);
        }
    }

    function soltarAulaNaColuna(
        e: React.DragEvent<HTMLDivElement>,
        profDestino: ProfessorAdmin,
        dataDestino: string,
        chaveDestino: string,
    ) {
        e.preventDefault();
        if (!aulaArrastando || ehProfessor || !podeAgendar) {
            setDragPreview(null);
            setAulaArrastando(null);
            return;
        }

        const previewFinal =
            dragPreview && dragPreview.aula.id === aulaArrastando.id && dragPreview.targetChave === chaveDestino
                ? dragPreview
                : calcularPreviewPorPosicaoY(
                    e.clientY,
                    e.currentTarget.getBoundingClientRect(),
                    aulaArrastando,
                    chaveDestino,
                    profDestino.id,
                    dataDestino,
                );

        const horaOriginal = aulaArrastando.hora_inicio || (aulaArrastando.horario || '').slice(0, 5);
        const novoHorario = previewFinal.startTime;
        const novoHorarioFim = previewFinal.endTime;

        const mudouProf = aulaArrastando.professor_id !== profDestino.id;
        const mudouData = aulaArrastando.data !== dataDestino;
        const mudouHora = horaOriginal !== novoHorario;

        setDragPreview(null);

        if (!mudouProf && !mudouData && !mudouHora) {
            setAulaArrastando(null);
            return;
        }

        const materiasDestino = materiasBase(filtrarMateriasVisiveis(profDestino.materias));
        const materiaAtualNorm = normalizarTextoComparacao(materiaBase(aulaArrastando.materia));
        const profTemMateria =
            materiasDestino.length === 0 ||
            materiasDestino.some((m) => normalizarTextoComparacao(m) === materiaAtualNorm);

        const opcoesServico: OpcaoServicoTransferencia[] = [];
        if (!profTemMateria) {
            for (const mat of materiasDestino) {
                opcoesServico.push({
                    id: `${mat}-100`,
                    materia: mat,
                    duracao: 100,
                    label: `${mat} 100'`,
                });
            }
            for (const mat of materiasDestino) {
                opcoesServico.push({
                    id: `${mat}-50`,
                    materia: mat,
                    duracao: 50,
                    label: `${mat} 50'`,
                });
            }
        }

        setServicoEscolhidoId('');
        setErroTransferencia('');
        setTransferenciaPendente({
            aula: aulaArrastando,
            professorDestino: profDestino,
            novaData: dataDestino,
            novoHorario,
            novoHorarioFim,
            materiaIncompativel: !profTemMateria,
            opcoesServico,
        });
        setAulaArrastando(null);
    }

    function unidadeDaTransferencia(aula: AgendamentoAdmin, destino: ProfessorAdmin) {
        const origem = unidades.find((unidade) => unidade.id === aula.unidade_id);
        const unidadeDestino = unidades.find((unidade) => unidade.id === destino.unidade_id);
        if (!origem?.unidade_presencial_id || unidadeDestino?.unidade_presencial_id) return unidadeDestino;
        return unidades.find((unidade) => unidade.ativa && unidade.unidade_presencial_id === destino.unidade_id);
    }

    async function confirmarTransferencia() {
        if (!transferenciaPendente) return;

        let novaMateria: string | undefined;
        let novaDuracao: number | undefined;

        if (transferenciaPendente.materiaIncompativel) {
            const escolhida = transferenciaPendente.opcoesServico.find(
                (op) => op.id === servicoEscolhidoId
            );
            if (!escolhida) return;
            novaMateria = escolhida.materia;
            novaDuracao = escolhida.duracao;
        }

        setErroTransferencia('');
        setSalvandoTransferencia(true);
        try {
            const { aula, professorDestino, novaData, novoHorario, novoHorarioFim } = transferenciaPendente;
            const horaFimFinal = novaDuracao
                ? minutosParaHora(horaParaMinutos(novoHorario) + novaDuracao)
                : novoHorarioFim;
            const unidadeDestino = unidadeDaTransferencia(aula, professorDestino);
            if (!unidadeDestino) {
                setErroTransferencia('A unidade de destino não tem sala online ativa para esta aula.');
                return;
            }
            const res = await fetch('/api/admin/agendamentos', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    id: aula.id,
                    professor_id: professorDestino.id,
                    unidade_id: unidadeDestino.id,
                    data: novaData,
                    hora_inicio: novoHorario,
                    hora_fim: horaFimFinal,
                    ...(novaMateria ? { materia: novaMateria } : {}),
                    ...(novaDuracao ? { duracao_minutos: novaDuracao } : {}),
                }),
            });
            if (res.ok) {
                const transferiuProfessor = professorDestino.id !== aula.professor_id;
                const subtituloToast = transferiuProfessor
                    ? `Transferido para ${professorDestino.nome} · ${novoHorario}–${horaFimFinal}.`
                    : `Horário alterado para ${novoHorario}–${horaFimFinal}.`;
                setTransferenciaPendente(null);
                setServicoEscolhidoId('');
                dispararNotificacaoClinCare(subtituloToast);
                await onRecarregarDadosAction();
            } else {
                const resposta = await res.json().catch(() => null);
                setErroTransferencia(resposta?.error || 'Não foi possível transferir a aula.');
            }
        } catch {
            setErroTransferencia('Falha na conexão. Tente novamente.');
        } finally {
            setSalvandoTransferencia(false);
        }
    }

    function abrirHoverCard(e: React.MouseEvent<HTMLButtonElement>, aula: AgendamentoAdmin) {
        if (aulaArrastando) return;
        const rect = e.currentTarget.getBoundingClientRect();
        const cardWidth = 300;
        const cardHeight = 195;

        let x = rect.right + 10;
        if (x + cardWidth > window.innerWidth - 16) {
            x = Math.max(16, rect.left - cardWidth - 10);
        }

        let y = rect.top - 8;
        if (y + cardHeight > window.innerHeight - 16) {
            y = Math.max(16, window.innerHeight - cardHeight - 16);
        }

        setHoverCard({ aula, x, y });
    }

    function moverGrade(direcao: number) {
        const grade = scrollGradeRef.current;
        if (grade) grade.scrollBy({ left: direcao * grade.clientWidth * 0.75, behavior: 'smooth' });
    }

    function alterarPeriodo(direcao: number) {
        alterarDataGlobal(adicionarDiasISO(dataGlobal, direcao * (semana ? 7 : 1)));
    }

    const professoresDaSelecao = (unidade: number | 'todas') => professores.filter((p) => p.ativo &&
        unidades.some((u) => u.ativa && u.id === p.unidade_id &&
            (unidade === 'todas' || u.id === unidade || u.unidade_presencial_id === unidade)));

    function abrirOpcoes(painel: typeof painelOpcoes) {
        setPainelOpcoes(painel);
        if (dialogoOpcoes.current && !dialogoOpcoes.current.open) dialogoOpcoes.current.showModal();
    }

    function aplicarOpcao(acao: () => void) {
        dialogoOpcoes.current?.close();
        acao();
    }

    function filtrarProfessores(comAula: boolean) {
        setModoVisualizacao('dia');
        setOcultos([]);
        setManuais(null);
        setSomenteComAula(comAula);
    }

    const primeiroDia = faixaDiasSemana[0];
    const ultimoDia = faixaDiasSemana[6];

    return (
        <section ref={mapaRef} data-apresentacao={apresentacao} className={styles.mapa} data-tema={escuro ? 'escuro' : 'claro'}>
            <div className={styles.painel} {...layout?.item("mapa_filtros", "mapa_blocos", "Filtros do mapa")} hidden={apresentacao}>
                <div className={styles.topo}>
                    <div className={styles.controles}>
                        <Link href="/admin" aria-label="Voltar ao painel administrativo" className={styles.marca}>
                            <LogoR4 temaEscuro={escuro} subtitulo="" />
                        </Link>
                        <div className={styles.segmentado} role="group" aria-label={textoR4("Visualização")}>
                            <button type="button" aria-pressed={!semana} onClick={() => setModoVisualizacao('dia')}>{textoR4("Dia")}</button>
                            <button type="button" aria-pressed={semana} onClick={() => setModoVisualizacao('semana')}>{textoR4("Semana")}</button>
                        </div>
                        <div className={styles.periodo}>
                            <button type="button" aria-label={semana ? textoR4("Semana anterior") : textoR4("Dia anterior")} onClick={() => alterarPeriodo(-1)}>
                                <ChevronLeft />
                            </button>
                            <label className={styles.data}>
                                <Calendar />
                                {semana ? `${formatarDataBR(primeiroDia).slice(0, 5)} – ${formatarDataBR(ultimoDia)}` : formatarDataBR(dataGlobal)}
                                <input type="date" aria-label={textoR4("Escolher data")} value={dataGlobal} onChange={(e) => alterarDataGlobal(e.target.value)} />
                            </label>
                            <button type="button" aria-label={semana ? textoR4("Próxima semana") : textoR4("Próximo dia")} onClick={() => alterarPeriodo(1)}>
                                <ChevronRight />
                            </button>
                        </div>
                        <button type="button" className={styles.botao} onClick={() => alterarDataGlobal(obterHojeISO())}>{textoR4("Hoje")}</button>
                    </div>
                    <div className={styles.controles + ' ' + styles.opcoesTopo}>
                        {(!ehProfessor || podeVerOutrasAgendas) && (
                            <>
                                <select className="rounded-lg transition-all duration-150 focus:ring-2 focus:ring-sky-500/30" aria-label={textoR4("Unidade")} value={unidadeEndereco || 'todas'} onChange={(e) => {
                                    setDatasPorProfessor({});
                                    atualizarEndereco(dataGlobal, e.target.value === 'todas' ? 'todas' : Number(e.target.value));
                                }}>
                                    <option value="todas">{textoR4("Todas as unidades")}</option>
                                    {unidadesFiltro.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
                                </select>
                            </>
                        )}
                        {semana && (!ehProfessor || podeVerOutrasAgendas) && professoresVisiveis.length > 0 && (
                            <select className="rounded-lg transition-all duration-150 focus:ring-2 focus:ring-sky-500/30" aria-label={textoR4("Professor da semana")} value={professorSemana?.id ?? ''}
                                    onChange={(e) => setProfessorSemanaId(Number(e.target.value))}>
                                {professoresVisiveis.map((p) => <option key={p.id} value={p.id}>{p.nome}{todasUnidades && p.unidade_nome ? ' · ' + p.unidade_nome : ''}</option>)}
                            </select>
                        )}
                        {roleUsuario === 'admin' && <button type="button"
                                                            className={styles.botao + ' rounded-xl px-3.5 transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-sky-500'}
                                                            disabled={!datasDistribuicao.has(dataGlobal)}
                                                            title={erroDistribuicao || undefined}
                                                            onClick={() => {
                                                                if (erroDistribuicao) {
                                                                    setConsultaDistribuicao('');
                                                                    setTentativaDistribuicao(atual => atual + 1);
                                                                } else setDistribuirAberto(true);
                                                            }}>
                            <ArrowRightLeft aria-hidden="true" />Distribuir unidades
                            {totalRemanejados > 0 && (
                                <span className="rounded-full bg-sky-500/15 px-1.5 text-[11px]">{totalRemanejados}</span>
                            )}
                        </button>}
                        {podeAgendar && <button type="button"
                                                className={styles.primario + ' transition-all duration-150 ease-out hover:brightness-110 hover:shadow-md active:scale-[0.98]'}
                                                disabled={aguardaMapa || Boolean(falhaMapa) || !professoresVisiveis.length} onClick={() => abrirModalCriacao('aula')}>
                            <CalendarPlus />{textoR4("Agendar aula")}
                        </button>}
                    </div>
                </div>
                <div className={styles.filtros + ' ' + styles.barraMapa}>
                    <div className={styles.dias} role="group" aria-label={textoR4("Dias da semana")}>
                        {faixaDiasSemana.map((data) => (
                            <button type="button" key={data} aria-pressed={data === dataGlobal}
                                    aria-label={formatarDataExtensoPT(data)} onClick={() => alterarDataGlobal(data)}>
                                <small>{formatarDiaCurtoPT(data).split(' ')[0]}</small>{data.slice(-2)}
                            </button>
                        ))}
                    </div>
                    {aguardaMapa || falhaMapa ? <span /> : (
                        <div className={styles.resumo} aria-label="Resumo da agenda">
                            <span><Calendar /> <b>{resumoAulas.size}</b> {resumoAulas.size === 1 ? 'aula' : 'aulas'}</span>
                            <span data-cor="coral"><Ban /> <b>{resumoBloqueios.size}</b> {resumoBloqueios.size === 1 ? 'bloqueio' : 'bloqueios'}</span>
                        </div>
                    )}
                    <div className={styles.controles + ' ' + styles.opcoesTopo}>
                        {!semana && temDatasIndividuais && (
                            <button type="button" className={styles.botao} onClick={() => setDatasPorProfessor({})}>
                                <RotateCcw /> Sincronizar datas</button>
                        )}
                        <button type="button" className={styles.botao + ' transition-all duration-150 ease-out active:scale-[0.98]'}
                                aria-haspopup="dialog" onClick={() => abrirOpcoes('exibicao')}><Settings2 /> Exibição</button>
                        <button type="button" className={styles.botao + ' transition-all duration-150 ease-out active:scale-[0.98]'}
                                aria-haspopup="dialog" onClick={() => abrirOpcoes('filtros')}><SlidersHorizontal /> Filtros</button>
                        <div className={styles.periodo} role="group" aria-label="Navegação horizontal na grade">
                            <button type="button" aria-label="Rolar grade para esquerda" disabled={!rolagem.anterior} onClick={() => moverGrade(-1)}><ChevronLeft /></button>
                            <button type="button" aria-label="Rolar grade para direita" disabled={!rolagem.proximo} onClick={() => moverGrade(1)}><ChevronRight /></button>
                        </div>
                    </div>
                </div>
            </div>

            {aguardaMapa && !entradaMapa && !falhaMapa && <span role="status" className="sr-only">Atualizando horários…</span>}
            <div className={styles.agenda} aria-busy={aguardaMapa && !falhaMapa} {...layout?.item("mapa_grade", "mapa_blocos", "Grade de horários")}>
                {apresentacao && <div className="flex justify-end px-2 py-1">
                    <button type="button" className={styles.botao} onClick={() => void alternarApresentacao()}>Sair da tela cheia</button>
                </div>}
                {mensagemCopia && <p role="status" className="px-3 py-1 text-xs">{mensagemCopia}</p>}
                {falhaMapa ? <p role="alert" className={styles.vazio}>{falhaMapa}</p>
                    : entradaMapa ? <ModuleLoadingState title="Carregando mapa de horários..." dark={escuro} />
                        : !aguardaMapa && !temColunas && !podeAdicionarProfissional ? (
                            <p className={styles.vazio}>{textoR4("Nenhum professor encontrado com os filtros atuais.")}</p>
                        ) : (
                            <div ref={scrollGradeRef} onScroll={() => { if (hoverCard) setHoverCard(null); }}
                                 className={styles.scroll} data-expandido={modoTelaCheia} data-arrastando={Boolean(aulaArrastando)}
                                 inert={aguardaMapa} tabIndex={0} aria-label={textoR4("Grade de horários")}>
                                <div className={styles.grade} ref={gradeImagem} style={{
                                    gridTemplateColumns: larguraColunas,
                                }}>
                                    {gruposColunas.map(({ id, dias }) => {
                                        const [{ prof, data }] = dias;
                                        const expandida = dias.length > 1;
                                        const unidadeDoDia = unidades.find(u => u.id === distribuicoesPorGrupo[expandida ? dataGlobal : data]?.[prof.id]);
                                        const props = layout?.item(id, 'mapa_colunas', semana ? formatarDiaCurtoPT(data) : prof.nome);
                                        return <section className={styles.cartaoProfessor} key={id} {...props}
                                                        style={{ ...props?.style, order: undefined }}>
                                            <div className={styles.cabecalho}>
                                                {semana ? (
                                                    <div className={styles.professor}>
                                                        <span className={styles.avatar}><Calendar /></span>
                                                        <div><strong>{formatarDiaCurtoPT(data)}</strong>{data === obterHojeISO() && <small>{textoR4("Hoje")}</small>}</div>
                                                    </div>
                                                ) : (
                                                    <>
                                                        <button type="button" className={styles.ocultarProfessor} data-fora-clipboard aria-label={`Ocultar ${prof.nome}`}
                                                                title="Ocultar professor da grade" onClick={() => {
                                                            setOcultos((atuais) => [...atuais, prof.id]);
                                                            if (expandida) setSemanaExpandida(null);
                                                        }}><X /></button>
                                                        <div className={styles.professor}>
                                                            {ehProfessor ? (
                                                                <span className={styles.avatar}>{renderAvatar(prof)}</span>
                                                            ) : (
                                                                <Link className={styles.avatar} href={`/admin/professores?professor=${prof.id}`}
                                                                      target="_blank" rel="noopener noreferrer" prefetch={false}
                                                                      aria-label={`Abrir perfil de ${prof.nome} em nova aba`}>
                                                                    {renderAvatar(prof)}
                                                                </Link>
                                                            )}
                                                            <div>
                                                                <strong title={prof.nome}>{prof.nome}</strong>
                                                                <small className={styles.unidadeProfessor}>{unidadeDoDia?.nome || prof.unidade_nome || textoR4("Aulas")}</small>
                                                            </div>
                                                        </div>
                                                        {expandida ? (
                                                            <>
                                                                <button type="button" className={styles.recolherSemana} onClick={() => setSemanaExpandida(null)}
                                                                        aria-label={`Recolher semana de ${prof.nome}`} title="Recolher semana"><ChevronLeft /></button>
                                                                <div className={styles.diasProfessor}>
                                                                    {dias.map((dia) => <span key={dia.chave} data-atual={dia.data === dataGlobal}>
                                                            {formatarDiaCurtoPT(dia.data)}
                                                        </span>)}
                                                                </div>
                                                            </>
                                                        ) : <div className={styles.dataProfessor} data-individual={data !== dataGlobal}>
                                                            <button type="button" aria-label={`Semana de ${prof.nome}`} title="Expandir ou recolher semana"
                                                                    aria-pressed={semanaExpandida === prof.id}
                                                                    onClick={() => setSemanaExpandida((atual) => atual === prof.id ? null : prof.id)}><Calendar /></button>
                                                            <label className={styles.data}>
                                                                {formatarDiaCurtoPT(data)}
                                                                <input type="date" aria-label={`Data de ${prof.nome}`} value={data}
                                                                       onChange={(e) => alterarDataProfessor(prof.id, e.target.value)} />
                                                            </label>
                                                        </div>}
                                                    </>
                                                )}
                                            </div>
                                            <div className={styles.diasGrade} style={{
                                                gridTemplateColumns: `repeat(${dias.length}, minmax(0, 1fr))`,
                                            }}>
                                                {dias.map(({ chave, prof, data, aulas, bloqueios, bloqueiosOriginais, aulasExibidas }, indice) => (
                                                    <div className={styles.diaGrade} key={chave}>
                                                        <div ref={id === gruposColunas[0]?.id && indice === 0 ? reguaRef : undefined}
                                                             className={styles.horas} aria-hidden="true">
                                                            {horasRegua.map(minuto => (
                                                                <div key={minuto} className={styles.hora} style={{ height: posicao(inicioMapa + 60) }}>
                                                                    <b>{minutosParaHora(minuto)}</b>
                                                                </div>
                                                            ))}
                                                        </div>
                                                        <div
                                                            className={styles.coluna}
                                                            style={{
                                                                height: alturaGrade,
                                                                '--meia-hora': `${posicao(inicioMapa + 30)}px`,
                                                            } as CSSProperties}
                                                            onDragOver={(e) => {
                                                                if (!aulaArrastando || ehProfessor || !podeAgendar) return;
                                                                e.preventDefault();
                                                                e.dataTransfer.dropEffect = 'move';
                                                                const colunaRect = e.currentTarget.getBoundingClientRect();
                                                                const proximo = calcularPreviewPorPosicaoY(
                                                                    e.clientY,
                                                                    colunaRect,
                                                                    aulaArrastando,
                                                                    chave,
                                                                    prof.id,
                                                                    data,
                                                                );
                                                                setDragPreview((atual) => {
                                                                    if (
                                                                        atual &&
                                                                        atual.aula.id === proximo.aula.id &&
                                                                        atual.targetChave === proximo.targetChave &&
                                                                        atual.startMinutes === proximo.startMinutes
                                                                    ) {
                                                                        return atual;
                                                                    }
                                                                    return proximo;
                                                                });
                                                            }}
                                                            onDragLeave={(e) => {
                                                                const destinoRelacionado = e.relatedTarget;
                                                                if (!(destinoRelacionado instanceof Node) || !e.currentTarget.contains(destinoRelacionado)) {
                                                                    setDragPreview((atual) => (atual?.targetChave === chave ? null : atual));
                                                                }
                                                            }}
                                                            onDrop={(e) => soltarAulaNaColuna(e, prof, data, chave)}
                                                        >
                                                            {horariosGrade.map((minuto) => {
                                                                const hora = minutosParaHora(minuto);
                                                                const ocupado = bloqueiosOriginais.some((b) => minuto < b.fim && minuto + cfg.intervalo > b.inicio) ||
                                                                    aulas.some(({ aula, inicio, fim }) =>
                                                                        obterMetaStatusR4(aula.status).ocupaHorario && minuto < fim && minuto + cfg.intervalo > inicio);
                                                                return (
                                                                    <div key={hora} className={styles.slot} data-cheio={ocupado} data-fim-hora={(minuto + cfg.intervalo) % 60 === 0}
                                                                         data-drop={false} style={{ height: posicao(Math.min(fimMapa, minuto + cfg.intervalo)) - posicao(minuto) }}>
                                                                        {!ocupado && (podeAgendar || ehProfessor) && (
                                                                            <button data-fora-clipboard type="button"
                                                                                    aria-label={`${ehProfessor && !podeAgendar ? 'Bloquear' : 'Agendar'} ${hora}, ${prof.nome}, ${formatarDiaCurtoPT(data)}`}
                                                                                    onClick={() => abrirModalCriacao(ehProfessor && !podeAgendar ? 'bloqueio' : 'aula', prof.id, hora, data)}>
                                                                                <Plus /><span>{hora}</span>
                                                                            </button>
                                                                        )}
                                                                    </div>
                                                                );
                                                            })}
                                                            {bloqueios.map(({ bloqueio, inicio, fim, faixa, totalFaixas }) => (
                                                                <button type="button" key={bloqueio.id + '-' + inicio} className={styles.bloqueio} disabled={bloqueio.origem !== 'manual'}
                                                                        style={{ top: posicao(inicio), height: alturaEvento(inicio, fim),
                                                                            left: `${faixa / totalFaixas * 100}%`, width: `${100 / totalFaixas}%` }}
                                                                        title={`${bloqueio.origem === 'manual' ? formatarMotivoBloqueio(bloqueio.motivo) : 'Bloqueio de agenda'} · ${minutosParaHora(inicio)}–${minutosParaHora(fim)}`}
                                                                        onClick={() => abrirDetalhesBloqueio(bloqueio, prof.nome)}>
                                                                    <span><Ban />{minutosParaHora(inicio)}–{minutosParaHora(fim)}</span>
                                                                    <strong>BLOQUEIO</strong>
                                                                    <small>{bloqueio.motivo ? formatarMotivoBloqueio(bloqueio.motivo) : 'Indisponível'}</small>
                                                                </button>
                                                            ))}
                                                            {aulasExibidas.map(({ aula, inicio, fim, faixa, totalFaixas }) => {
                                                                const meta = obterMetaStatusR4(aula.status);
                                                                const cor = corAluno ? corAgendaAluno(aula.cor_agenda) : cfg.status[meta.valor]?.cor;
                                                                const fundo = cor || FUNDOS_SOLIDOS_MAPA[meta.valor] || CORES_STATUS_R4[meta.valor] || '#DADEE5';
                                                                const fundoModalidade = escurecerCorSolida(fundo);
                                                                const alunoCompleto = [aula.nome_aluno, aula.serie_aluno, aula.colegio_aluno].filter(Boolean).join(' · ');
                                                                const primeiroNome = aula.nome_aluno.trim().replace(/^(?:#\s*|\[novo\]\s*)+/i, '').split(/\s+/)[0];
                                                                const serieResumida = aula.serie_aluno?.replace(/\s*[-–—·]?\s*\bEnsino\s+(?:Médio|Fundamental)\b/gi, '').trim();
                                                                const alunoResumido = [primeiroNome, aula.colegio_aluno, serieResumida].filter(Boolean).join(' · ');
                                                                const modalidade = modalidadeExibida(aula);
                                                                const disciplina = materiaBase(aula.materia);
                                                                const materiaCompleta = [disciplina, modalidade].filter(Boolean).join(' ');
                                                                const densidade = totalFaixas === 1 ? 'individual' : totalFaixas === 2 ? 'dupla' : 'grupo';
                                                                const horarioCompleto = formatarIntervaloCard(aula);
                                                                const horarioCompacto = horarioCompleto.split(' – ').map((hora) => hora.slice(0, 5)).join('–');
                                                                const nomeCurto = primeiroNome || aula.nome_aluno;
                                                                const alunoDupla = [nomeCurto, serieResumida || aula.colegio_aluno].filter(Boolean).join(' · ');
                                                                const estaArrastandoEsta = aulaArrastando?.id === aula.id;
                                                                return (
                                                                    <button type="button" key={aula.id}
                                                                            className={`${styles.aula} antialiased tabular-nums transition-opacity duration-150 ${estaArrastandoEsta ? 'opacity-35' : ''}`}
                                                                            data-compacta={semana || prof.id === semanaExpandida} data-nome-resumido={!nomeCompleto} data-curta={fim - inicio < 60}
                                                                            data-status={meta.valor} data-densidade={densidade} data-arrastando={estaArrastandoEsta}
                                                                            aria-label={[alunoCompleto, materiaCompleta, horarioCompleto, aula.unidade_nome, textoR4(meta.rotulo)].filter(Boolean).join(' · ')}
                                                                            style={{ top: posicao(inicio), height: alturaEvento(inicio, fim),
                                                                                '--event': cor || CORES_MAPA_R4[meta.valor] || CORES_STATUS_R4[meta.valor],
                                                                                backgroundColor: fundo,
                                                                                '--card-texto': textoSobreCorMapa(fundo) === '#fff' ? '#fff' : '#0F172A',
                                                                                '--badge-aula': fundoModalidade,
                                                                                '--texto-badge-aula': textoSobreCorMapa(fundoModalidade) === '#fff' ? '#fff' : '#0F172A',
                                                                                left: `calc(${faixa / totalFaixas * 100}% + 2px)`, width: `calc(${100 / totalFaixas}% - 4px)` } as CSSProperties}
                                                                            draggable={!ehProfessor && podeAgendar && meta.ocupaHorario}
                                                                            onPointerDown={(e) => {
                                                                                const rect = e.currentTarget.getBoundingClientRect();
                                                                                grabOffsetYRef.current = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
                                                                            }}
                                                                            onDragStart={(e) => iniciarArrasteAula(e, aula, chave, prof.id, data)}
                                                                            onDragEnd={() => {
                                                                                setAulaArrastando(null);
                                                                                setDragPreview(null);
                                                                            }}
                                                                            onMouseEnter={(e) => { if (!apresentacao) abrirHoverCard(e, aula); }}
                                                                            onMouseLeave={() => setHoverCard(null)}
                                                                            onClick={() => { setHoverCard(null); setAulaSelecionada(aula); }}>
                                                                        {densidade === 'individual' ? <>
                                                                            <span className={styles.aulaHora}>{horarioCompleto}</span>
                                                                            <strong><User aria-hidden="true" /><span>{nomeCompleto ? alunoCompleto : alunoResumido}</span></strong>
                                                                            <small><BookOpen aria-hidden="true" /><span>{materiaCompleta}</span></small>
                                                                        </> : <>
                                                                            <span className={styles.aulaHora}>{horarioCompacto}</span>
                                                                            <strong><span>{densidade === 'dupla' ? alunoDupla : nomeCurto}</span></strong>
                                                                            <small className={styles.materiaGrupo}>
                                                                                <span>{disciplina}</span><b className={styles.modalidadeAula}>{modalidade}</b>
                                                                            </small>
                                                                        </>}
                                                                        {densidade !== 'grupo' && (densidade !== 'individual' || fim - inicio >= 60) && aula.unidade_nome && <small className={styles.unidadeAula}>
                                                                            {densidade === 'individual' && <Building2 aria-hidden="true" />}<span>{aula.unidade_nome}</span>
                                                                        </small>}
                                                                    </button>
                                                                );
                                                            })}
                                                            {dragPreview && dragPreview.targetChave === chave && (() => {
                                                                const aulaGhost = dragPreview.aula;
                                                                const metaGhost = obterMetaStatusR4(aulaGhost.status);
                                                                const corGhost = corAluno ? corAgendaAluno(aulaGhost.cor_agenda) : cfg.status[metaGhost.valor]?.cor;
                                                                const fundoGhost = corGhost || FUNDOS_SOLIDOS_MAPA[metaGhost.valor] || CORES_STATUS_R4[metaGhost.valor] || '#DADEE5';
                                                                const fundoModalidadeGhost = escurecerCorSolida(fundoGhost);
                                                                const alunoCompletoGhost = [aulaGhost.nome_aluno, aulaGhost.serie_aluno, aulaGhost.colegio_aluno].filter(Boolean).join(' · ');
                                                                const primeiroNomeGhost = aulaGhost.nome_aluno.trim().replace(/^(?:#\s*|\[novo\]\s*)+/i, '').split(/\s+/)[0];
                                                                const serieResumidaGhost = aulaGhost.serie_aluno?.replace(/\s*[-–—·]?\s*\bEnsino\s+(?:Médio|Fundamental)\b/gi, '').trim();
                                                                const alunoResumidoGhost = [primeiroNomeGhost, aulaGhost.colegio_aluno, serieResumidaGhost].filter(Boolean).join(' · ');
                                                                const modalidadeGhost = modalidadeExibida(aulaGhost);
                                                                const disciplinaGhost = materiaBase(aulaGhost.materia);
                                                                const materiaCompletaGhost = [disciplinaGhost, modalidadeGhost].filter(Boolean).join(' ');
                                                                const intervaloAoVivo = `${dragPreview.startTime} – ${dragPreview.endTime}`;
                                                                const topGhost = ((dragPreview.startMinutes - inicioMapa) / 60) * 52;
                                                                const heightGhost = Math.max((dragPreview.durationMinutes / 60) * 52 - 2, 22);

                                                                return (
                                                                    <div
                                                                        aria-hidden="true"
                                                                        data-curta={dragPreview.durationMinutes < 60}
                                                                        data-status={metaGhost.valor}
                                                                        data-densidade="individual"
                                                                        className={`${styles.aula} antialiased tabular-nums border-2 border-dashed border-[#0284C7] dark:border-[#38BDF8] shadow-xl pointer-events-none z-30`}
                                                                        style={{
                                                                            top: topGhost,
                                                                            height: heightGhost,
                                                                            '--event': corGhost || CORES_MAPA_R4[metaGhost.valor] || CORES_STATUS_R4[metaGhost.valor],
                                                                            backgroundColor: fundoGhost,
                                                                            '--card-texto': textoSobreCorMapa(fundoGhost) === '#fff' ? '#fff' : '#0F172A',
                                                                            '--badge-aula': fundoModalidadeGhost,
                                                                            '--texto-badge-aula': textoSobreCorMapa(fundoModalidadeGhost) === '#fff' ? '#fff' : '#0F172A',
                                                                            left: '2px',
                                                                            width: 'calc(100% - 4px)',
                                                                        } as CSSProperties}
                                                                    >
                                                                        <div className="flex items-center justify-between gap-1.5 w-full min-w-0">
                                                            <span className={`${styles.aulaHora} font-bold tabular-nums truncate`}>
                                                                {intervaloAoVivo}
                                                            </span>
                                                                            <span className="bg-slate-900/90 text-white text-[10px] font-bold px-1.5 py-0.5 rounded tabular-nums shrink-0 leading-none">
                                                                {intervaloAoVivo}
                                                            </span>
                                                                        </div>
                                                                        <strong>
                                                                            <User aria-hidden="true" />
                                                                            <span>{nomeCompleto ? alunoCompletoGhost : alunoResumidoGhost}</span>
                                                                        </strong>
                                                                        <small>
                                                                            <BookOpen aria-hidden="true" />
                                                                            <span>{materiaCompletaGhost}</span>
                                                                        </small>
                                                                        {dragPreview.durationMinutes >= 60 && aulaGhost.unidade_nome && (
                                                                            <small className={styles.unidadeAula}>
                                                                                <Building2 aria-hidden="true" />
                                                                                <span>{aulaGhost.unidade_nome}</span>
                                                                            </small>
                                                                        )}
                                                                    </div>
                                                                );
                                                            })()}
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </section>;
                                    })}
                                    {podeAdicionarProfissional && (
                                        <button type="button" className={styles.adicionarProfissional} data-fora-clipboard
                                                onClick={() => {
                                                    if (ocultos.length) {
                                                        setOcultos([]);
                                                        return;
                                                    }
                                                    setUnidadeManual(unidadeEndereco || 'todas');
                                                    setRascunhoManual(manuais ?? professoresVisiveis.map(prof => prof.id));
                                                    dialogoManual.current?.showModal();
                                                }}>
                                            <Plus aria-hidden="true" />
                                            {textoR4("Adicionar profissional")}
                                        </button>
                                    )}
                                </div>
                            </div>
                        )}
            </div>

            <dialog ref={dialogoOpcoes} aria-labelledby="r4-opcoes-mapa"
                    className={styles.selecaoMapa + ' ' + styles.modalOpcoes + ' transition-all duration-150 ease-out open:scale-100 open:opacity-100 motion-safe:starting:open:scale-95 motion-safe:starting:open:opacity-0'}>
                <header>
                    <h2 id="r4-opcoes-mapa">{painelOpcoes === 'exibicao' ? 'Exibição' : 'Filtros'}</h2>
                    <button type="button" aria-label="Fechar opções" onClick={() => dialogoOpcoes.current?.close()}><X size={18} /></button>
                </header>
                <div className={styles.listaOpcoes}>
                    {painelOpcoes === 'exibicao' ? <>
                        <button className="transition-all duration-150 ease-out active:scale-[0.98]" type="button" onClick={() => aplicarOpcao(() => setNomeCompleto(!nomeCompleto))}>{nomeCompleto ? 'Exibir nome resumido' : 'Exibir nome completo'}</button>
                        <button className="transition-all duration-150 ease-out active:scale-[0.98]" type="button" onClick={() => aplicarOpcao(() => setCorAluno(!corAluno))}>{corAluno ? 'Exibir cor do status' : 'Exibir cor do aluno'}</button>
                        <button className="transition-all duration-150 ease-out active:scale-[0.98]" type="button" onClick={() => aplicarOpcao(() => void alternarApresentacao())}>Tela cheia</button>
                        <button className="transition-all duration-150 ease-out active:scale-[0.98]" type="button" onClick={() => aplicarOpcao(() => setModoVisualizacao(semana ? 'dia' : 'semana'))}>{semana ? 'Ver um dia' : 'Ver semana inteira'}</button>
                        <button className="transition-all duration-150 ease-out active:scale-[0.98]" type="button" disabled={aguardaMapa || Boolean(falhaMapa) || !colunas.length || copiando}
                                onClick={() => aplicarOpcao(() => void copiarMapa())}>{copiando ? 'Copiando…' : 'Copiar print da agenda'}</button>
                    </> : <>
                        <button className="transition-all duration-150 ease-out active:scale-[0.98]" type="button" onClick={() => aplicarOpcao(() => filtrarProfessores(false))}>Todos professores</button>
                        <button className="transition-all duration-150 ease-out active:scale-[0.98]" type="button" onClick={() => aplicarOpcao(() => filtrarProfessores(true))}>Professores com aula</button>
                        <button className="motion-safe:transition-colors duration-150" type="button" aria-pressed={ocultarCanceladas}
                                onClick={() => aplicarOpcao(() => { setHoverCard(null); setOcultarCanceladas((valor) => !valor); })}>
                            {ocultarCanceladas ? 'Exibir aulas canceladas' : 'Ocultar aulas canceladas'}
                        </button>
                        {(!ehProfessor || podeVerOutrasAgendas) && <button className="transition-all duration-150 ease-out active:scale-[0.98]" type="button" onClick={() => aplicarOpcao(() => {
                            setUnidadeManual(unidadeEndereco || 'todas');
                            setRascunhoManual(manuais ?? professoresVisiveis.filter((p) => !ocultos.includes(p.id)).map((p) => p.id));
                            dialogoManual.current?.showModal();
                        })}>Seleção manual</button>}
                    </>}
                </div>
            </dialog>

            <dialog ref={dialogoManual} aria-labelledby="r4-selecao-professores"
                    className={styles.selecaoMapa + ' transition-all duration-150 ease-out open:scale-100 open:opacity-100 starting:open:scale-95 starting:open:opacity-0'}>
                <form className="grid gap-4 p-4" onSubmit={(e) => {
                    e.preventDefault();
                    setManuais(rascunhoManual);
                    setOcultos([]);
                    setSomenteComAula(false);
                    setDatasPorProfessor({});
                    setModoVisualizacao('dia');
                    atualizarEndereco(dataGlobal, unidadeManual);
                    dialogoManual.current?.close();
                }}>
                    <header className="flex items-center justify-between"><h2 id="r4-selecao-professores" className="font-bold">Seleção manual</h2>
                        <button type="button" aria-label="Fechar seleção" onClick={() => dialogoManual.current?.close()}><X size={18} /></button>
                    </header>
                    <label className="grid gap-1 text-sm">Unidade
                        <select className="rounded-lg border border-current/20 p-2 transition-all duration-150 focus:ring-2 focus:ring-sky-500/30"
                                value={unidadeManual} onChange={(e) => {
                            const unidade = e.target.value === 'todas' ? 'todas' : Number(e.target.value);
                            setUnidadeManual(unidade);
                            setRascunhoManual(professoresDaSelecao(unidade).map((p) => p.id));
                        }}>
                            <option value="todas">Todas as unidades</option>
                            {unidadesFiltro.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
                        </select>
                    </label>
                    <div className="flex justify-between gap-2 text-sm">
                        <strong>Professores · {rascunhoManual.length}</strong>
                        <button type="button" onClick={() => setRascunhoManual([])}>Remover todos</button>
                    </div>
                    <div className="flex max-h-64 flex-wrap gap-2 overflow-auto">
                        {professoresDaSelecao(unidadeManual).map((p) => <button type="button" key={p.id} aria-pressed={rascunhoManual.includes(p.id)}
                                                                                className="rounded-lg border border-current/20 px-2.5 py-1.5 text-xs transition-colors duration-200 ease-in-out aria-pressed:bg-sky-700 aria-pressed:text-white"
                                                                                onClick={() => setRascunhoManual((ids) => ids.includes(p.id) ? ids.filter((id) => id !== p.id) : [...ids, p.id])}>
                            {p.nome}{unidadeManual === 'todas' && p.unidade_nome ? ' · ' + p.unidade_nome : ''}
                        </button>)}
                    </div>
                    <button className={styles.primario + ' transition-all duration-150 ease-out hover:brightness-110 hover:shadow-md active:scale-[0.98]'}
                            type="submit">Exibir professores selecionados</button>
                </form>
            </dialog>

            {/* Hover Card Flutuante ao Passar o Mouse na Aula */}
            {hoverCard && (
                <div
                    style={{ left: `${hoverCard.x}px`, top: `${hoverCard.y}px` }}
                    className={`fixed z-50 w-[300px] pointer-events-none border rounded-2xl p-4 shadow-2xl space-y-2.5 antialiased tabular-nums motion-safe:transition-opacity ${
                        escuro
                            ? 'bg-[#151E32] border-[#334155] text-slate-100'
                            : 'bg-white border-slate-200 text-slate-900'
                    }`}
                >
                    <div>
                        <p className="text-xs font-bold text-[#0E7C86] dark:text-[#25A4AF]">
                            {formatarDataExtensoPT(hoverCard.aula.data)}
                        </p>
                        <p className={`text-sm font-extrabold font-mono ${clsTitulo}`}>
                            {formatarIntervaloCard(hoverCard.aula)}
                        </p>
                    </div>

                    <div className="flex items-start gap-2">
                        <User className="w-4 h-4 text-[#0E7C86] shrink-0 mt-0.5" />
                        <div className="min-w-0 wrap-anywhere">
                            <p className={`text-xs font-bold leading-snug ${clsTitulo}`}>
                                {hoverCard.aula.nome_aluno}
                                {hoverCard.aula.serie_aluno
                                    ? ` - ${hoverCard.aula.serie_aluno}`
                                    : ''}
                                {hoverCard.aula.colegio_aluno
                                    ? ` - ${hoverCard.aula.colegio_aluno}`
                                    : ''}
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-semibold">
                            <GraduationCap className="w-3.5 h-3.5 text-[#0E7C86]" />
                            {[materiaBase(hoverCard.aula.materia), modalidadeExibida(hoverCard.aula)].filter(Boolean).join(' ')}
                        </span>
                        <span className="inline-flex items-center gap-1 font-bold uppercase text-[11px]">
                            <Building2 className="w-3.5 h-3.5 text-[#0E7C86]" />
                            {hoverCard.aula.unidade_nome}
                        </span>
                    </div>

                    {hoverCard.aula.observacoes && (
                        <p
                            className={`text-[11px] line-clamp-2 rounded-lg px-2.5 py-1.5 ${
                                escuro
                                    ? 'bg-[#0B0F19] text-slate-300'
                                    : 'bg-slate-100 text-slate-700'
                            }`}
                        >
                            {hoverCard.aula.observacoes}
                        </p>
                    )}

                    <div className="pt-0.5">
                        {(() => {
                            const meta = obterMetaStatusR4(hoverCard.aula.status);
                            return (
                                <span
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold ${meta.clsBadge}`}
                                >
                                    <span className={`w-2 h-2 rounded-full ${meta.corPonto}`} />
                                    {textoR4(meta.rotulo)}
                                </span>
                            );
                        })()}
                    </div>
                </div>
            )}

            {/* Modal de Transferência / Selecione o serviço */}
            {transferenciaPendente && (
                <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
                    <div
                        className={`border rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl ${clsCard}`}
                    >
                        {erroTransferencia && <p role="alert" className={styles.erro}>{erroTransferencia}</p>}
                        {transferenciaPendente.materiaIncompativel ? (
                            <>
                                <h3 className={`text-xl font-extrabold ${clsTitulo}`}>{textoR4("Selecione o serviço")}</h3>

                                <p className={`text-sm leading-relaxed ${clsSubtexto}`}>{textoR4("Transferir para")}{' '}
                                    <strong className={clsTitulo}>
                                        {transferenciaPendente.professorDestino.nome}
                                    </strong>{' '}{textoR4("em")}{' '}
                                    <strong className={clsTitulo}>
                                        {formatarDiaCurtoPT(transferenciaPendente.novaData)}
                                    </strong>{' '}{textoR4("às")}{' '}
                                    <strong className={clsTitulo}>
                                        {transferenciaPendente.novoHorario} – {transferenciaPendente.novoHorarioFim}
                                    </strong>
                                </p>

                                <p className="text-xs font-medium text-[#D97706] dark:text-amber-400 leading-relaxed">{textoR4("O serviço atual não está disponível para este profissional. Selecione um dos serviços abaixo para continuar.")}</p>

                                <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                                    {transferenciaPendente.opcoesServico.map((opcao) => {
                                        const selecionada = servicoEscolhidoId === opcao.id;
                                        return (
                                            <button
                                                key={opcao.id}
                                                type="button"
                                                onClick={() => setServicoEscolhidoId(opcao.id)}
                                                className={`w-full text-left px-4 py-3 rounded-xl border text-sm font-medium transition cursor-pointer ${
                                                    selecionada
                                                        ? 'border-[#0E7C86] bg-[#0E7C86]/10 text-[#0E7C86] dark:text-[#5EEAD4] font-bold ring-1 ring-[#0E7C86]'
                                                        : escuro
                                                            ? 'border-[#334155] bg-[#0F172A] text-slate-200 hover:border-[#0E7C86]/60'
                                                            : 'border-slate-200 bg-white text-slate-800 hover:border-[#0E7C86]/60'
                                                }`}
                                            >
                                                {opcao.label}
                                            </button>
                                        );
                                    })}
                                </div>

                                <div className="grid grid-cols-2 gap-3 pt-2">
                                    <button
                                        type="button"
                                        disabled={salvandoTransferencia || !servicoEscolhidoId}
                                        onClick={() => void confirmarTransferencia()}
                                        className={`py-2.5 px-4 rounded-xl text-white text-sm font-bold transition ${
                                            !servicoEscolhidoId
                                                ? 'bg-slate-400/70 cursor-not-allowed'
                                                : 'bg-[#0E7C86] hover:bg-[#118E99] cursor-pointer shadow-sm'
                                        }`}
                                    >
                                        {salvandoTransferencia ? textoR4("Transferindo...") : textoR4("Confirmar")}
                                    </button>
                                    <button
                                        type="button"
                                        disabled={salvandoTransferencia}
                                        onClick={() => {
                                            setTransferenciaPendente(null);
                                            setServicoEscolhidoId('');
                                        }}
                                        className={`py-2.5 px-4 rounded-xl border text-sm font-bold transition cursor-pointer ${clsSubCard} ${clsTitulo}`}
                                    >{textoR4("Cancelar")}</button>
                                </div>
                            </>
                        ) : (
                            <>
                                <div className="flex items-center gap-2.5">
                                    <span className="w-9 h-9 rounded-xl bg-[#0E7C86]/15 text-[#0E7C86] flex items-center justify-center">
                                        <ArrowRightLeft className="w-4 h-4" />
                                    </span>
                                    <h3 className={`text-lg font-bold ${clsTitulo}`}>{textoR4("Confirmar transferência")}</h3>
                                </div>

                                <p className={`text-sm leading-relaxed ${clsSubtexto}`}>{textoR4("Transferir a aula de")}{' '}
                                    <strong className={clsTitulo}>
                                        {transferenciaPendente.aula.nome_aluno}
                                    </strong>{' '}{textoR4("para")}{' '}
                                    <strong className={clsTitulo}>
                                        {transferenciaPendente.professorDestino.nome}
                                    </strong>{' '}{textoR4("em")}{' '}
                                    <strong className={clsTitulo}>
                                        {formatarDiaCurtoPT(transferenciaPendente.novaData)}
                                    </strong>{' '}{textoR4("às")}{' '}
                                    <strong className={clsTitulo}>
                                        {transferenciaPendente.novoHorario} – {transferenciaPendente.novoHorarioFim}
                                    </strong>{' · '}
                                    {unidadeDaTransferencia(transferenciaPendente.aula, transferenciaPendente.professorDestino)?.nome || 'Sala online indisponível'}?
                                </p>

                                <div className="grid grid-cols-2 gap-3 pt-2">
                                    <button
                                        type="button"
                                        disabled={salvandoTransferencia}
                                        onClick={() => void confirmarTransferencia()}
                                        className="py-2.5 px-4 rounded-xl r4-acao  text-sm font-bold transition cursor-pointer shadow-sm"
                                    >
                                        {salvandoTransferencia ? textoR4("Transferindo...") : textoR4("Confirmar")}
                                    </button>
                                    <button
                                        type="button"
                                        disabled={salvandoTransferencia}
                                        onClick={() => setTransferenciaPendente(null)}
                                        className={`py-2.5 px-4 rounded-xl border text-sm font-bold transition cursor-pointer ${clsSubCard} ${clsTitulo}`}
                                    >{textoR4("Cancelar")}</button>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}

            {/* Modal de Visualização de Bloqueio */}
            {bloqueioSelecionado && (
                <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
                    <div
                        className={`border rounded-2xl max-w-md w-full p-5 space-y-5 shadow-2xl ${clsCard}`}
                    >
                        {erroBloqueio && <p role="alert" className={styles.erro}>{erroBloqueio}</p>}
                        <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3.5">
                                <div
                                    className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                                        escuro
                                            ? 'bg-[#1E293B] text-slate-300'
                                            : 'bg-slate-100 text-slate-600'
                                    }`}
                                >
                                    <Lock className="w-6 h-6" />
                                </div>
                                <div className="min-w-0">
                                    <h3 className={`text-lg font-extrabold ${clsTitulo}`}>{textoR4("Bloqueio")}</h3>
                                    <p className="text-xs font-bold text-[#0E7C86] truncate">
                                        {bloqueioSelecionado.bloqueio.motivo}
                                    </p>
                                    <p className={`text-[11px] mt-0.5 ${clsSubtexto}`}>
                                        {bloqueioSelecionado.professorNome} •{' '}
                                        {formatarDataBR(bloqueioSelecionado.bloqueio.data)} (
                                        {bloqueioSelecionado.bloqueio.hora_inicio} –{' '}
                                        {bloqueioSelecionado.bloqueio.hora_fim})
                                    </p>
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={() => setBloqueioSelecionado(null)}
                                className={`p-1.5 rounded-lg cursor-pointer ${clsSubtexto}`}
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {bloqueioSelecionado.bloqueio.descricao && (
                            <p
                                className={`text-xs rounded-xl px-3 py-2 border ${
                                    escuro
                                        ? 'bg-[#0F172A] border-[#334155] text-slate-300'
                                        : 'bg-slate-50 border-slate-200 text-slate-600'
                                }`}
                            >
                                {bloqueioSelecionado.bloqueio.descricao}
                            </p>
                        )}

                        <div
                            className={`pt-4 border-t grid grid-cols-2 gap-3 ${
                                escuro ? 'border-[#232B35]' : 'border-slate-100'
                            }`}
                        >
                            <button
                                type="button"
                                disabled={salvandoBloqueio}
                                onClick={() => void excluirBloqueioSelecionado()}
                                className={`py-2.5 px-4 rounded-xl border text-sm font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer ${
                                    escuro
                                        ? 'border-[#334155] bg-[#0F172A] text-rose-400 hover:bg-rose-500/15'
                                        : 'border-slate-200 bg-white text-slate-600 hover:text-rose-600 hover:border-rose-300'
                                }`}
                            >
                                <Trash2 className="w-4 h-4" />
                                {salvandoBloqueio ? textoR4("Excluindo...") : textoR4("Excluir")}
                            </button>

                            <button
                                type="button"
                                disabled={salvandoBloqueio}
                                onClick={iniciarEdicaoBloqueio}
                                className={`py-2.5 px-4 rounded-xl border text-sm font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer ${
                                    escuro
                                        ? 'border-[#334155] bg-[#0F172A] text-slate-100 hover:border-[#0E7C86]'
                                        : 'border-slate-200 bg-white text-slate-800 hover:border-[#0E7C86] hover:text-[#0E7C86]'
                                }`}
                            >
                                <Pencil className="w-4 h-4" />{textoR4("Editar bloqueio")}</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal de Edição de Bloqueio */}
            {bloqueioEditando && <ModalBloqueioR4 escuro={escuro}
                                                  bloqueio={bloqueioEditando.bloqueio} professorNome={bloqueioEditando.professorNome}
                                                  professorIdInicial={bloqueioEditando.bloqueio.professor_id ?? 0}
                                                  dataInicial={bloqueioEditando.bloqueio.data}
                                                  onFechar={() => setBloqueioEditando(null)} onSalvo={onRecarregarDadosAction} />}

            {distribuirAberto && roleUsuario === 'admin' && <ModalDistribuicaoUnidades
                key={dataGlobal}
                data={dataGlobal}
                dataFormatada={formatarDataExtensoPT(dataGlobal)}
                professores={professores}
                unidades={unidades}
                distribuicao={distribuicoes[dataGlobal] ?? {}}
                escuro={escuro}
                onFechar={() => setDistribuirAberto(false)}
                onSalvo={dia => {
                    setDistribuicoes(atual => ({ ...atual, [dataGlobal]: dia }));
                    setDistribuirAberto(false);
                    setTentativaDistribuicao(atual => atual + 1);
                }}
            />}

            {modalNovoAberto && <ModalNovoAgendamentoR4
                aberto
                onFecharAction={() => setModalNovoAberto(false)}
                modoInicial={modalNovoModo}
                escuro={escuro}
                roleUsuario={roleUsuario}
                professorTravadoId={professorTravadoId}
                unidadeInicialId={distribuicoesPorGrupo[modalDataInicial]?.[modalProfInicial] ??
                    (professores.find((prof) => prof.id === modalProfInicial)?.unidade_id || unidadeIdAtiva || 0)}
                professorInicialId={modalProfInicial}
                dataInicial={modalDataInicial}
                horaInicial={modalHoraInicial}
                unidades={unidades}
                professores={professores}
                alunos={alunos}
                onSucessoAction={onRecarregarDadosAction}
                classes={classes}
            />}

            <ModalDetalhesAulaR4
                aula={aulaSelecionada}
                onFecharAction={() => setAulaSelecionada(null)}
                roleUsuario={roleUsuario}
                onAtualizadoAction={onRecarregarDadosAction}
                onNotificarAlteracaoAction={dispararNotificacaoClinCare}
                unidades={unidades}
                professores={professores}
                alunos={alunos}
                escuro={escuro}
            />

            <ToastClinCareR4
                notificacao={notificacaoToast}
                onFechar={fecharNotificacaoClinCare}
            />
        </section>
    );
}