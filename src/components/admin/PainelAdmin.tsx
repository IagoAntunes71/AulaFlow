'use client';
import { iniciarPollingVisivel } from '@/lib/polling-visivel';
import ModuleLoadingState, { InlineLoadingState } from '@/components/ui/ModuleLoadingState';
import { useTituloAbaR4 } from '@/lib/use-titulo-aba-r4';
import TopbarAdminR4 from './TopbarAdminR4';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'motion/react';
import NotificacoesEquipeR4, { desativarPushEquipe } from '@/components/pwa/NotificacoesEquipeR4';
import { LISTA_STATUS_AULA_R4, normalizarStatusAulaR4, type StatusAulaR4 } from '@/lib/agenda-status-r4';
import { materiaBase, rotuloMateriaAula } from '@/lib/materia-aula';
import { intervaloAula } from './mapa-dia-horarios';
import { useTextoR4 } from '@/components/TextosInterfaceR4';
import InstalacaoPwaR4 from '@/components/pwa/InstalacaoPwaR4';


import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { padraoEscolarR4 } from '../padrao-escolar-r4';
import { useRouter } from 'next/navigation';
import type { SessaoAdmin } from '@/lib/admin-auth';
import { enderecoAdmin, MODULOS_GESTAO, MODULOS_PORTAL, podeAcessarModulo } from '@/lib/admin-navegacao';
import { BarraLayoutR4, LayoutR4Context, useEditorLayoutR4 } from './EditorLayoutR4';
import { CardsLayoutR4, TextosLivresR4, TextoLayoutR4 } from './ConteudoLayoutR4';
import InicioAdminR4, { type ResumoSemana } from './InicioAdminR4';
import {
    Building2,
    CalendarDays,
    CalendarPlus,
    Camera,
    ChevronLeft,
    ClipboardCheck,
    Download,
    ExternalLink,
    Eye,
    EyeOff,
    FileText,
    GraduationCap,
    LibraryBig,
    Settings2,
    ChartNoAxesCombined,
    MessageSquareCheck,
    Fingerprint,
    Lock,
    Mail,
    ScanFace,
    LayoutGrid,
    LogOut,
    Menu,
    MessageCircle,
    Moon,
    Play,
    Power,
    RefreshCw,
    Search,
    PanelLeft,
    Sun,
    UserCog,
    Users,
    X,
    XCircle,
} from 'lucide-react';
import AdminWhatsApp from '@/components/AdminWhatsApp';
import LogoR4 from '@/components/LogoR4';
import {
    ModoChaveMestra,
    avaliarStatusChaveMestra,
} from '@/lib/horarios-reforco';
import { TEXTOS_PORTAL_PADRAO, TextosPortal } from '@/lib/portal-textos-padrao';
import RetencaoAlunosR4 from './RetencaoAlunosR4';
import AbaAlunos from './AbaAlunos';
import AdminColegios from '@/components/AdminColegios';
import FichaAlunosR4 from './FichaAlunosR4';
import AbaDatas from './AbaDatas';
import AbaMapaDia from './AbaMapaDia';
import AvisosEquipeR4 from './AvisosEquipeR4';
import ComunicadosProfessorR4 from './ComunicadosProfessorR4';
import PainelProfessorR4 from './PainelProfessorR4';
import { obterAgoraBahia } from '@/lib/horarios-reforco';
import DiretorioProfessoresR4 from './DiretorioProfessoresR4';
import AbaProfessores from './AbaProfessores';
import { ConfiguracoesOperacaoR4, RelatorioOperacaoR4, useOperacaoR4 } from './OperacaoPainelR4';
import PixFechamentoAdminR4 from './PixFechamentoAdminR4';
import { ArrowDownUp, Wallet } from 'lucide-react';
import PainelReforco from './PainelReforco';
import FluxoCaixaR4 from './FluxoCaixaR4';
import RecepcaoR4 from './RecepcaoR4';
import EditorCoresInterface from './EditorCoresInterface';
import { useCoresR4, variaveisCoresR4 } from '@/components/CoresInterfaceR4';
import EditorTextosInterface from './EditorTextosInterface';
import AbaTextosPortal from './AbaTextosPortal';
import AbaUnidades from './AbaUnidades';
import ModalPerfilAdmin from './ModalPerfilAdmin';
import {
    AbaAdmin,
    AgendamentoAdmin,
    AlunoAdmin,
    BloqueioAdmin,
    DataAdmin,
    PerfilAdmin,
    ProfessorAdmin,
    ResponsavelContaAdmin,
    TemaClasses,
    UnidadeAdmin,
    comprimirImagemAvatar,
    formatarDataBR,
    obterIniciais,
} from './types';

function materiaAgendamento(aula: AgendamentoAdmin) {
    const intervalo = intervaloAula(aula);
    return rotuloMateriaAula(aula.materia, intervalo.fim - intervalo.inicio);
}

function escaparCelulaCSV(valor: unknown): string {
    const texto = String(valor ?? '').replace(/\r?\n/g, ' ').trim();
    if (texto.includes(';') || texto.includes('"')) {
        return `"${texto.replace(/"/g, '""')}"`;
    }
    return texto;
}

export default function PainelAdmin({
                                        sessaoInicial,
                                        pagina,
                                        professorId,
                                    }: {
    professorId?: number; sessaoInicial: SessaoAdmin | null;
    pagina: AbaAdmin;
}) {
    const textoR4 = useTextoR4();
    const { paleta } = useCoresR4();
    const { cfg: operacao, carregado: operacaoCarregada } = useOperacaoR4();
    const router = useRouter();
    const [autenticado, setAutenticado] = useState(Boolean(sessaoInicial));
    const [emailLogin, setEmailLogin] = useState('');
    const [senha, setSenha] = useState('');
    const [mostrarSenhaLogin, setMostrarSenhaLogin] = useState(false);
    const [erroLogin, setErroLogin] = useState<string | null>(null);
    const [entrando, setEntrando] = useState(false);
    const [avisoBiometria, setAvisoBiometria] = useState(false);
    const [pushProfessorAtivo, setPushProfessorAtivo] = useState<boolean | null>(null);
    const ativarPushProfessor = useRef<(() => void) | null>(null);

    const [tema, setTema] = useState<'escuro' | 'claro'>('escuro');
    const [menuMobileAberto, setMenuMobileAberto] = useState(false);
    const reduzirSidebar = useReducedMotion();
    const [buscaSidebar, setBuscaSidebar] = useState("");
    const [gestaoSidebar, setGestaoSidebar] = useState(false);
    const buscaSidebarRef = useRef<HTMLInputElement>(null);
    const [preferenciaSidebar, setPreferenciaSidebar] = useState<{ aba: typeof pagina; recolhida: boolean }>();

    const [resumoSemana, setResumoSemana] = useState<ResumoSemana | null>(null);
    const [carregandoDados, setCarregandoDados] = useState(true);
    const [estadoPainel, setEstadoPainel] = useState<{ mapa: string; erro?: string } | null>(null);
    const [mesProfessor, setMesProfessor] = useState(() => obterAgoraBahia().dataISO.slice(0, 7));
    const [consultaProfessor, setConsultaProfessor] = useState<{ mes: string; erro?: string } | null>(null);

    const [perfilAtual, setPerfilAtual] = useState<PerfilAdmin>({
        id: 0,
        nome: 'Administrador R4',
        email: '',
        foto_url: null,
        role: 'admin',
        professor_id: null,
        ...sessaoInicial,
    });
    const aba = podeAcessarModulo(perfilAtual.role, pagina, (!operacaoCarregada && pagina === 'fluxo-caixa') || (perfilAtual.role !== 'admin' && operacao.permissoes[perfilAtual.role].fluxoCaixa)) ? pagina : 'inicio';
    const inicio = aba === 'inicio';
    useTituloAbaR4(inicio ? (autenticado ? 'Painel' : 'Acesso da Equipe') : undefined);
    const mapa = aba === 'mapa';
    const sidebarRecolhida = preferenciaSidebar?.aba === aba ? preferenciaSidebar.recolhida : !inicio;
    if (preferenciaSidebar && preferenciaSidebar.aba !== aba) setPreferenciaSidebar(undefined);
    const [dicaSidebar, setDicaSidebar] = useState<{ texto: string; x: number; y: number }>();
    function dicaMenu(texto: string, visivel: boolean) {
        const mostrar = (evento: { currentTarget: HTMLElement }) => {
            const caixa = evento.currentTarget.getBoundingClientRect();
            setDicaSidebar({ texto, x: caixa.right + 12, y: caixa.top + caixa.height / 2 });
        };
        return visivel ? { 'aria-label': texto, onPointerEnter: mostrar, onFocus: mostrar,
            onPointerLeave: () => setDicaSidebar(undefined), onBlur: () => setDicaSidebar(undefined) } : {};
    }
    const admin = perfilAtual.role === 'admin';
    const editorLayout = useEditorLayoutR4(autenticado && perfilAtual.role !== 'professor', admin, tema, inicio ? undefined : aba);
    const [painelLayout, setPainelLayout] = useState<HTMLDivElement | null>(null);

    const professor = perfilAtual.role === 'professor';
    const mesConsulta = professor ? mesProfessor : '';
    const [perfisAdmin, setPerfisAdmin] = useState<PerfilAdmin[]>([]);
    const [modalPerfilAberto, setModalPerfilAberto] = useState(false);
    const [abaModalPerfil, setAbaModalPerfil] = useState<'meu' | 'equipe'>('meu');
    const [feedbackModalPerfil, setFeedbackModalPerfil] = useState<{
        tipo: 'sucesso' | 'erro';
        texto: string;
    } | null>(null);

    const sinoProfessor = useRef<HTMLButtonElement>(null);
    const inputFotoRapidaRef = useRef<HTMLInputElement | null>(null);

    const [textosPortal, setTextosPortal] = useState<TextosPortal>(
        TEXTOS_PORTAL_PADRAO
    );


    const [modoChaveMestra, setModoChaveMestra] =
        useState<ModoChaveMestra>('auto');
    const [sistemaAbertoAgora, setSistemaAbertoAgora] = useState<boolean>(() =>
        avaliarStatusChaveMestra('auto').aberto
    );
    const [salvandoChaveMestra, setSalvandoChaveMestra] =
        useState<boolean>(false);

    const [unidades, setUnidades] = useState<UnidadeAdmin[]>([]);
    const [professores, setProfessores] = useState<ProfessorAdmin[]>([]);
    const [responsaveis, setResponsaveis] = useState<ResponsavelContaAdmin[]>([]);
    const [alunos, setAlunos] = useState<AlunoAdmin[]>([]);
    const [totalAlunos, setTotalAlunos] = useState<number | undefined>();
    const [abaConfiguracoes, setAbaConfiguracoes] = useState<'operacao' | 'colegios'>('operacao');
    const [datasLiberadas, setDatasLiberadas] = useState<DataAdmin[]>([]);
    const [agendamentos, setAgendamentos] = useState<AgendamentoAdmin[]>([]);
    const [bloqueios, setBloqueios] = useState<BloqueioAdmin[]>([]);

    const [filtroMes, setFiltroMes] = useState<string>('');
    const [filtroUnidade, setFiltroUnidade] = useState<string>('todas');
    const [filtroProfessor, setFiltroProfessor] = useState<string>('todos');
    const [filtroColegio, setFiltroColegio] = useState<string>('todos');
    const [filtroStatus, setFiltroStatus] = useState<string>('todos');
    const [salvandoStatusId, setSalvandoStatusId] = useState<number | null>(null);
    const [retornoStatus, setRetornoStatus] = useState<{ texto: string; erro: boolean } | null>(null);

    useLayoutEffect(() => {
        let salvo: string | null = null;
        try { salvo = window.localStorage.getItem('r4_admin_tema'); } catch {}
        if (salvo === 'claro' || salvo === 'escuro') {
            setTema(salvo);
        }
    }, []);

    function alternarTema() {
        if (editorLayout.ocupado) return;
        if (editorLayout.ativo) {
            if (!window.confirm('Trocar de tema e descartar as alterações ainda não salvas?')) return;
            editorLayout.fechar();
        }
        setTema((prev) => {
            const proximo = prev === 'escuro' ? 'claro' : 'escuro';
            try { window.localStorage.setItem('r4_admin_tema', proximo); } catch {}
            return proximo;
        });
    }


    const carregarPerfis = useCallback(async (signal?: AbortSignal) => {
        try {
            const resPerfis = await fetch('/api/admin/perfis', { cache: 'no-store', signal });

            if (resPerfis.ok) {
                const jsonP = await resPerfis.json();
                if (signal?.aborted) return;
                if (jsonP.perfilAtual) {
                    setPerfilAtual(jsonP.perfilAtual);
                }
                setPerfisAdmin(jsonP.perfis || []);
            }

        } catch {
            // Ignora falha silenciosa
        }
    }, []);

    const [distribuicoesMapa, setDistribuicoesMapa] = useState<Array<{ data: string; professor_id: number; unidade_id: number }>>([]);
    const [datasMapa, setDatasMapa] = useState('');
    const painelInicial = estadoPainel === null;
    const erroPainel = estadoPainel?.erro;
    const consultaMapa = aba === 'mapa' ? datasMapa : '';
    const somenteReferencias = !professor && [
        'portal', 'portal-regras', 'configuracoes', 'controle-alunos', 'fluxo-caixa', 'painel-reforco',
        'pix-fechamento', 'metas', 'textos', 'portal-textos', 'whatsapp',
    ].includes(aba);
    const carregarDadosPerfil = autenticado && (!mapa || modalPerfilAberto);
    useEffect(() => {
        if (!carregarDadosPerfil) return;
        const pedido = new AbortController();
        void carregarPerfis(pedido.signal);
        return () => pedido.abort();
    }, [carregarDadosPerfil, carregarPerfis]);

    useEffect(() => {
        if (!autenticado || aba !== 'portal-textos') return;
        const pedido = new AbortController();
        void fetch('/api/admin/textos-portal', { cache: 'no-store', signal: pedido.signal })
            .then(async resposta => {
                if (!resposta.ok) return;
                const dados = await resposta.json();
                if (!pedido.signal.aborted && dados.textos) setTextosPortal(dados.textos);
            })
            .catch(() => {});
        return () => pedido.abort();
    }, [autenticado, aba]);

    const carregarDados = useCallback(async (signal?: AbortSignal, silencioso = false) => {
        if (mapa && !consultaMapa) return;
        if (!silencioso) setCarregandoDados(true);
        try {
            const params = new URLSearchParams();
            if (consultaMapa) {
                params.set('datasMapa', consultaMapa);
                params.set('escopo', 'mapa');
            }
            else if (mesConsulta) params.set('mesProfessor', mesConsulta);
            else if (inicio) params.set('escopo', 'inicio');
            else if (aba === 'alunos') params.set('escopo', 'alunos');
            else if (somenteReferencias) params.set('escopo', 'referencias');
            const url = '/api/admin/painel?' + params;
            const res = await fetch(url, { cache: 'no-store', signal });
            if (signal?.aborted) return;
            if (res.status === 401) {
                setAutenticado(false);
                return;
            }
            const json = await res.json();
            if (signal?.aborted) return;
            if (!res.ok) throw new Error(json.error || 'Falha ao carregar a agenda.');
            if (mesConsulta) setConsultaProfessor({ mes: mesConsulta });

            if (json.sessao) {
                setPerfilAtual((prev) => ({
                    ...prev,
                    ...(consultaMapa ? { foto_url: json.sessao.foto_url ?? null } : {}),
                    id: json.sessao.id,
                    nome: json.sessao.nome,
                    email: json.sessao.email,
                    role: json.sessao.role || 'admin',
                    professor_id: json.sessao.professor_id ?? null,
                }));


            }

            if (json.chaveMestra) {
                setModoChaveMestra(json.chaveMestra.modo || 'auto');
                setSistemaAbertoAgora(Boolean(json.chaveMestra.aberto));
            }


            setUnidades(json.unidades || []);
            setProfessores(json.professores || []);
            setAlunos(json.alunos || []);
            setTotalAlunos(typeof json.totalAlunos === 'number' ? json.totalAlunos : undefined);
            setResponsaveis(json.responsaveis || []);
            setDatasLiberadas(json.datasLiberadas || []);
            setAgendamentos(json.agendamentos || []);
            setResumoSemana(json.resumoSemana || null);
            setBloqueios(json.bloqueios || []);
            setDistribuicoesMapa(json.distribuicoes || []);
            setEstadoPainel({ mapa: consultaMapa });

        } catch (erro) {
            if (!silencioso && !signal?.aborted) setEstadoPainel(atual => atual?.mapa === consultaMapa && !atual.erro
                ? atual : { mapa: consultaMapa, erro: erro instanceof Error ? erro.message : 'Falha ao carregar o painel.' });
            if (mesConsulta && !signal?.aborted) setConsultaProfessor({
                mes: mesConsulta, erro: erro instanceof Error ? erro.message : 'Falha ao carregar a agenda.',
            });
        } finally {
            if (!silencioso && !signal?.aborted) setCarregandoDados(false);
        }
    }, [mapa, mesConsulta, consultaMapa, somenteReferencias, inicio, aba]);

    useEffect(() => {
        if (!autenticado) return;
        const pedido = new AbortController();
        void carregarDados(pedido.signal);
        return () => pedido.abort();
    }, [autenticado, carregarDados]);

    useEffect(() => {
        if (!autenticado || (aba !== 'inicio' && aba !== 'mapa')) return;
        const pedido = new AbortController();
        let atualizando = false;
        async function atualizarAgenda() {
            if (document.hidden || atualizando) return;
            atualizando = true;
            try { await carregarDados(pedido.signal, true); }
            finally { atualizando = false; }
        }
        const pararPolling = iniciarPollingVisivel(() => void atualizarAgenda());
        return () => {
            pedido.abort();
            pararPolling();
        };
    }, [autenticado, aba, carregarDados]);

    async function handleTrocaFotoRapida(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;

        try {
            const base64 = await comprimirImagemAvatar(file);

            if (perfilAtual.id === 0) {
                setPerfilAtual((prev) => ({ ...prev, foto_url: base64 }));
                setAbaModalPerfil('meu');
                setFeedbackModalPerfil({
                    tipo: 'erro',
                    texto:
                        'Foto carregada! Preencha seu Nome, E-mail e uma Senha abaixo para ativar seu perfil pessoal e salvar sua foto.',
                });
                setModalPerfilAberto(true);
                return;
            }

            const res = await fetch('/api/admin/perfis', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    id: perfilAtual.id,
                    foto_url: base64,
                }),
            });

            if (res.ok) {
                setPerfilAtual((prev) => ({ ...prev, foto_url: base64 }));
                await carregarPerfis();
            }
        } catch {
            setFeedbackModalPerfil({
                tipo: 'erro',
                texto: 'Não foi possível processar esta imagem.',
            });
            setModalPerfilAberto(true);
        }
    }

    async function alterarChaveMestra(novoModo: ModoChaveMestra) {
        setSalvandoChaveMestra(true);
        try {
            const res = await fetch('/api/admin/configuracoes', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ modo: novoModo }),
            });
            if (res.ok) {
                const json = await res.json();
                setModoChaveMestra(json.modo);
                setSistemaAbertoAgora(Boolean(json.aberto));
            }
        } finally {
            setSalvandoChaveMestra(false);
        }
    }

    function handleBiometricLogin() {
        setAvisoBiometria(true);
    }

    async function handleLogin(e: React.FormEvent) {
        e.preventDefault();
        if (entrando || !senha) return;

        const modoLogin = emailLogin.trim() ? 'perfil' : 'master';
        setAvisoBiometria(false);
        setErroLogin(null);
        setEntrando(true);
        try {
            const res = await fetch('/api/admin/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    modo: modoLogin,
                    email: modoLogin === 'perfil' ? emailLogin : '',
                    senha,
                }),
            });
            const json = await res.json();
            if (!res.ok) {
                setErroLogin(json.error || 'Falha no login.');
                return;
            }
            setSenha('');
            if (json.perfil) {
                setPerfilAtual({
                    id: json.perfil.id,
                    nome: json.perfil.nome,
                    email: json.perfil.email,
                    foto_url: null,
                    role: json.perfil.role || 'admin',
                    professor_id: json.perfil.professor_id ?? null,
                });
            }
            setAutenticado(true);
            window.dispatchEvent(new Event('r4-sessao-alterada'));
        } finally {
            setEntrando(false);
        }
    }

    async function handleLogout() {
        await desativarPushEquipe().catch(() => {});
        const resposta = await fetch('/api/admin/login', { method: 'DELETE' });
        if (!resposta.ok && perfilAtual.role === 'professor') throw new Error('Não foi possível sair.');
        setAutenticado(false);
        window.dispatchEvent(new Event('r4-sessao-alterada'));
        if (pagina !== 'inicio') router.replace('/admin');
    }

    async function alterarStatusAgendamento(id: number, status: StatusAulaR4) {
        if (salvandoStatusId !== null) return;
        setSalvandoStatusId(id);
        setRetornoStatus(null);
        try {
            const resposta = await fetch('/api/admin/agendamentos', {
                method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id, status }),
            });
            const dados = await resposta.json().catch(() => ({}));
            if (!resposta.ok) throw new Error(dados.error || 'Não foi possível atualizar o status.');
            setAgendamentos((atuais) => atuais.map((aula) => aula.id === id ? { ...aula, status: dados.status || status } : aula));
            setRetornoStatus({ texto: dados.aviso || 'Status atualizado.', erro: false });
            void carregarDados(undefined, true);
        } catch (erro) {
            setRetornoStatus({ texto: erro instanceof Error ? erro.message : 'Falha ao atualizar o status.', erro: true });
        } finally {
            setSalvandoStatusId(null);
        }
    }

    const clsCard = 'r4-painel shadow-xs';
    const clsSubCard = 'r4-painel-secundario';
    const escuro = tema === 'escuro';
    const clsInput = 'bg-[var(--r4-controle)] border-[var(--r4-borda)] text-[var(--r4-leitura)] placeholder:text-[var(--r4-placeholder)] transition-all duration-150 ease-out focus:border-sky-500 focus:ring-2 focus:ring-sky-500/30';
    const clsTitulo = 'r4-texto';
    const clsSubtexto = 'r4-subtexto';

    const classesCompartilhadas: TemaClasses = {
        clsCard,
        clsSubCard,
        clsInput,
        clsTitulo,
        clsSubtexto,
    };

    if (!autenticado) {
        const rotuloTema = escuro ? 'Ativar tema claro' : 'Ativar tema escuro';
        const rotuloSenha = mostrarSenhaLogin ? textoR4('Ocultar senha') : textoR4('Ver senha');
        const campoLogin = `min-h-12 w-full rounded-xl border py-3 pl-11 text-base outline-none transition-all duration-150 ease-out focus:border-sky-500 focus:ring-2 focus:ring-sky-500/30 ${
            escuro
                ? 'border-slate-600 bg-[#151E32] text-slate-100 placeholder:text-slate-400'
                : 'border-slate-300 bg-[#F8FAFC] text-[#10233B] placeholder:text-slate-500'
        }`;
        const botaoIcone = `grid size-11 cursor-pointer place-items-center rounded-xl transition-all duration-150 ease-out active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${
            escuro ? 'text-sky-300 hover:bg-[#151E32]' : 'text-sky-800 hover:bg-sky-50'
        }`;

        return (
            <main
                data-tema={tema}
                className={`relative isolate grid min-h-[100dvh] place-items-center px-4 pb-10 pt-20 transition-colors duration-200 ease-in-out sm:px-6 ${
                    escuro ? 'bg-[#0B0F19] text-slate-100' : 'bg-white text-[#10233B]'
                }`}
            >
                <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-0 -z-10 bg-repeat transition-opacity duration-200 ${escuro ? 'opacity-[0.05]' : 'opacity-[0.06]'}`}
                    style={{ backgroundImage: padraoEscolarR4[tema] }}
                />
                <button
                    type="button"
                    onClick={alternarTema}
                    aria-label={rotuloTema}
                    title={rotuloTema}
                    className={`absolute right-4 top-[max(1rem,env(safe-area-inset-top))] sm:right-6 ${botaoIcone}`}
                >
                    {escuro ? <Sun aria-hidden="true" className="size-5" /> : <Moon aria-hidden="true" className="size-5" />}
                </button>

                <section aria-labelledby="titulo-login-r4" className="w-full max-w-sm">
                    <header className="mb-8 flex flex-col items-center gap-3 text-center">
                        <Image src="/logo-r4-natal.png" alt="" width={88} height={100} className="h-20 w-auto object-contain" loading="eager" unoptimized />
                        <h1 id="titulo-login-r4" className="text-3xl font-extrabold tracking-[0.14em]">PORTAL R4</h1>
                    </header>

                    <div className={`rounded-2xl border p-5 transition-colors duration-200 sm:p-6 ${
                        escuro ? 'border-slate-700 bg-[#151E32] shadow-xl shadow-black/20' : 'border-slate-200 bg-white shadow-xl shadow-slate-900/5'
                    }`}>
                        <form onSubmit={handleLogin} aria-busy={entrando} className="space-y-4">
                            <div>
                                <label htmlFor="email-admin" className="mb-1.5 block text-sm font-semibold">E-mail</label>
                                <div className="relative">
                                    <Mail aria-hidden="true" className={`pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 ${escuro ? 'text-sky-300' : 'text-sky-700'}`} />
                                    <input
                                        id="email-admin"
                                        name="email"
                                        type="email"
                                        autoComplete="username"
                                        autoCapitalize="none"
                                        spellCheck={false}
                                        value={emailLogin}
                                        onChange={(e) => setEmailLogin(e.target.value)}
                                        placeholder="seuemail@metodor4.com.br"
                                        className={`${campoLogin} pr-3`}
                                    />
                                </div>
                            </div>

                            <div>
                                <label htmlFor="senha-admin" className="mb-1.5 block text-sm font-semibold">Senha</label>
                                <div className="relative">
                                    <Lock aria-hidden="true" className={`pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 ${escuro ? 'text-sky-300' : 'text-sky-700'}`} />
                                    <input
                                        id="senha-admin"
                                        name="senha"
                                        type={mostrarSenhaLogin ? 'text' : 'password'}
                                        autoComplete="current-password"
                                        required
                                        value={senha}
                                        onChange={(e) => setSenha(e.target.value)}
                                        placeholder="Digite sua senha"
                                        className={`${campoLogin} pr-11`}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setMostrarSenhaLogin((valor) => !valor)}
                                        aria-label={rotuloSenha}
                                        title={rotuloSenha}
                                        className={`absolute right-0.5 top-1/2 -translate-y-1/2 ${botaoIcone}`}
                                    >
                                        {mostrarSenhaLogin ? <EyeOff aria-hidden="true" className="size-4" /> : <Eye aria-hidden="true" className="size-4" />}
                                    </button>
                                </div>
                            </div>

                            {erroLogin && (
                                <p role="alert" className={`rounded-xl border px-3.5 py-2.5 text-sm font-medium ${
                                    escuro ? 'border-red-400/30 bg-red-400/10 text-red-300' : 'border-red-200 bg-red-50 text-red-800'
                                }`}>
                                    {erroLogin}
                                </p>
                            )}

                            <button
                                type="submit"
                                disabled={entrando}
                                className={`min-h-12 w-full cursor-pointer rounded-xl px-4 py-3 text-base font-semibold transition-all duration-150 ease-out enabled:hover:brightness-110 enabled:hover:shadow-md enabled:active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 disabled:cursor-wait disabled:opacity-70 ${
                                    escuro ? 'bg-[#38BDF8] text-[#0B0F19]' : 'bg-sky-700 text-white'
                                }`}
                            >
                                {entrando ? textoR4('Verificando...') : textoR4('Acessar Painel')}
                            </button>
                        </form>

                        <div className={`my-4 flex items-center gap-3 text-xs font-medium ${escuro ? 'text-slate-400' : 'text-slate-600'}`}>
                            <span aria-hidden="true" className={`h-px flex-1 ${escuro ? 'bg-slate-700' : 'bg-slate-200'}`} />
                            Ou
                            <span aria-hidden="true" className={`h-px flex-1 ${escuro ? 'bg-slate-700' : 'bg-slate-200'}`} />
                        </div>

                        <button
                            type="button"
                            onClick={handleBiometricLogin}
                            className={`flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-xl border px-3 py-3 text-left text-sm font-semibold transition-all duration-200 ease-out hover:border-sky-500/40 hover:shadow-md active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 motion-safe:hover:-translate-y-0.5 ${
                                escuro ? 'border-slate-700 bg-[#151E32]' : 'border-slate-200 bg-[#F8FAFC]'
                            }`}
                        >
                            <span aria-hidden="true" className={`flex shrink-0 items-center gap-1.5 ${escuro ? 'text-sky-300' : 'text-sky-700'}`}>
                                <ScanFace className="size-5" />
                                <Fingerprint className="size-5" />
                            </span>
                            <span>Entrar com Face ID ou biometria do celular</span>
                        </button>
                        <div role="status">
                            {avisoBiometria && (
                                <p className={`mt-3 rounded-xl px-3 py-2.5 text-sm leading-relaxed motion-safe:transition-[opacity,scale] motion-safe:duration-150 motion-safe:ease-out motion-safe:starting:scale-95 motion-safe:starting:opacity-0 ${
                                    escuro ? 'bg-sky-400/10 text-sky-200' : 'bg-sky-50 text-sky-900'
                                }`}>
                                    A biometria estará disponível na versão PWA instalada.
                                </p>
                            )}
                        </div>
                    </div>
                </section>
            </main>
        );
    }


    const confirmadosCount = agendamentos.filter(
        (a) => a.status === 'confirmado'
    ).length;

    const professoresUnicosCount = new Set(
        professores
            .filter((p) => p.ativo)
            .map((p) =>
                p.grupo_professor
                    ? `grupo:${p.grupo_professor}`
                    : `nm:${p.nome.trim().toLowerCase()}`
            )
    ).size;

    const itensMenuLateral: {
        id: AbaAdmin;
        rotulo: string;
        subtitulo: string;
        badge?: number;
        icone: React.ReactNode;
    }[] = [
        { id: 'inicio', rotulo: 'Início', subtitulo: 'Visão geral e atalhos', icone: <LayoutGrid className="w-4 h-4" /> },
        { id: 'portal', rotulo: 'Portal do Aluno', subtitulo: 'Acesso, textos e automação', icone: <LibraryBig className="w-4 h-4" /> },
        { id: 'portal-textos', rotulo: 'Textos do Portal', subtitulo: 'Conteúdo exibido às famílias', icone: <FileText className="w-4 h-4" /> },
        { id: 'configuracoes', rotulo: 'Configurações', subtitulo: 'Agenda e permissões', icone: <Settings2 className="w-4 h-4" /> },
        { id: 'controle-alunos', rotulo: 'Controle dos Alunos', subtitulo: 'Acompanhe frequência e retenção', icone: <ChartNoAxesCombined className="w-4 h-4" /> },
        { id: 'recepcao', rotulo: perfilAtual.role === 'professor' ? 'Meus repasses' : 'Recepção', subtitulo: 'Aulas e agenda financeira', icone: <ClipboardCheck size={16} strokeWidth={1.5} /> },
        { id: 'pix-fechamento', rotulo: 'Pix e Fechamento', subtitulo: 'Conferência Pix, pacotes e fechamento', icone: <Wallet size={16} strokeWidth={1.5} /> },
        { id: 'painel-reforco', rotulo: 'Painel do Reforço', subtitulo: 'Indicadores e série histórica', icone: <ChartNoAxesCombined size={16} /> },
        { id: 'fluxo-caixa', rotulo: 'Fluxo de Caixa', subtitulo: 'Entradas, saídas e faturas', icone: <ArrowDownUp size={16} strokeWidth={1.5} aria-hidden="true" /> },
        { id: 'metas', rotulo: 'Metas de feedback', subtitulo: 'Acompanhe registros e pendências', icone: <MessageSquareCheck className="w-4 h-4" /> },
        {
            id: 'mapa',
            rotulo: 'Mapa do Dia',
            subtitulo: 'Grade de horários',
            icone: <CalendarDays className="w-4 h-4" />,
        },
        {
            id: 'alunos',
            rotulo: 'Alunos',
            subtitulo: 'Responsáveis, WhatsApp e PIN',
            badge: totalAlunos,
            icone: <Users className="w-4 h-4" />,
        },
        {
            id: 'datas',
            rotulo: 'Bloquear / Liberar',
            subtitulo: 'Exceções de datas',
            badge: datasLiberadas.length,
            icone: <CalendarPlus className="w-4 h-4" />,
        },
        {
            id: 'professores',
            rotulo: 'Professores',
            subtitulo: 'Professores, matérias e unidades',
            badge: professoresUnicosCount,
            icone: <GraduationCap className="w-4 h-4" />,
        },
        {
            id: 'unidades',
            rotulo: 'Unidades',
            subtitulo: 'IDs e matriz de profs',
            icone: <Building2 className="w-4 h-4" />,
        },
        {
            id: 'whatsapp',
            rotulo: 'WhatsApp / Webhook',
            subtitulo: 'Avisos e integração CRM',
            icone: <MessageCircle className="w-4 h-4" />,
        },
    ];

    const itensVisiveis = itensMenuLateral.filter((item) => podeAcessarModulo(perfilAtual.role, item.id, perfilAtual.role !== 'admin' && operacao.permissoes[perfilAtual.role].fluxoCaixa));

    const itensPortal = itensVisiveis.filter((item) => MODULOS_PORTAL.includes(item.id));
    const ordemPrincipal = ['inicio', 'painel-reforco', 'mapa', 'recepcao', 'pix-fechamento', 'fluxo-caixa', 'alunos', 'professores', 'portal'];
    const itensPrincipais = ordemPrincipal.flatMap((id) => itensVisiveis.filter((item) => item.id === id));
    const itensGestao = itensVisiveis.filter((item) =>
        item.id !== 'unidades' && MODULOS_GESTAO.includes(item.id) && !ordemPrincipal.includes(item.id)
    );
    const noPortal = MODULOS_PORTAL.includes(aba);

    const metaAbaAtual: Record<AbaAdmin, { titulo: string }> = {
        portal: { titulo: 'Portal do Aluno' },
        'portal-textos': { titulo: 'Textos do Portal' },
        'portal-regras': { titulo: 'Regras e automação' },
        configuracoes: { titulo: 'Configurações' },
        'controle-alunos': { titulo: 'Controle dos Alunos' },
        'pix-fechamento': { titulo: 'Pix & Fechamento' },
        recepcao: { titulo: perfilAtual.role === 'professor' ? 'Meus repasses' : 'Recepção' },
        'painel-reforco': { titulo: 'Painel do Reforço' },
        'fluxo-caixa': { titulo: 'Fluxo de Caixa' },
        metas: { titulo: 'Metas de feedback' },
        inicio: { titulo: 'Visão geral' },
        agendamentos: { titulo: 'Agendamentos & Operação' },
        mapa: { titulo: 'Mapa do Dia' },
        alunos: { titulo: 'Alunos & Responsáveis' },
        textos: { titulo: 'Textos e cores do Admin' },
        datas: { titulo: 'Bloquear ou Liberar Datas' },
        professores: { titulo: 'Equipe de Professores' },
        unidades: { titulo: 'Unidades & Distribuição' },
        whatsapp: { titulo: 'WhatsApp & Webhook CRM' },
    };

    const colegiosUnicos = Array.from(
        new Set(
            agendamentos
                .map((a) => (a.colegio_aluno || '').trim())
                .filter(Boolean)
        )
    ).sort((a, b) => a.localeCompare(b));

    const agendamentosFiltrados = agendamentos.filter((a) => {
        if (filtroMes && !a.data.startsWith(filtroMes)) return false;
        if (filtroUnidade !== 'todas' && String(a.unidade_id) !== filtroUnidade)
            return false;
        if (
            filtroProfessor !== 'todos' &&
            String(a.professor_id) !== filtroProfessor
        )
            return false;
        if (
            filtroColegio !== 'todos' &&
            (a.colegio_aluno || '').trim() !== filtroColegio
        )
            return false;
        if (filtroStatus !== 'todos' && normalizarStatusAulaR4(a.status) !== filtroStatus) return false;
        return true;
    });

    const demandaPorMateria = Object.entries(
        agendamentosFiltrados.reduce<Record<string, number>>((acc, ag) => {
            const mat = materiaBase(ag.materia) || 'Outros';
            acc[mat] = (acc[mat] || 0) + 1;
            return acc;
        }, {})
    ).sort((a, b) => b[1] - a[1]);

    function exportarRelatorioCSV() {
        if (agendamentosFiltrados.length === 0) return;

        const cabecalho = [
            'Data',
            'Horário',
            'Unidade',
            'Professor(a)',
            'Matéria',
            'Aluno(a)',
            'Colégio',
            'Série',
            'Responsável',
            'WhatsApp',
            'Status',
            'Assunto / Observações',
        ];

        const linhas = agendamentosFiltrados.map((ag) => [
            formatarDataBR(ag.data),
            ag.horario || ag.hora_inicio,
            ag.unidade_nome,
            ag.professor_nome,
            materiaAgendamento(ag),
            ag.nome_aluno,
            ag.colegio_aluno,
            ag.serie_aluno,
            ag.nome_responsavel,
            ag.whatsapp_responsavel,
            ag.status.toUpperCase(),
            ag.observacoes || '',
        ]);

        const conteudoCsv =
            '\uFEFF' +
            [cabecalho, ...linhas]
                .map((linha) => linha.map((cel) => escaparCelulaCSV(cel)).join(';'))
                .join('\r\n');

        const blob = new Blob([conteudoCsv], {
            type: 'text/csv;charset=utf-8;',
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        const sufixoMes = filtroMes || 'completo';
        link.href = url;
        link.setAttribute('download', `relatorio-aulas-${sufixoMes}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    }

    function renderItemMenu(item: (typeof itensVisiveis)[number], recolhida: boolean) {
        return <Link key={item.id} href={enderecoAdmin(item.id)} aria-current={aba === item.id ? 'page' : undefined}
            {...dicaMenu(textoR4(item.rotulo) + (typeof item.badge === 'number' ? ' · ' + item.badge : ''), recolhida)} onClick={() => { setMenuMobileAberto(false); setDicaSidebar(undefined); }}
            aria-label={textoR4(item.rotulo)} className="relative isolate r4-sidebar-item transition-colors duration-200 aria-[current=page]:border-[#38BDF8]/40 aria-[current=page]:bg-[#38BDF8]/15" data-recolhido={recolhida}
            {...editorLayout.item("menu_" + item.id, "menu", item.rotulo)} >
            {aba === item.id && <motion.span layoutId={reduzirSidebar ? undefined : "activeSidebarPill"} transition={{ type: "spring", stiffness: 380, damping: 32 }} className="r4-sidebar-pill" />}
            <span className="r4-sidebar-icone">{item.icone}</span>
            {recolhida && !!item.badge && <span className="absolute right-1 top-1 size-1.5 rounded-full bg-sky-500" />}
            {!recolhida && <>
                <span className="r4-sidebar-rotulo"><strong>{textoR4(item.rotulo)}</strong></span>
                {typeof item.badge === 'number' && <span className="r4-sidebar-contagem">{item.badge}</span>}
            </>}
        </Link>;
    }

    function renderConteudoSidebar(recolhida = false) {
        const principais = itensPrincipais;
        const filtrar = (item: (typeof itensVisiveis)[number]) => (textoR4(item.rotulo) + ' ' + textoR4(item.subtitulo))
            .normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().includes(buscaSidebar.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase());
        const grupos = [
            ['Visão geral', principais.filter(item => item.id !== 'portal')],
            ['Operação', principais.filter(item => item.id === 'portal')],
        ] as const;
        return <div className="r4-sidebar-shell">
            <div className="r4-sidebar-scroll overflow-x-hidden! overflow-y-auto! [scrollbar-width:none]! [&::-webkit-scrollbar]:hidden!" onScroll={() => setDicaSidebar(undefined)}>
                    <div className="r4-sidebar-marca flex items-center justify-between w-full">
                        {recolhida ? (
                            <button
                                type="button"
                                onClick={() => {
                                    setDicaSidebar(undefined); setPreferenciaSidebar({ aba, recolhida: false });
                                }}
                                title={textoR4("Expandir menu lateral")}
                                className="w-10 h-10 mx-auto rounded-xl bg-transparent flex items-center justify-center cursor-pointer transition-transform duration-150 active:scale-[0.98]"
                            >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src="/logo-r4-natal.png" alt="R4 Ensina" className="h-full w-full rounded-xl object-contain" />
                            </button>
                        ) : (
                            <Link href="/admin" aria-label={textoR4("Voltar ao painel R4")}>
                                <LogoR4 temaEscuro={escuro} subtitulo={textoR4("Painel Administrativo")} />
                            </Link>
                        )}
                        <button
                            type="button"
                            onClick={() => setMenuMobileAberto(false)}
                            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    {recolhida ? <button type="button" className="r4-sidebar-search" aria-label="Busca rápida" onClick={() => {
                        setPreferenciaSidebar({ aba, recolhida: false });
                        requestAnimationFrame(() => buscaSidebarRef.current?.focus());
                    }}><Search size={17} /></button> : <label className="r4-sidebar-search">
                        <Search size={16} aria-hidden="true" /><input ref={buscaSidebarRef} value={buscaSidebar}
                            onChange={event => setBuscaSidebar(event.target.value)} placeholder="Busca rápida..." aria-label="Busca rápida" />
                    </label>}
                    <LayoutGroup id={recolhida ? 'rail-sidebar' : 'menu-sidebar'}>
                    <nav aria-label="Módulos" className="grid gap-3">
                        {grupos.map(([rotulo, itens]) => {
                            const visiveis = itens.filter(filtrar);
                            return visiveis.length > 0 && <div key={rotulo} className="grid gap-1">
                                {!recolhida && <p className="r4-sidebar-grupo">{rotulo}</p>}
                                {visiveis.map(item => renderItemMenu(item, recolhida))}
                            </div>;
                        })}
                        {itensGestao.some(filtrar) && (recolhida ? itensGestao.filter(filtrar).map(item => renderItemMenu(item, true)) :
                            <div><button type="button" className="r4-sidebar-grupo w-full text-left" aria-expanded={gestaoSidebar || !!buscaSidebar}
                                onClick={() => setGestaoSidebar(!gestaoSidebar)}>Gestão da agenda <span aria-hidden="true">{gestaoSidebar || buscaSidebar ? '−' : '+'}</span></button>
                                <AnimatePresence initial={false}>{(gestaoSidebar || !!buscaSidebar) && <motion.div initial={{ height: 0, opacity: 0 }}
                                    animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                                    transition={reduzirSidebar ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 32 }} className="overflow-hidden">
                                    {itensGestao.filter(filtrar).map(item => renderItemMenu(item, false))}
                                </motion.div>}</AnimatePresence>
                            </div>)}
                    </nav></LayoutGroup>
            </div>
            <div className="r4-sidebar-rodape">
                    <Link
                        href="/"
                        {...dicaMenu(textoR4("Link dos Pais"), recolhida)}
                        className={`w-full flex items-center ${
                            recolhida ? 'justify-center p-2' : 'gap-3 px-3 py-2'
                        } rounded-xl text-xs font-semibold transition ${
                            escuro
                                ? 'text-slate-300 hover:bg-[#1E293B]'
                                : 'text-slate-800 hover:bg-slate-200/80'
                        }`}
                    >
                        <span
                            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                                escuro
                                    ? 'bg-[#151E32] text-[#38BDF8] border border-[#334155]'
                                    : 'bg-slate-200 text-[#0369A1] border border-slate-300'
                            }`}
                        >
                            <ExternalLink className="w-3.5 h-3.5" />
                        </span>
                        {!recolhida && <span>{textoR4("Link dos Pais")}</span>}
                    </Link>

                <TopbarAdminR4 sidebar recolhida={recolhida} nome={perfilAtual.nome} email={perfilAtual.email} foto={perfilAtual.foto_url}
                    escuro={escuro} admin={admin} alternarTema={alternarTema} sair={handleLogout}
                    perfil={() => {
                        setFeedbackModalPerfil(null);
                        setAbaModalPerfil(perfilAtual.id === 0 ? 'equipe' : 'meu');
                        setModalPerfilAberto(true);
                        setMenuMobileAberto(false);
                    }} />
            </div>
        </div>;

    }

    if (professor) {
        const consulta = consultaProfessor?.mes === mesProfessor ? consultaProfessor : null;
        return <div className="r4-admin min-h-screen" data-tema={tema} style={variaveisCoresR4(paleta[tema])}>
            <input ref={inputFotoRapidaRef} type="file" accept="image/*" className="hidden"
                onChange={(e) => void handleTrocaFotoRapida(e)} />
            {perfilAtual.role === 'professor' && <ComunicadosProfessorR4 key={perfilAtual.id} />}
            <InstalacaoPwaR4 app="equipe" />
            <PainelProfessorR4
                notificacoes={<NotificacoesEquipeR4 key={perfilAtual.id} escuro={escuro} atualizarAtivo={setPushProfessorAtivo} refAtivar={ativarPushProfessor} refSino={sinoProfessor} />} perfil={perfilAtual} mes={mesProfessor} onMes={setMesProfessor}
                aulas={consulta && !consulta.erro ? agendamentos : []}
                bloqueios={consulta && !consulta.erro ? bloqueios : []} carregando={!consulta || carregandoDados}
                erro={consulta?.erro} atualizar={carregarDados} sair={handleLogout} alternarTema={alternarTema}
                escuro={escuro} trocarFoto={() => inputFotoRapidaRef.current?.click()}
                abrirPush={pushProfessorAtivo === false ? () => ativarPushProfessor.current?.() : undefined}
                onPerfilAtualizado={setPerfilAtual}
                unidades={unidades} professores={professores} alunos={alunos} operacao={operacao} />
            <ModalPerfilAdmin aberto={modalPerfilAberto} onFecharAction={() => setModalPerfilAberto(false)}
                abaInicial="meu" perfilAtual={perfilAtual} perfisAdmin={perfisAdmin} professores={professores}
                feedbackInicial={feedbackModalPerfil} onPerfilAtualizadoAction={setPerfilAtual}
                onRecarregarPerfisAction={carregarPerfis} classes={classesCompartilhadas} />
        </div>;
    }

    return (
        <div className="r4-admin min-h-screen flex data-[tema=claro]:[&_.r4-admin-sidebar]:!text-slate-800 data-[tema=claro]:[&_.r4-sidebar-item]:!text-slate-800 data-[tema=claro]:[&_.r4-sidebar-icone]:!text-slate-600 data-[tema=claro]:[&_.r4-sidebar-rotulo_small]:!text-slate-600 data-[tema=claro]:[&_.r4-sidebar-perfil]:!text-slate-800 data-[tema=claro]:[&_.r4-sidebar-perfil_small]:!text-slate-600 data-[tema=claro]:[&_.r4-admin-sidebar_a]:!text-slate-800 data-[tema=claro]:[&_.r4-admin-sidebar_button]:!text-slate-700" data-tema={escuro ? 'escuro' : 'claro'} data-visao-geral={inicio || undefined} style={variaveisCoresR4(paleta[tema])}>
            <AvisosEquipeR4 key={perfilAtual.id} escuro={escuro} />
            <input
                ref={inputFotoRapidaRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleTrocaFotoRapida(e)}
                className="hidden"
            />

            {!mapa && <motion.aside
                initial={false} animate={{ width: sidebarRecolhida ? 74 : 288 }}
                transition={reduzirSidebar ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 32 }}
                className="r4-admin-sidebar z-40 hidden h-dvh shrink-0 overflow-visible border-r lg:sticky lg:top-0 lg:block"
            >
                <motion.button
                    whileHover={reduzirSidebar ? undefined : { scale: 1.08 }}
                    whileTap={reduzirSidebar ? undefined : { scale: 0.92 }}
                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                    type="button"
                    onClick={() => {
                        setDicaSidebar(undefined); setPreferenciaSidebar({ aba, recolhida: !sidebarRecolhida });
                    }}
                    aria-label={sidebarRecolhida ? textoR4("Expandir barra lateral") : textoR4("Recolher barra lateral")}
                    aria-expanded={!sidebarRecolhida}
                    className={`hidden lg:flex items-center justify-center w-7 h-7 rounded-full border absolute -right-3.5 top-6 z-30 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${
                        escuro
                            ? 'bg-[#162033] border-white/[0.14] text-slate-200 shadow-md hover:border-sky-400/50'
                            : 'bg-white border-slate-900/[0.12] text-slate-700 shadow-[0_2px_8px_rgba(15,23,42,0.08)] hover:border-sky-500/50'
                    }`}
                >
                    <motion.span className="flex" aria-hidden="true" initial={false}
                        animate={{ rotate: sidebarRecolhida ? 180 : 0 }}
                        transition={reduzirSidebar ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 32 }}>
                        <ChevronLeft className="h-4 w-4" />
                    </motion.span>
                </motion.button>

                {renderConteudoSidebar(sidebarRecolhida)}
                {sidebarRecolhida && dicaSidebar && <span role="tooltip"
                    className="pointer-events-none fixed z-50 -translate-y-1/2 whitespace-nowrap rounded-md border border-slate-500/40 bg-[#151E32] px-2.5 py-1.5 text-xs font-medium text-white shadow-md"
                    style={{ left: dicaSidebar.x, top: dicaSidebar.y }}>{dicaSidebar.texto}</span>}
            </motion.aside>}

            {!mapa && menuMobileAberto && (
                <div className="fixed inset-0 z-50 lg:hidden flex">
                    <div
                        onClick={() => setMenuMobileAberto(false)}
                        className="fixed inset-0 bg-black/60 backdrop-blur-xs"
                    />
                    <aside
                        className={`relative w-72 max-w-[85vw] h-full border-r r4-admin-sidebar`}
                    >
                        {renderConteudoSidebar(false)}
                    </aside>
                </div>
            )}

            <div className={`flex-1 min-w-0 flex flex-col ${aba === 'recepcao' ? 'min-[1101px]:h-dvh' : ''}`}>
                {!mapa && <header
                    className="r4-admin-topo sticky top-0 z-30 shrink-0 border-b px-4 sm:px-6 py-2.5"
                >
                    <div className="flex w-full flex-wrap items-center gap-2.5">
                        <button type="button"
                            aria-label={textoR4("Abrir menu")} aria-expanded={menuMobileAberto}
                            onClick={() => setMenuMobileAberto(true)}
                            className="shrink-0 rounded-md border border-[var(--r4-borda)] bg-[var(--r4-painel)] p-2 transition-colors hover:bg-sky-500/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 motion-safe:active:scale-95 lg:hidden">
                            <PanelLeft size={16} aria-hidden="true" />
                        </button>
                        {admin && <span
                            className={`hidden md:inline-flex items-center gap-2 text-xs font-bold px-3 py-2 rounded-full border ${
                                sistemaAbertoAgora
                                    ? escuro
                                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                                        : 'bg-emerald-100 border-emerald-300 text-emerald-800'
                                    : escuro
                                        ? 'bg-[#BE1E23]/15 border-[#BE1E23]/40 text-rose-300'
                                        : 'bg-rose-100 border-rose-300 text-rose-800'
                            }`}
                        >
                            <span
                                className={`${sistemaAbertoAgora ? 'motion-safe:animate-pulse' : ''} w-2 h-2 rounded-full ${
                                    sistemaAbertoAgora
                                        ? 'bg-emerald-500'
                                        : 'bg-[#BE1E23]'
                                }`}
                            />
                            {sistemaAbertoAgora ? textoR4("Link Aberto") : textoR4("Link Fechado")}
                        </span>}

                        {admin && <motion.button type="button" whileTap={reduzirSidebar ? undefined : { scale: 0.97 }}
                            className={`inline-flex items-center gap-2 rounded-full border px-3 py-2 text-xs font-semibold ${clsCard}`}
                            onClick={() => { setFeedbackModalPerfil(null); setAbaModalPerfil('equipe'); setModalPerfilAberto(true); }}>
                            <UserCog size={16} /> Gerenciar Perfis
                        </motion.button>}
                        <div className="ml-auto flex items-center gap-2.5">
                            <button
                                type="button"
                                onClick={() => void carregarDados()}
                                title={textoR4("Atualizar dados")}
                                className={`p-2.5 rounded-xl border transition-[color,background-color,transform] duration-150 motion-safe:active:scale-[0.97] motion-reduce:transition-none cursor-pointer ${
                                    escuro
                                        ? 'bg-[#151E32] border-[#334155] text-slate-300 hover:text-white hover:border-slate-600'
                                        : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-200'
                                }`}
                            >
                                <RefreshCw
                                    className={`w-4 h-4 ${
                                        carregandoDados ? 'motion-safe:animate-spin' : ''
                                    }`}
                                />
                            </button>

                            <TopbarAdminR4 contaId={perfilAtual.id} nome={perfilAtual.nome} email={perfilAtual.email}
                                foto={perfilAtual.foto_url} escuro={escuro} admin={admin}
                                perfil={() => { setFeedbackModalPerfil(null); setAbaModalPerfil("meu"); setModalPerfilAberto(true); }} alternarTema={alternarTema} sair={handleLogout} />
                        </div>
                    </div>
                </header>}
                <LayoutR4Context.Provider value={editorLayout}>
                <div ref={setPainelLayout} data-r4-posicionando-texto={!inicio && Boolean(editorLayout.posicionarTexto) || undefined}
                    onClickCapture={!inicio ? editorLayout.colocarTexto : undefined}
                     className={`${
                         mapa
                             ? 'max-w-full px-1 py-1'
                             : aba === 'recepcao'
                                 ? 'max-w-none min-h-0 flex-1'
                                 : inicio
                                 ? 'max-w-none px-4 md:px-6 py-6'
                                 : 'max-w-full px-4 sm:px-8 py-6'
                     } w-full mx-auto transition-all motion-reduce:transition-none`}
                >
                    {aba === 'inicio' && (
                            <InicioAdminR4 perfil={perfilAtual} unidades={unidades} resumo={resumoSemana}
                                carregandoResumo={painelInicial || (carregandoDados && !resumoSemana)}
                                erroResumo={erroPainel}
                                modulos={itensVisiveis.filter((item) => item.id !== 'inicio' && (item.id === 'portal' || !MODULOS_PORTAL.includes(item.id)))} escuro={escuro}>
                                {admin && <section className="space-y-2" {...editorLayout.item('bloco_feedback', 'secoes', 'Metas de feedback')}>
                                    <RelatorioOperacaoR4 painel="metas" perfil={perfilAtual.role} compacto />
                                </section>}
                            </InicioAdminR4>
                    )}
                    {noPortal && admin && <nav aria-label="Portal do Aluno" className="flex flex-wrap gap-1 border-b border-[var(--r4-borda)] pb-2 mb-5">
                        {itensPortal.map((item) => <Link key={item.id} href={enderecoAdmin(item.id)}
                            {...editorLayout.item("portal_aba_" + item.id, "portal_abas", item.rotulo)}
                            aria-current={aba === item.id ? 'page' : undefined}
                            className={`inline-flex items-center gap-2 rounded-md px-3 py-2 text-xs font-semibold ${aba === item.id ? 'r4-acao' : 'hover:underline'}`}>
                            {item.icone}<TextoLayoutR4 id={"portal_aba_" + item.id} campo="titulo" texto={item.rotulo} />
                        </Link>)}
                    </nav>}
                    {aba === 'portal' && admin && <section className="space-y-4" {...editorLayout.item('portal_chave', 'portal_conteudo', 'Acesso das famílias')}>
                        {admin && <div className={`border rounded-2xl p-5 space-y-4 ${clsCard}`}>
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="flex items-center gap-2.5">
                                            <div className="w-9 h-9 rounded-xl r4-acao flex items-center justify-center shadow-xs">
                                                <Power className="w-4 h-4" />
                                            </div>
                                            <div>
                                                <h2 className={`text-sm font-bold ${clsTitulo}`}>{textoR4("Chave Mestra")}</h2>
                                                <p className={`text-[11px] ${clsSubtexto}`}>{textoR4("Controle do Link dos Pais")}</p>
                                            </div>
                                        </div>

                                        <span
                                            className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${
                                                sistemaAbertoAgora
                                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-600/40'
                                                    : 'bg-[#BE1E23]/20 text-rose-700 dark:text-rose-400 border border-[#BE1E23]/40'
                                            }`}
                                        >
                                            {sistemaAbertoAgora ? textoR4("ABERTO") : textoR4("FECHADO")}
                                        </span>
                                    </div>

                                    <p className={`text-xs leading-relaxed ${clsSubtexto}`}>{textoR4("No modo") + ' '}<strong>{textoR4("Automático")}</strong>{textoR4(", abre de segunda a sexta, das 18:00 às 22:00.")}</p>

                                    <div className="grid grid-cols-3 gap-2">
                                        <button
                                            type="button"
                                            disabled={salvandoChaveMestra}
                                            onClick={() => void alterarChaveMestra('auto')}
                                            className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                                                modoChaveMestra === 'auto'
                                                    ? 'bg-[#0369A1] border-[#38BDF8] text-white'
                                                    : `${clsSubCard} ${clsSubtexto}`
                                            }`}
                                        >{textoR4("Automático")}</button>

                                        <button
                                            type="button"
                                            disabled={salvandoChaveMestra}
                                            onClick={() => void alterarChaveMestra('ativo')}
                                            className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                                                modoChaveMestra === 'ativo'
                                                    ? 'bg-emerald-700 border-emerald-500 text-white'
                                                    : `${clsSubCard} ${clsSubtexto}`
                                            }`}
                                        >{textoR4("Sempre Ativo")}</button>

                                        <button
                                            type="button"
                                            disabled={salvandoChaveMestra}
                                            onClick={() => void alterarChaveMestra('inativo')}
                                            className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                                                modoChaveMestra === 'inativo'
                                                    ? 'bg-[#BE1E23] border-rose-500 text-white'
                                                    : `${clsSubCard} ${clsSubtexto}`
                                            }`}
                                        >{textoR4("Desativado")}</button>
                                    </div>
                                </div>}
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {itensPortal.filter((item) => item.id !== 'portal').map((item) => <Link key={item.id} href={enderecoAdmin(item.id)}
                                className={`border rounded-xl p-4 grid gap-2 motion-safe:transition-shadow hover:shadow-md ${clsCard}`}>
                                <span className="text-sm font-bold inline-flex gap-2 items-center">{item.icone}{item.rotulo}</span>
                                <small>{item.subtitulo}</small>
                            </Link>)}
                            <Link href="/" target="_blank" rel="noopener" className={`border rounded-xl p-4 font-semibold ${clsCard}`}>Abrir portal como aluno ↗</Link>
                        </div>
                    </section>}
                    {aba === 'portal-regras' && admin && <ConfiguracoesOperacaoR4 somentePortal />}
                    {aba === 'configuracoes' && admin && <div className="grid gap-4">
                        <div role="group" aria-label="Seções de configurações" className="flex flex-wrap gap-2">
                            {(['operacao', 'colegios'] as const).map(secao => <motion.button
                                key={secao} type="button" aria-pressed={abaConfiguracoes === secao}
                                whileTap={reduzirSidebar ? undefined : { scale: 0.97 }}
                                className="rounded-full border border-sky-500/25 px-4 py-2 text-sm font-semibold motion-safe:transition-colors hover:bg-sky-500/10 aria-pressed:bg-sky-500/15"
                                onClick={() => setAbaConfiguracoes(secao)}>
                                {secao === 'operacao' ? 'Operação' : 'Colégios'}
                            </motion.button>)}
                        </div>
                        <div hidden={abaConfiguracoes !== 'operacao'}><ConfiguracoesOperacaoR4 /></div>
                        {abaConfiguracoes === 'colegios' && <AdminColegios escuro={escuro} />}
                    </div>}
                    {aba === 'controle-alunos' && <RetencaoAlunosR4 />}
                    {aba === 'painel-reforco' && <PainelReforco operacao={operacao} escuro={escuro} nome={perfilAtual.nome} />}
                    {aba === 'fluxo-caixa' && <FluxoCaixaR4 escuro={escuro} />}
                    {aba === 'pix-fechamento' && <PixFechamentoAdminR4 escuro={escuro} />}
                    {aba === 'recepcao' && <RecepcaoR4 perfil={perfilAtual.role} unidades={unidades} professores={professores} alunos={alunos}
                            escuro={escuro} classes={classesCompartilhadas} atualizarAgenda={carregarDados} />}
                    {aba === 'metas' && <RelatorioOperacaoR4 painel="metas" perfil={perfilAtual.role}
                        unidades={unidades} professores={professores} />}
                    {aba === 'agendamentos' && retornoStatus && (
                        <p className={`mb-3 rounded-lg border p-3 text-sm ${clsCard}`} role={retornoStatus.erro ? 'alert' : 'status'}>
                            {retornoStatus.texto}
                        </p>
                    )}
                    {aba === 'agendamentos' && (painelInicial ? <ModuleLoadingState title="Carregando agendamentos..." dark={escuro} /> : erroPainel ? <p role="alert">{erroPainel}</p> :
                        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start" data-r4-layout-grid="colunas-12">
                            <section className="xl:col-span-8 space-y-4" {...editorLayout.item("agendamentos_lista", "colunas", "Agenda e filtros")}>
                                <div className={`border rounded-2xl p-5 space-y-4 ${clsCard}`}>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                        <div>
                                            <label
                                                className={`block text-[11px] font-semibold mb-1 ${clsSubtexto}`}
                                            >{textoR4("Período (Mês)")}</label>
                                            <input
                                                type="month"
                                                value={filtroMes}
                                                onChange={(e) => setFiltroMes(e.target.value)}
                                                className={`w-full border rounded-xl px-3 py-2 text-xs focus:outline-none ${clsInput}`}
                                            />
                                        </div>

                                        <div>
                                            <label
                                                className={`block text-[11px] font-semibold mb-1 ${clsSubtexto}`}
                                            >{textoR4("Unidade")}</label>
                                            <select
                                                value={filtroUnidade}
                                                onChange={(e) =>
                                                    setFiltroUnidade(e.target.value)
                                                }
                                                className={`w-full border rounded-xl px-3 py-2 text-xs focus:outline-none ${clsInput}`}
                                            >
                                                <option value="todas">{textoR4("Todas as Unidades")}</option>
                                                {unidades.map((u) => (
                                                    <option key={u.id} value={String(u.id)}>
                                                        {u.nome}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>

                                        <div>
                                            <label
                                                className={`block text-[11px] font-semibold mb-1 ${clsSubtexto}`}
                                            >{textoR4("Professor(a)")}</label>
                                            <select
                                                value={filtroProfessor}
                                                onChange={(e) =>
                                                    setFiltroProfessor(e.target.value)
                                                }
                                                className={`w-full border rounded-xl px-3 py-2 text-xs focus:outline-none ${clsInput}`}
                                            >
                                                <option value="todos">{textoR4("Todos os Professores")}</option>
                                                {professores.map((p) => (
                                                    <option key={p.id} value={String(p.id)}>
                                                        {p.nome} ({p.unidade_nome})
                                                    </option>
                                                ))}
                                            </select>
                                        </div>

                                        <div>
                                            <label
                                                className={`block text-[11px] font-semibold mb-1 ${clsSubtexto}`}
                                            >{textoR4("Colégio")}</label>
                                            <select
                                                value={filtroColegio}
                                                onChange={(e) =>
                                                    setFiltroColegio(e.target.value)
                                                }
                                                className={`w-full border rounded-xl px-3 py-2 text-xs focus:outline-none ${clsInput}`}
                                            >
                                                <option value="todos">{textoR4("Todos os Colégios")}</option>
                                                {colegiosUnicos.map((col) => (
                                                    <option key={col} value={col}>
                                                        {col}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>

                                        <div>
                                            <label
                                                className={`block text-[11px] font-semibold mb-1 ${clsSubtexto}`}
                                            >{textoR4("Status")}</label>
                                            <select
                                                value={filtroStatus}
                                                onChange={(e) =>
                                                    setFiltroStatus(e.target.value)
                                                }
                                                className={`w-full border rounded-xl px-3 py-2 text-xs focus:outline-none ${clsInput}`}
                                            >
                                                <option value="todos">{textoR4("Todos os Status")}</option>
                                                {LISTA_STATUS_AULA_R4.map((item) => <option key={item.valor} value={item.valor}>
                                                    {textoR4(item.rotulo)}
                                                </option>)}
                                            </select>
                                        </div>

                                    </div>

                                    <div
                                        className={`flex flex-wrap items-center justify-between gap-3 pt-3 border-t ${
                                            escuro ? 'border-[#334155]' : 'border-slate-300'
                                        }`}
                                    >
                                        <div className="flex flex-wrap items-center gap-2 text-xs">
                                            <span className={`font-bold ${clsTitulo}`}>
                                                {agendamentosFiltrados.length}{' ' + textoR4("aula(s)")}</span>
                                            {demandaPorMateria.slice(0, 4).map(([mat, qtd]) => (
                                                <span
                                                    key={mat}
                                                    className={`px-2.5 py-0.5 rounded-full border text-[11px] font-medium ${clsSubCard}`}
                                                >
                                                    {mat}:{' '}
                                                    <strong className="text-[#0369A1] dark:text-[#38BDF8]">
                                                        {qtd}
                                                    </strong>
                                                </span>
                                            ))}
                                            {(filtroMes ||
                                                filtroUnidade !== 'todas' ||
                                                filtroProfessor !== 'todos' ||
                                                filtroColegio !== 'todos') && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setFiltroMes('');
                                                        setFiltroUnidade('todas');
                                                        setFiltroProfessor('todos');
                                                        setFiltroColegio('todos');
                                                    }}
                                                    className="text-xs font-bold text-[#0369A1] dark:text-[#38BDF8] hover:underline cursor-pointer"
                                                >{textoR4("Limpar filtros")}</button>
                                            )}
                                        </div>

                                        <button
                                            type="button"
                                            disabled={agendamentosFiltrados.length === 0}
                                            onClick={exportarRelatorioCSV}
                                            className="px-4 py-2 rounded-xl r4-acao disabled:opacity-40 text-xs font-semibold  inline-flex items-center gap-1.5 shadow-sm cursor-pointer transition"
                                        >
                                            <Download className="w-3.5 h-3.5" />{textoR4("Exportar CSV")}</button>
                                    </div>
                                </div>

                                {agendamentosFiltrados.length === 0 ? (
                                    <div
                                        className={`border rounded-2xl p-10 text-center text-sm font-medium ${clsCard} ${clsSubtexto}`}
                                    >{textoR4("Nenhum agendamento encontrado para este filtro.")}</div>
                                ) : (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        {agendamentosFiltrados.map((ag) => {
                                            const whatsappNumeros = (
                                                ag.whatsapp_responsavel || ''
                                            ).replace(/\D/g, '');
                                            const linkWhatsapp = `https://wa.me/55${whatsappNumeros}`;

                                            return (
                                                <div
                                                    key={ag.id}
                                                    className={`border rounded-2xl p-5 space-y-3 transition ${clsCard}`}
                                                >
                                                    <div className="flex items-start justify-between gap-2">
                                                        <div>
                                                            <h3
                                                                className={`text-base font-bold ${clsTitulo}`}
                                                            >
                                                                {ag.nome_aluno}
                                                            </h3>
                                                            <p className={`text-xs font-medium ${clsSubtexto}`}>
                                                                {[ag.colegio_aluno, ag.serie_aluno]
                                                                    .filter(Boolean)
                                                                    .join(' • ')}
                                                            </p>
                                                        </div>

                                                        <div className="flex flex-col items-end gap-1.5">
                                                            <select aria-label={`Status de ${ag.nome_aluno}`}
                                                                className={`r4-status rounded-lg border px-2 py-1 text-xs font-bold ${clsInput}`}
                                                                data-status={normalizarStatusAulaR4(ag.status)}
                                                                disabled={salvandoStatusId !== null}
                                                                value={normalizarStatusAulaR4(ag.status)}
                                                                onChange={(e) => void alterarStatusAgendamento(ag.id, e.target.value as StatusAulaR4)}>
                                                                {LISTA_STATUS_AULA_R4.filter((item) => operacao.status[item.valor]?.ativo || item.valor === normalizarStatusAulaR4(ag.status)).map((item) => <option key={item.valor} value={item.valor}>
                                                                    {textoR4(item.rotulo)}
                                                                </option>)}
                                                            </select>

                                                        </div>
                                                    </div>

                                                    <div
                                                        className={`border rounded-xl p-3.5 text-xs space-y-1.5 ${clsSubCard}`}
                                                    >
                                                        <p>
                                                            <strong>{textoR4("Unidade:")}</strong>{' '}
                                                            {ag.unidade_nome} •{' '}
                                                            <strong>{textoR4("Matéria:")}</strong> {materiaAgendamento(ag)}
                                                        </p>
                                                        <p>
                                                            <strong>{textoR4("Professor(a):")}</strong>{' '}
                                                            {ag.professor_nome}
                                                        </p>
                                                        <p className="text-[#0369A1] dark:text-[#38BDF8] font-bold">{textoR4("Data:") + ' '}{formatarDataBR(ag.data)}
                                                            {ag.horario
                                                                ? ` às ${ag.horario}`
                                                                : ''}
                                                        </p>
                                                        <p>
                                                            <strong>{textoR4("Responsável:")}</strong>{' '}
                                                            {ag.nome_responsavel || 'Não informado'}
                                                            {ag.whatsapp_responsavel
                                                                ? ` (${ag.whatsapp_responsavel})`
                                                                : ''}
                                                        </p>
                                                        {ag.observacoes && (
                                                            <p className={clsSubtexto}>
                                                                <strong>{textoR4("Assunto:")}</strong>{' '}
                                                                {ag.observacoes}
                                                            </p>
                                                        )}

                                                    </div>

                                                    <div className="flex flex-wrap items-center gap-2 pt-1">
                                                        {whatsappNumeros && (
                                                            <a
                                                                href={linkWhatsapp}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-600/40 text-emerald-700 dark:text-emerald-400 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-emerald-500/25"
                                                            >
                                                                <MessageCircle className="w-3.5 h-3.5" />{' '}{textoR4("WhatsApp")}</a>
                                                        )}


                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </section>

                            <aside className="xl:col-span-4 space-y-5" {...editorLayout.item("agendamentos_resumo", "colunas", "Resumo")}>

                                <div className={`border rounded-2xl p-5 space-y-3 ${clsCard}`}>
                                    <h2 className={`text-sm font-bold ${clsTitulo}`}>{textoR4("Resumo Operacional")}</h2>

                                    <div className="grid grid-cols-2 gap-3">
                                        <div className={`border rounded-xl p-3.5 ${clsSubCard}`}>
                                            <p className={`text-[11px] font-semibold ${clsSubtexto}`}>{textoR4("Confirmadas")}</p>
                                            <p className="text-2xl font-extrabold text-[#0369A1] dark:text-[#38BDF8] mt-0.5">
                                                {confirmadosCount}
                                            </p>
                                        </div>

                                    </div>
                                </div>
                            </aside>
                        </div>
                    )}

                    {aba === 'mapa' && (
                        <AbaMapaDia
                            carregandoPainel={painelInicial}
                            datasCarregadas={estadoPainel?.mapa}
                            erroPainel={erroPainel}
                            roleUsuario={perfilAtual.role}
                            professorTravadoId={perfilAtual.professor_id ?? null}
                            unidades={unidades}
                            professores={professores}
                            alunos={alunos}
                            agendamentos={agendamentos}
                            bloqueios={bloqueios}
                            distribuicoesMapa={distribuicoesMapa}
                            operacao={operacao}
                            onDatasMapaChange={setDatasMapa}
                            escuro={escuro}
                            classes={classesCompartilhadas}
                            modoTelaCheia
                            onRecarregarDadosAction={carregarDados}
                        />
                    )}

                    {aba === 'alunos' && (
                        <div className="space-y-4">
                            <FichaAlunosR4 atualizarPainel={carregarDados}
                                contextoAgenda={{ roleUsuario: perfilAtual.role, unidades, professores, alunos, escuro }} contas={(contaId, atualizarFicha) => painelInicial ? <InlineLoadingState title="Carregando contas do portal…" /> : erroPainel ? <p role="alert">{erroPainel}</p> :
                                <AbaAlunos contaId={contaId} responsaveis={responsaveis} classes={classesCompartilhadas}
                                    onRecarregarDadosAction={async () => { await carregarDados(); atualizarFicha?.(); }} />
                            } />
                        </div>
                    )}

                    {aba === 'textos' && admin && (
                        <div className="flex flex-col gap-5">
                        <div {...editorLayout.item("cores", "configuracao", "Cores da interface")}><EditorCoresInterface classes={classesCompartilhadas} /></div>
                        <div {...editorLayout.item("textos", "configuracao", "Textos da interface")}><EditorTextosInterface classes={classesCompartilhadas} /></div>
                        </div>
                    )}

                    {aba === 'portal-textos' && admin && (
                        <div className="flex flex-col gap-5">
                        <div {...editorLayout.item("portal_interface", "configuracao", "Interface do portal")}><EditorTextosInterface classes={classesCompartilhadas} portal /></div>
                        <div {...editorLayout.item("portal_mensagens", "configuracao", "Mensagens do portal")}><AbaTextosPortal
                            textosIniciais={textosPortal}
                            onTextosAtualizadosAction={setTextosPortal}
                            classes={classesCompartilhadas}
                        /></div>
                        </div>
                    )}

                    {aba === 'datas' && (painelInicial ? <ModuleLoadingState title="Carregando datas liberadas..." dark={escuro} /> : erroPainel ? <p role="alert">{erroPainel}</p> :
                        <AbaDatas
                            datasLiberadas={datasLiberadas}
                            classes={classesCompartilhadas}
                            onRecarregarDadosAction={carregarDados}
                        />
                    )}

                    {aba === 'professores' && (admin || (perfilAtual.role === 'atendimento' && operacao.permissoes.atendimento.agenda) ? (
                        <AbaProfessores
                            carregando={painelInicial}
                            erroCarregamento={erroPainel}
                            professorId={professorId}
                            somenteUnidades={!admin}
                            agendamentos={agendamentos}
                            unidades={unidades}
                            professores={professores}
                            escuro={escuro}
                            classes={classesCompartilhadas}
                            onRecarregarDadosAction={carregarDados}
                        />
                    ) : painelInicial ? <ModuleLoadingState title="Carregando professores..." dark={escuro} /> : erroPainel ? <p role="alert">{erroPainel}</p> : <DiretorioProfessoresR4 professores={professores} classes={classesCompartilhadas} />)}

                    {aba === 'unidades' && (
                        <AbaUnidades
                            classes={classesCompartilhadas}
                            onRecarregarDadosAction={carregarDados}
                        />
                    )}

                    {aba === 'whatsapp' && <section {...editorLayout.item('whatsapp', 'modulos', 'WhatsApp e automação')}><AdminWhatsApp /></section>}
                    {!inicio && <>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 empty:hidden mt-4" data-r4-layout-grid="atalhos">
                            <CardsLayoutR4 grupo="secoes" perfil={perfilAtual.role} />
                        </div>
                        <TextosLivresR4 painel={painelLayout} />
                    </>}
                </div>
                {admin && <BarraLayoutR4 editor={editorLayout} />}
                </LayoutR4Context.Provider>
            </div>

            <ModalPerfilAdmin
                aberto={modalPerfilAberto}
                onFecharAction={() => setModalPerfilAberto(false)}
                abaInicial={abaModalPerfil}
                perfilAtual={perfilAtual}
                perfisAdmin={perfisAdmin}
                professores={professores}
                feedbackInicial={feedbackModalPerfil}
                onPerfilAtualizadoAction={setPerfilAtual}
                onRecarregarPerfisAction={carregarPerfis}
                classes={classesCompartilhadas}
            />
        </div>
    );
}


