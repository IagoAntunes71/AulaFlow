'use client';
import { motion, useReducedMotion } from 'motion/react';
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
import { BarraLayoutR4, BotoesLayoutR4, LayoutR4Context, useEditorLayoutR4 } from './EditorLayoutR4';
import { CardsLayoutR4, TextosLivresR4, TextoLayoutR4 } from './ConteudoLayoutR4';
import InicioAdminR4, { type ResumoSemana } from './InicioAdminR4';
import {
    Building2,
    CalendarCheck2,
    CalendarDays,
    CalendarPlus,
    Camera,
    ChevronLeft,
    ChevronRight,
    ClipboardCheck,
    Download,
    ExternalLink,
    Eye,
    EyeOff,
    FileText,
    GraduationCap,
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
import ComunicadosProfessorR4 from './ComunicadosProfessorR4';
import PainelProfessorR4 from './PainelProfessorR4';
import { obterAgoraBahia } from '@/lib/horarios-reforco';
import DiretorioProfessoresR4 from './DiretorioProfessoresR4';
import AbaProfessores from './AbaProfessores';
import { ConfiguracoesOperacaoR4, RelatorioOperacaoR4, useOperacaoR4 } from './OperacaoPainelR4';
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
                                    }: {
    sessaoInicial: SessaoAdmin | null;
    pagina: AbaAdmin;
}) {
    const textoR4 = useTextoR4();
    const { paleta } = useCoresR4();
    const { cfg: operacao } = useOperacaoR4();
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
    const [preferenciaSidebar, setPreferenciaSidebar] = useState<{ aba: typeof pagina; recolhida: boolean }>();

    const [resumoSemana, setResumoSemana] = useState<ResumoSemana | null>(null);
    const [carregandoDados, setCarregandoDados] = useState(false);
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
    const aba = podeAcessarModulo(perfilAtual.role, pagina) ? pagina : 'inicio';
    const inicio = aba === 'inicio';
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


    const carregarPerfisETextos = useCallback(async () => {
        try {
            const [resPerfis, resTextos] = await Promise.all([
                fetch('/api/admin/perfis', { cache: 'no-store' }),
                fetch('/api/admin/textos-portal', { cache: 'no-store' }),
            ]);

            if (resPerfis.ok) {
                const jsonP = await resPerfis.json();
                if (jsonP.perfilAtual) {
                    setPerfilAtual(jsonP.perfilAtual);
                }
                setPerfisAdmin(jsonP.perfis || []);
            }

            if (resTextos.ok) {
                const jsonT = await resTextos.json();
                if (jsonT.textos) {
                    setTextosPortal(jsonT.textos);
                }
            }
        } catch {
            // Ignora falha silenciosa
        }
    }, []);

    const [datasMapa, setDatasMapa] = useState('');
    const consultaMapa = aba === 'mapa' ? datasMapa : '';
    const carregarDados = useCallback(async (signal?: AbortSignal, silencioso = false) => {
        if (!silencioso) setCarregandoDados(true);
        try {
            const params = new URLSearchParams();
            if (consultaMapa) params.set('datasMapa', consultaMapa);
            else if (mesConsulta) params.set('mesProfessor', mesConsulta);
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
            setResponsaveis(json.responsaveis || []);
            setDatasLiberadas(json.datasLiberadas || []);
            setAgendamentos(json.agendamentos || []);
            setResumoSemana(json.resumoSemana || null);
            setBloqueios(json.bloqueios || []);

            if (!silencioso) await carregarPerfisETextos();
        } catch (erro) {
            if (mesConsulta && !signal?.aborted) setConsultaProfessor({
                mes: mesConsulta, erro: erro instanceof Error ? erro.message : 'Falha ao carregar a agenda.',
            });
        } finally {
            if (!silencioso && !signal?.aborted) setCarregandoDados(false);
        }
    }, [carregarPerfisETextos, mesConsulta, consultaMapa]);

    useEffect(() => {
        if (!autenticado) return;
        const pedido = new AbortController();
        const timer = window.setTimeout(() => void carregarDados(pedido.signal), 0);
        return () => { window.clearTimeout(timer); pedido.abort(); };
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
        const timer = window.setInterval(() => void atualizarAgenda(), 5000);
        window.addEventListener('focus', atualizarAgenda);
        return () => {
            pedido.abort();
            clearInterval(timer);
            window.removeEventListener('focus', atualizarAgenda);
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
                await carregarPerfisETextos();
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
        if (perfilAtual.role === 'professor') await desativarPushEquipe().catch(() => {});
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
        { id: 'portal', rotulo: 'Portal do Aluno', subtitulo: 'Acesso, textos e automação', icone: <GraduationCap className="w-4 h-4" /> },
        { id: 'portal-textos', rotulo: 'Textos do Portal', subtitulo: 'Conteúdo exibido às famílias', icone: <FileText className="w-4 h-4" /> },
        { id: 'portal-regras', rotulo: 'Regras e automação', subtitulo: 'Antecedência e confirmação', icone: <ClipboardCheck className="w-4 h-4" /> },
        { id: 'configuracoes', rotulo: 'Configurações', subtitulo: 'Agenda e permissões', icone: <LayoutGrid className="w-4 h-4" /> },
        { id: 'controle-alunos', rotulo: 'Controle dos Alunos', subtitulo: 'Acompanhe frequência e retenção', icone: <Users className="w-4 h-4" /> },
        { id: 'recepcao', rotulo: perfilAtual.role === 'professor' ? 'Meus repasses' : 'Recepção', subtitulo: 'Aulas e agenda financeira', icone: <CalendarDays className="w-4 h-4" /> },
        { id: 'metas', rotulo: 'Metas de feedback', subtitulo: 'Acompanhe registros e pendências', icone: <ClipboardCheck className="w-4 h-4" /> },
        {
            id: 'agendamentos',
            rotulo: 'Agendamentos',
            subtitulo: 'Aulas e relatórios',
            badge: confirmadosCount,
            icone: <CalendarCheck2 className="w-4 h-4" />,
        },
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
            badge: alunos.length,
            icone: <Users className="w-4 h-4" />,
        },
        {
            id: 'textos',
            rotulo: 'Textos e cores do Admin',
            subtitulo: 'Cabeçalhos, rótulos e identidade do R4',
            icone: <FileText className="w-4 h-4" />,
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

    const itensVisiveis = itensMenuLateral.filter((item) => podeAcessarModulo(perfilAtual.role, item.id));

    const itensPortal = itensVisiveis.filter((item) => MODULOS_PORTAL.includes(item.id));
    const ordemPrincipal = ['inicio', 'mapa', 'recepcao', 'portal'];
    const itensPrincipais = ordemPrincipal.flatMap((id) => itensVisiveis.filter((item) => item.id === id));
    const itensGestao = itensVisiveis.filter((item) => MODULOS_GESTAO.includes(item.id));
    const noPortal = MODULOS_PORTAL.includes(aba);

    const metaAbaAtual: Record<AbaAdmin, { titulo: string }> = {
        portal: { titulo: 'Portal do Aluno' },
        'portal-textos': { titulo: 'Textos do Portal' },
        'portal-regras': { titulo: 'Regras e automação' },
        configuracoes: { titulo: 'Configurações' },
        'controle-alunos': { titulo: 'Controle dos Alunos' },
        recepcao: { titulo: perfilAtual.role === 'professor' ? 'Meus repasses' : 'Recepção' },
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
            className="r4-sidebar-item transition-colors duration-200 aria-[current=page]:border-[#38BDF8]/40 aria-[current=page]:bg-[#38BDF8]/15" data-recolhido={recolhida}
            {...editorLayout.item("menu_" + item.id, "menu", item.rotulo)} >
            <span className="r4-sidebar-icone">{item.icone}</span>
            {!recolhida && <>
                <span className="r4-sidebar-rotulo"><strong>{textoR4(item.rotulo)}</strong><small>{textoR4(item.subtitulo)}</small></span>
                {typeof item.badge === 'number' && <span className="r4-sidebar-contagem">{item.badge}</span>}
            </>}
        </Link>;
    }

    function renderConteudoSidebar(recolhida = false) {
        return (
            <div
                onScroll={() => setDicaSidebar(undefined)} className={`flex flex-col justify-between h-full overflow-y-auto [scrollbar-width:thin] ${
                    recolhida ? 'p-2.5 items-center' : 'p-5'
                }`}
            >
                <div className={recolhida ? 'space-y-4 w-full flex flex-col items-center' : 'space-y-6'}>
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

                    {recolhida ? (
                        <button
                            type="button"
                            onClick={() => inputFotoRapidaRef.current?.click()}
                            title={`${perfilAtual.nome} — clique para alterar foto`}
                            className="relative w-10 h-10 rounded-full overflow-hidden border-2 border-[#0369A1] cursor-pointer bg-[#0369A1]/20 flex items-center justify-center"
                        >
                            {perfilAtual.foto_url ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                    src={perfilAtual.foto_url}
                                    alt={perfilAtual.nome}
                                    className="w-full h-full object-cover"
                                />
                            ) : (
                                <span className="text-[11px] font-bold text-[#0369A1] dark:text-[#38BDF8]">
                                    {obterIniciais(perfilAtual.nome)}
                                </span>
                            )}
                        </button>
                    ) : (
                        <div className={`r4-sidebar-perfil border rounded-xl p-3 space-y-2.5 ${clsSubCard}`}>
                            <div className="flex items-center gap-3">
                                <button
                                    type="button"
                                    onClick={() => inputFotoRapidaRef.current?.click()}
                                    title={textoR4("Clique na foto para alterar seu avatar")}
                                    className="relative w-11 h-11 rounded-full shrink-0 overflow-hidden border-2 border-[#0369A1] group cursor-pointer bg-[#0369A1]/20 flex items-center justify-center"
                                >
                                    {perfilAtual.foto_url ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img
                                            src={perfilAtual.foto_url}
                                            alt={perfilAtual.nome}
                                            className="w-full h-full object-cover"
                                        />
                                    ) : (
                                        <span className="text-xs font-bold text-[#0369A1] dark:text-[#38BDF8]">
                                            {obterIniciais(perfilAtual.nome)}
                                        </span>
                                    )}
                                    <span className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white">
                                        <Camera className="w-4 h-4" />
                                    </span>
                                </button>

                                <div className="min-w-0 flex-1">
                                    <p className={`text-xs font-bold truncate ${clsTitulo}`}>
                                        {perfilAtual.nome}
                                    </p>
                                    <p className={`text-[10px] truncate ${clsSubtexto}`}>
                                        {perfilAtual.email || 'Acesso Chave Mestra'}
                                    </p>
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={() => {
                                    setFeedbackModalPerfil(null);
                                    setAbaModalPerfil(perfilAtual.id === 0 ? 'equipe' : 'meu');
                                    setModalPerfilAberto(true);
                                    setMenuMobileAberto(false);
                                }}
                                className={`w-full py-1.5 px-2.5 rounded-xl border text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${clsCard} ${clsSubtexto} hover:text-[#0369A1] hover:border-[#0369A1]`}
                            >
                                <UserCog className="w-3.5 h-3.5 text-[#0369A1] dark:text-[#38BDF8]" />{textoR4("Editar Perfil / Equipe")}</button>
                        </div>
                    )}

                    <nav className="flex flex-col gap-1.5 w-full">
                        {!recolhida && (
                            <p
                                className={`px-2 text-[10px] font-bold uppercase tracking-widest mb-2 ${clsSubtexto}`}
                            >{textoR4("Módulos")}</p>
                        )}

                        {itensPrincipais.map((item) => renderItemMenu(item, recolhida))}
                        {itensPortal.filter((item) => item.id !== 'portal').map((item) => renderItemMenu(item, recolhida))}
                        {itensGestao.length > 0 && (recolhida ? itensGestao.map((item) => renderItemMenu(item, true)) :
                            <details className="border-t mt-3 pt-2 order-last">
                                <summary className="cursor-pointer rounded-lg px-2 py-2 text-xs font-bold">Gestão da agenda</summary>
                                <div className="flex flex-col gap-1">{itensGestao.map((item) => renderItemMenu(item, false))}</div>
                            </details>)}
                    </nav>
                </div>

                <div
                    className={`pt-4 mt-4 border-t space-y-1.5 w-full ${
                        escuro ? 'border-[#1F262E]' : 'border-slate-300'
                    }`}
                >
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

                    <button
                        type="button"
                        {...dicaMenu(textoR4("Sair do Painel"), recolhida)}
                        onClick={() => void handleLogout()}
                        className={`w-full flex items-center ${
                            recolhida ? 'justify-center p-2' : 'gap-3 px-3 py-2'
                        } rounded-xl text-xs font-semibold transition cursor-pointer ${
                            escuro
                                ? 'text-rose-300 hover:bg-[#BE1E23]/15'
                                : 'text-[#B91C1C] hover:bg-rose-100'
                        }`}
                    >
                        <span
                            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                                escuro
                                    ? 'bg-[#151E32] text-[#F87171] border border-[#334155]'
                                    : 'bg-rose-100 text-[#B91C1C] border border-rose-200'
                            }`}
                        >
                            <LogOut className="w-3.5 h-3.5" />
                        </span>
                        {!recolhida && <span>{textoR4("Sair do Painel")}</span>}
                    </button>
                </div>
            </div>
        );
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
                onRecarregarPerfisAction={carregarPerfisETextos} classes={classesCompartilhadas} />
        </div>;
    }

    return (
        <div className="r4-admin min-h-screen flex data-[tema=claro]:[&_.r4-admin-sidebar]:!text-slate-800 data-[tema=claro]:[&_.r4-sidebar-item]:!text-slate-800 data-[tema=claro]:[&_.r4-sidebar-icone]:!text-slate-600 data-[tema=claro]:[&_.r4-sidebar-rotulo_small]:!text-slate-600 data-[tema=claro]:[&_.r4-sidebar-perfil]:!text-slate-800 data-[tema=claro]:[&_.r4-sidebar-perfil_small]:!text-slate-600 data-[tema=claro]:[&_.r4-admin-sidebar_a]:!text-slate-800 data-[tema=claro]:[&_.r4-admin-sidebar_button]:!text-slate-700" data-tema={escuro ? 'escuro' : 'claro'} data-visao-geral={inicio || undefined} style={variaveisCoresR4(paleta[tema])}>
            <input
                ref={inputFotoRapidaRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleTrocaFotoRapida(e)}
                className="hidden"
            />

            {!mapa && <motion.aside
                initial={false} animate={{ width: sidebarRecolhida ? 74 : 288 }}
                transition={reduzirSidebar ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 30 }}
                className="r4-admin-sidebar hidden h-dvh shrink-0 border-r lg:sticky lg:top-0 lg:block"
            >
                <button
                    type="button"
                    onClick={() => {
                        setDicaSidebar(undefined); setPreferenciaSidebar({ aba, recolhida: !sidebarRecolhida });
                    }}
                    title={sidebarRecolhida ? textoR4("Expandir barra lateral") : textoR4("Recolher barra lateral")}
                    aria-expanded={!sidebarRecolhida}
                    className={`hidden lg:flex items-center justify-center w-7 h-7 rounded-full border shadow-md absolute -right-3.5 top-20 z-40 transition cursor-pointer ${
                        escuro
                            ? 'bg-[#151E32] border-[#334155] text-slate-200 hover:bg-[#0369A1] hover:text-white hover:border-[#0369A1]'
                            : 'bg-white border-slate-300 text-slate-700 hover:bg-[#0369A1] hover:text-white hover:border-[#0369A1]'
                    }`}
                >
                    {sidebarRecolhida ? (
                        <ChevronRight className="w-4 h-4" />
                    ) : (
                        <ChevronLeft className="w-4 h-4" />
                    )}
                </button>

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

            <div className="flex-1 min-w-0 flex flex-col">
                {!mapa && <header
                    className="r4-admin-topo sticky top-0 z-30 border-b px-4 sm:px-6 py-2.5"
                >
                    <div
                        className={`${
                            mapa
                                ? 'max-w-full'
                                : aba === 'recepcao' ? 'max-w-[1680px]'
                                : 'max-w-[1440px]'
                        } mx-auto flex flex-wrap items-center justify-between gap-4`}
                    >
                        <div className="flex items-center gap-3 sm:gap-5">
                            {!mapa && <button
                                type="button"
                                onClick={() => setMenuMobileAberto(true)}
                                className={`lg:hidden p-2.5 rounded-xl border ${
                                    escuro
                                        ? 'bg-[#151E32] border-[#334155] text-slate-200'
                                        : 'bg-white border-slate-300 text-slate-800'
                                }`}
                            >
                                <Menu className="w-5 h-5" />
                            </button>}

                            {!inicio && <Link href="/admin" aria-label={textoR4("Voltar ao painel R4")} className="shrink-0">
                                <LogoR4 temaEscuro={escuro} subtitulo={textoR4("Painel Administrativo")} />
                            </Link>}
                            <div>
                                <h1
                                    className={`text-xl sm:text-2xl font-extrabold tracking-tight ${clsTitulo}`}
                                >
                                    {textoR4(metaAbaAtual[aba].titulo)}
                                </h1>
                            </div>
                        </div>

                        <div className="flex items-center gap-2.5">
                            {!mapa && <button
                                type="button"
                                onClick={() => inputFotoRapidaRef.current?.click()}
                                title={`Logado como ${perfilAtual.nome} — clique para trocar a foto`}
                                className={`hidden sm:inline-flex items-center gap-2 pr-3 pl-1.5 py-1 rounded-full border transition cursor-pointer ${clsCard}`}
                            >
                                <span className="w-7 h-7 rounded-full overflow-hidden bg-[#0369A1]/20 border border-[#0369A1] flex items-center justify-center text-[10px] font-bold text-[#0369A1] dark:text-[#38BDF8]">
                                    {perfilAtual.foto_url ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img
                                            src={perfilAtual.foto_url}
                                            alt={perfilAtual.nome}
                                            className="w-full h-full object-cover"
                                        />
                                    ) : (
                                        obterIniciais(perfilAtual.nome)
                                    )}
                                </span>
                                <span className={`text-xs font-bold ${clsTitulo}`}>
                                    {perfilAtual.nome.split(' ')[0]}
                                </span>
                            </button>}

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

                            {!mapa &&
                            <button
                                type="button"
                                onClick={() => void carregarDados()}
                                title={textoR4("Atualizar dados")}
                                className={`p-2.5 rounded-xl border transition cursor-pointer ${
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
                            </button>}

                            <button
                                type="button"
                                onClick={alternarTema}
                                className={`px-3.5 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-2 transition cursor-pointer ${
                                    escuro
                                        ? 'bg-[#151E32] border-[#334155] text-amber-300 hover:border-slate-600'
                                        : 'bg-[#17232B] border-[#17232B] text-white hover:bg-slate-800 shadow-xs'
                                }`}
                            >
                                {escuro ? (
                                    <>
                                        <Sun className="w-4 h-4" />
                                        <span>{textoR4("Tema Claro")}</span>
                                    </>
                                ) : (
                                    <>
                                        <Moon className="w-4 h-4" />
                                        <span>{textoR4("Tema Escuro")}</span>
                                    </>
                                )}
                            </button>
                            {admin && <BotoesLayoutR4 editor={editorLayout} />}
                        </div>
                    </div>
                </header>}

                <LayoutR4Context.Provider value={editorLayout}>
                <div ref={setPainelLayout} data-r4-posicionando-texto={!inicio && Boolean(editorLayout.posicionarTexto) || undefined}
                    onClickCapture={!inicio ? editorLayout.colocarTexto : undefined}
                    className={`${
                        mapa
                            ? 'max-w-full px-1 py-1'
                            : aba === 'recepcao' ? 'max-w-[1728px] px-4 sm:px-6 py-5'
                            : aba === 'professores' ? 'max-w-full px-4 sm:px-8 py-6'
                            : 'max-w-[1440px] px-4 sm:px-8 py-6'
                    } w-full mx-auto transition-all`}
                >
                    {aba === 'inicio' && (
                            <InicioAdminR4 perfil={perfilAtual} unidades={unidades} resumo={resumoSemana}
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
                                className={`border rounded-xl p-4 grid gap-2 ${clsCard}`}>
                                <span className="text-sm font-bold inline-flex gap-2 items-center">{item.icone}{item.rotulo}</span>
                                <small>{item.subtitulo}</small>
                            </Link>)}
                            <Link href="/" target="_blank" rel="noopener" className={`border rounded-xl p-4 font-semibold ${clsCard}`}>Abrir portal como aluno ↗</Link>
                        </div>
                    </section>}
                    {aba === 'portal-regras' && admin && <ConfiguracoesOperacaoR4 somentePortal />}
                    {aba === 'configuracoes' && admin && <ConfiguracoesOperacaoR4 />}
                    {aba === 'controle-alunos' && <RetencaoAlunosR4 />}
                    {aba === 'recepcao' && <RecepcaoR4 perfil={perfilAtual.role} unidades={unidades} professores={professores} alunos={alunos}
                            escuro={escuro} classes={classesCompartilhadas} atualizarAgenda={carregarDados} />}
                    {aba === 'metas' && <RelatorioOperacaoR4 painel="metas" perfil={perfilAtual.role} />}
                    {aba === 'agendamentos' && retornoStatus && (
                        <p className={`mb-3 rounded-lg border p-3 text-sm ${clsCard}`} role={retornoStatus.erro ? 'alert' : 'status'}>
                            {retornoStatus.texto}
                        </p>
                    )}
                    {aba === 'agendamentos' && (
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
                            roleUsuario={perfilAtual.role}
                            professorTravadoId={perfilAtual.professor_id ?? null}
                            unidades={unidades}
                            professores={professores}
                            alunos={alunos}
                            agendamentos={agendamentos}
                            bloqueios={bloqueios}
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
                                contextoAgenda={{ roleUsuario: perfilAtual.role, unidades, professores, alunos, escuro }} contas={(contaId, atualizarFicha) =>
                                <AbaAlunos contaId={contaId} responsaveis={responsaveis} classes={classesCompartilhadas}
                                    onRecarregarDadosAction={async () => { await carregarDados(); atualizarFicha?.(); }} />
                            } />
                            {admin && <details className="rounded-xl border p-3">
                                <summary className="cursor-pointer text-sm font-semibold">Gerenciar colégios</summary>
                                <div className="mt-3"><AdminColegios aoUnificar={carregarDados} /></div>
                            </details>}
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

                    {aba === 'datas' && (
                        <AbaDatas
                            datasLiberadas={datasLiberadas}
                            classes={classesCompartilhadas}
                            onRecarregarDadosAction={carregarDados}
                        />
                    )}

                    {aba === 'professores' && (admin ? (
                        <AbaProfessores
                            agendamentos={agendamentos}
                            unidades={unidades}
                            professores={professores}
                            escuro={escuro}
                            classes={classesCompartilhadas}
                            onRecarregarDadosAction={carregarDados}
                        />
                    ) : <DiretorioProfessoresR4 professores={professores} classes={classesCompartilhadas} />)}

                    {aba === 'unidades' && (
                        <AbaUnidades
                            unidades={unidades}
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
                onRecarregarPerfisAction={carregarPerfisETextos}
                classes={classesCompartilhadas}
            />
        </div>
    );
}


