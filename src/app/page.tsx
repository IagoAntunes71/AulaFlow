'use client';
import ModuleLoadingState from '@/components/ui/ModuleLoadingState';
import { useTituloAbaR4 } from '@/lib/use-titulo-aba-r4';
import { motion, useReducedMotion } from 'motion/react';
import { RegrasInicio, NumeroInicio, molaInicio } from '@/components/portal/InicioMotion';

import { AvatarPortal, ConfirmacaoNomePortal, FotoEditavelPortal, NomeBloqueadoPortal, OpcoesPerfilPortal, useFotosPortal } from '@/components/portal/PerfilAlunoPortal';
import AgendamentoFechadoPortal from '@/components/portal/AgendamentoFechadoPortal';
import { eventoNotificacoesPortal, preferenciaPushPix } from '@/services/pushNotificationService';
import CentralAjudaAluno from '@/components/portal/CentralAjudaAluno';
import FeedbacksPortal from '@/components/portal/FeedbacksPortal';
import BloqueioAgendamentoPortal, { type CodigoBloqueio } from '@/components/portal/BloqueioAgendamentoPortal';
import { ModalCarteira } from '@/components/portal/ModalCarteira';
import Image from 'next/image';
import { padraoEscolarR4 } from '@/components/padrao-escolar-r4';
import DetalhesAulaPortal from '@/components/portal/DetalhesAulaPortal';
import FinanceiroR4 from '@/components/FinanceiroR4';
import InstalacaoPwaR4 from '@/components/pwa/InstalacaoPwaR4';
import AvatarProfessor from '@/components/agendamento/AvatarProfessor';
import { useCoresR4, variaveisCoresR4 } from '@/components/CoresInterfaceR4';
import { useTextoR4 } from '@/components/TextosInterfaceR4';
import useDisponibilidadeAoVivo from '@/components/portal/useDisponibilidadeAoVivo';

import { useRef, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CircleHelp,
  UserRound,
  Users,
  ChevronDown,
  Calendar,
  Clock,
  KeyRound,
  Lock,
  LogOut,
  MapPin,
  Moon,
  Plus,
  Phone,
  Search,
  ShieldCheck,
  Sun,
  UserCheck,
  X,
} from 'lucide-react';
import PushAlunoPortal, { desligarPushAluno } from "@/components/portal/PushAlunoPortal";
import { IconeTemaPortal, acaoPortal, CalendarioPortal, FolhaPortal, NavegacaoPortal, type AbaPortal } from '@/components/portal/NavegacaoPortal';
import { obterAgoraBahia } from '@/lib/horarios-reforco';
import { SlotAula } from '@/lib/horarios-reforco';
import {
  SERIES_ESCOLARES,
  formatarTelefone,
  normalizarTelefone,
} from '@/lib/cliente-helpers';
import { TEXTOS_PORTAL_PADRAO, TextosPortal } from '@/lib/portal-textos-padrao';
interface Unidade {
  id: number;
  nome: string;
}

interface DataLiberada {
  data: string;
  data_formatada: string;
}

const rotulosAbasPortal: Record<AbaPortal, string> = {
  inicio: 'Portal do Aluno',
  agenda: 'Minha Agenda',
  carteira: 'Carteira do Aluno',
  feedbacks: 'Feedbacks do Aluno',
  perfil: 'Perfil do Aluno',
};

interface ProfessorDisponivel {
  presencial?: boolean;
  online?: boolean;
  id: number;
  nome: string;
  unidade_id: number;
  materias: string[];
  todosSlots: SlotAula[];
  slotsDisponiveis: SlotAula[];
}

interface AlunoCadastrado {
  id: number;
  telefone: string;
  telefone_formatado: string | null;
  responsavel_nome?: string | null;
  nome_aluno: string;
  colegio_id: number | null;
  colegio_nome: string;
  serie: string;
}

interface ProximaAula {
  id: number;
  aluno_id?: number;
  status?: string;
  unidade_nome: string;
  professor_nome: string;
  materia: string;
  data: string;
  data_formatada: string;
  hora_inicio: string;
  hora_fim?: string;
  horario: string;
  aluno_nome: string;
  colegio_nome: string;
  serie: string;
  observacoes: string | null;
  modelo_cobranca?: string;
  cobertura_financeira?: string;
  pode_cancelar: boolean;
  cancelamento_disponivel: boolean;
  versao_whatsapp: string;
}

interface ColegioOficial {
  id: number;
  nome: string;
}

interface ComprovanteAgendamento {
  modalidade: 'online' | 'presencial';
  id: number;
  unidade: string;
  professor: string;
  materia: string;
  data: string;
  horario: string;
  alunoNome: string;
  colegioNome?: string;
  serie?: string;
  linkWaMe?: string | null;
  respostaWhatsAppEnviada?: boolean;
}

type EtapaLoginCliente =
    | 'telefone'
    | 'exige_pin'
    | 'recuperar_pin'
    | 'criar_pin'
    | 'novo_cadastro'
    | 'confirmar_codigo_cadastro';

function formatarDiaSemana(isoDate: string): string {
  const [ano, mes, dia] = isoDate.split('-').map(Number);
  if (!ano || !mes || !dia) return '';
  const dt = new Date(ano, mes - 1, dia);
  return dt
      .toLocaleDateString('pt-BR', { weekday: 'short' })
      .replace('.', '')
      .toUpperCase();
}

export default function PaginaAgendamentoReforco() {
    const textoR4 = useTextoR4('portal');
    const { paleta } = useCoresR4();
  const [tema, setTema] = useState<'escuro' | 'claro'>('escuro');
  const [textos, setTextos] = useState<TextosPortal>(TEXTOS_PORTAL_PADRAO);

  const [sistemaAberto, setSistemaAberto] = useState<boolean>(true);
  const [motivoFechado, setMotivoFechado] = useState<string | null>(null);

  useDisponibilidadeAoVivo(setSistemaAberto, setMotivoFechado);

  const [etapaLogin, setEtapaLogin] = useState<EtapaLoginCliente>('telefone');
  const [iniciandoCadastro, setIniciandoCadastro] = useState(false);
  const [telefonePendente, setTelefonePendente] = useState<string>('');
  const [pinInput, setPinInput] = useState<string>('');
  const [confirmarPinInput, setConfirmarPinInput] = useState<string>('');
  const [exigeVerificacaoCadastro, setExigeVerificacaoCadastro] =
      useState<boolean>(false);
  const [codigoOtpInput, setCodigoOtpInput] = useState<string>('');
  const [fichasPendentes, setFichasPendentes] = useState<Pick<AlunoCadastrado, 'id' | 'nome_aluno' | 'colegio_nome' | 'serie'>[]>([]);
  const [fichasSelecionadas, setFichasSelecionadas] = useState<number[]>([]);
  const [salvandoVinculo, setSalvandoVinculo] = useState(false);
  const [erroVinculo, setErroVinculo] = useState('');
  const [avisoVinculo, setAvisoVinculo] = useState<string | null>(null);
  const [avisoOtp, setAvisoOtp] = useState<string | null>(null);
  const [cooldownOtpSegundos, setCooldownOtpSegundos] = useState<number>(0);
  const [enviandoCodigoOtp, setEnviandoCodigoOtp] = useState<boolean>(false);

  const [responsavelInput, setResponsavelInput] = useState<string>('');
  const [responsavelConfirmado, setResponsavelConfirmado] = useState<string>('');
  const [telefoneInput, setTelefoneInput] = useState<string>('');
  const [telefoneConfirmado, setTelefoneConfirmado] = useState<string>('');
  const [buscandoCliente, setBuscandoCliente] = useState<boolean>(true);
  const [erroCliente, setErroCliente] = useState<string | null>(null);

  const [alunos, setAlunos] = useState<AlunoCadastrado[]>([]);
  const [abaPortal, setAbaPortal] = useState<AbaPortal>('inicio');
  useTituloAbaR4(telefoneConfirmado ? rotulosAbasPortal[abaPortal] : 'Portal do Aluno');
  const [perfilTela, setPerfilTela] = useState<'menu' | 'dados' | 'filhos' | 'avisos' | 'regras'>('menu');
  const [seletorFilhosAberto, setSeletorFilhosAberto] = useState(false);
  const [agendaAluno, setAgendaAluno] = useState(0);
  const [agendaDia, setAgendaDia] = useState(() => obterAgoraBahia().dataISO);
  const [feedbackAlvo, setFeedbackAlvo] = useState<string | null>(null);
  const [aulaDetalhes, setAulaDetalhes] = useState<ProximaAula | null>(null);
  const [gerenciarAula, setGerenciarAula] = useState<ProximaAula | null>(null);
  const [agendaSoDia, setAgendaSoDia] = useState(false);
  const [confirmarSaida, setConfirmarSaida] = useState(false);
  const [confirmacaoNome, setConfirmacaoNome] = useState<(() => Promise<void>) | null>(null);
  const { fotos, salvar: salvarFoto } = useFotosPortal(telefoneConfirmado);
  const [emailPerfil, setEmailPerfil] = useState('');
  const [statusPerfil, setStatusPerfil] = useState('');
  const [saindoPortal, setSaindoPortal] = useState(false);
  const [preferencias, setPreferencias] = useState<Record<string, boolean>>({});
  const [historicoAgenda, setHistoricoAgenda] = useState<ProximaAula[]>([]);
  const [erroHistorico, setErroHistorico] = useState(false);

  useEffect(() => {
    if (!telefoneConfirmado || abaPortal !== 'agenda') return;
    const ctrl = new AbortController();
    fetch('/api/cliente?telefone=' + encodeURIComponent(telefoneConfirmado) + '&historicoAgenda=1', { signal: ctrl.signal, cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        const dados = await res.json();
        if (ctrl.signal.aborted) return;
        setHistoricoAgenda(dados.aulas);
        setErroHistorico(false);
      }).catch(() => { if (!ctrl.signal.aborted) setErroHistorico(true); });
    return () => ctrl.abort();
  }, [telefoneConfirmado, abaPortal]);

  useEffect(() => {
    if (!telefoneConfirmado) return;
    try { setPreferencias(JSON.parse(localStorage.getItem('r4-avisos-' + telefoneConfirmado) ?? '{}') ?? {}); }
    catch { setPreferencias({}); }
  }, [telefoneConfirmado]);

  function navegarPortal(aba: AbaPortal) {
    setAbaPortal(aba);
    if (aba === 'perfil') setPerfilTela('menu');
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  const [alunoSelecionadoId, setAlunoSelecionadoId] = useState<number>(0);
  const [alunoEditandoId, setAlunoEditandoId] = useState<number | null>(null);
  const [colegiosOficiais, setColegiosOficiais] = useState<ColegioOficial[]>(
      []
  );
  const [exibirFormNovoAluno, setExibirFormNovoAluno] =
      useState<boolean>(false);

  const [remarcarId, setRemarcarId] = useState<number | null>(null);
  const [proximasAulas, setProximasAulas] = useState<ProximaAula[]>([]);
  const [confirmandoCancelamentoId, setConfirmandoCancelamentoId] = useState<
      number | null
  >(null);
  const [cancelandoAulaId, setCancelandoAulaId] = useState<number | null>(null);
  const [avisoProximasAulas, setAvisoProximasAulas] = useState<{
    tipo: 'sucesso' | 'erro';
    texto: string;
  } | null>(null);

  const [novoAlunoNome, setNovoAlunoNome] = useState<string>('');
  const [colegioOpcao, setColegioOpcao] = useState<string>('');
  const [colegioOutroNome, setColegioOutroNome] = useState<string>('');
  const [serieAluno, setSerieAluno] = useState<string>(SERIES_ESCOLARES[0]);
  const [salvandoAluno, setSalvandoAluno] = useState<boolean>(false);
  const [erroFormAluno, setErroFormAluno] = useState<string | null>(null);

  const [unidades, setUnidades] = useState<Unidade[]>([]);
  const [datas, setDatas] = useState<DataLiberada[]>([]);
  const [materias, setMaterias] = useState<string[]>([]);
  const [professores, setProfessores] = useState<ProfessorDisponivel[]>([]);

  const [unidadeId, setUnidadeId] = useState<number>(0);
  const [dataSelecionada, setDataSelecionada] = useState<string>('');
  const [materiaFiltro, setMateriaFiltro] = useState<string>('todas');
  const reduzirInicio = useReducedMotion();
  const pressionarInicio = reduzirInicio ? undefined : { scale: 0.97 };
  const [buscaProfessor, setBuscaProfessor] = useState<string>('');

  const [inicializandoPortal, setInicializandoPortal] = useState(true);
  const [carregandoHorarios, setCarregandoHorarios] = useState<boolean>(true);
  const [erroGeral, setErroGeral] = useState<string | null>(null);

  const [selecaoSlot, setSelecaoSlot] = useState<{
    professor: ProfessorDisponivel;
    slot: SlotAula;
  } | null>(null);

  const [materiaAula, setMateriaAula] = useState<string>('');
  const [observacoes, setObservacoes] = useState<string>('');
  const [enviandoAgendamento, setEnviandoAgendamento] =
      useState<boolean>(false);
  const [erroModal, setErroModal] = useState<string | null>(null);
  const [comprovante, setComprovante] =
      useState<ComprovanteAgendamento | null>(null);

  useEffect(() => {
    const salvo = window.localStorage.getItem('r4_cliente_tema');
    if (salvo === 'claro' || salvo === 'escuro') {
      setTema(salvo);
    }
  }, []);

  useEffect(() => {
    if (cooldownOtpSegundos <= 0) return;
    const timer = window.setTimeout(() => {
      setCooldownOtpSegundos((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [cooldownOtpSegundos]);

  function alternarTema() {
    setTema((prev) => {
      const proximo = prev === 'escuro' ? 'claro' : 'escuro';
      window.localStorage.setItem('r4_cliente_tema', proximo);
      return proximo;
    });
  }

  async function atualizarDisponibilidade(
      unId: number,
      dt: string,
      mat: string,
      serie?: string
  ) {
    setCarregandoHorarios(true);
    setErroGeral(null);

    try {
      const params = new URLSearchParams();
      if (unId) params.set('unidadeId', String(unId));
      if (dt) params.set('data', dt);
      if (mat && mat !== 'todas') params.set('materia', mat);
      if (serie && serie.trim()) params.set('serie', serie.trim());

      const res = await fetch(`/api/disponibilidade?${params.toString()}`, {
        cache: 'no-store',
      });
      const json = await res.json();

      if (!res.ok) {
        setErroGeral(json.error || 'Falha ao carregar horários.');
        return;
      }

      setSistemaAberto(json.sistemaAberto !== false);
      setMotivoFechado(json.motivoFechado || null);
      setUnidades(json.unidades || []);
      setDatas(json.datas || []);
      setMaterias(json.materias || []);
      setProfessores(json.professores || []);
      if (json.dataSelecionada) {
        setDataSelecionada(json.dataSelecionada);
      }
    } catch {
      setErroGeral('Erro de conexão ao consultar horários disponíveis.');
    } finally {
      setCarregandoHorarios(false);
    }
  }

  async function carregarDadosFamiliaAutenticada(
      telNorm: string,
      unAtual?: number,
      dtAtual?: string
  ): Promise<AlunoCadastrado[]> {
    const respostaFichas = await fetch('/api/cliente', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ acao: 'listarFichas' }),
    });
    if (!respostaFichas.ok) throw new Error('Não foi possível consultar os vínculos dos alunos.');
    const { fichas } = await respostaFichas.json();
    setFichasPendentes(fichas || []);
    setFichasSelecionadas([]);

    const resCliente = await fetch(
        `/api/cliente?telefone=${encodeURIComponent(telNorm)}`,
        { cache: 'no-store' }
    );
    const jsonCliente = await resCliente.json();

    if (!resCliente.ok) {
      throw new Error(jsonCliente.error || 'Erro ao carregar dados da conta.');
    }

    const listaColegios: ColegioOficial[] = jsonCliente.colegios || [];
    setColegiosOficiais(listaColegios);
    if (!colegioOpcao) {
      setColegioOpcao(
          listaColegios.length > 0 ? String(listaColegios[0].id) : 'outros'
      );
    }

    const nomeResp = String(
        jsonCliente.responsavelNome || responsavelInput || 'Responsável'
    ).trim();

    setTelefoneConfirmado(jsonCliente.telefone || telNorm);
    setTelefoneInput(formatarTelefone(jsonCliente.telefone || telNorm));
    setResponsavelConfirmado(nomeResp);
    setEmailPerfil(jsonCliente.responsavelEmail ?? '');
    setResponsavelInput(nomeResp);
    setProximasAulas(jsonCliente.proximasAulas || []);

    const listaAlunos: AlunoCadastrado[] = jsonCliente.alunos || [];
    setAlunos(listaAlunos);
    if (listaAlunos.length > 0) {
      setAlunoSelecionadoId(listaAlunos[0].id);
      setExibirFormNovoAluno(false);
      setMateriaFiltro('todas');
      await atualizarDisponibilidade(
          unAtual ?? unidadeId,
          dtAtual ?? dataSelecionada,
          'todas',
          listaAlunos[0].serie
      );
    } else {
      setExibirFormNovoAluno(!fichas?.length);
    }

    return listaAlunos;
  }

  async function vincularFichasSelecionadas() {
    setSalvandoVinculo(true);
    setErroVinculo('');
    try {
      const resposta = await fetch('/api/cliente', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ acao: 'vincularFichas', ids: fichasSelecionadas }),
      });
      const dados = await resposta.json();
      if (!resposta.ok) throw new Error(dados.error || 'Não foi possível vincular os alunos.');
      await carregarDadosFamiliaAutenticada(telefoneConfirmado);
      setAvisoVinculo(dados.fichas.length
        ? 'Alunos vinculados: ' + dados.fichas.map((ficha: { nome_aluno: string }) => ficha.nome_aluno).join(', ') + '.'
        : 'As fichas selecionadas não estão mais disponíveis para vínculo.');
    } catch (erro) {
      setErroVinculo(erro instanceof Error ? erro.message : 'Não foi possível vincular os alunos.');
    } finally {
      setSalvandoVinculo(false);
    }
  }

  useEffect(() => {
    let cancelado = false;

    async function inicializar() {
      const search = new URLSearchParams(window.location.search);
      const telUrl =
          search.get('tel') ||
          search.get('telefone') ||
          search.get('whatsapp') ||
          search.get('phone') ||
          '';
      const telInicial = normalizarTelefone(telUrl);

      if (telInicial) {
        setTelefoneInput(formatarTelefone(telInicial));
      }

      try {
        const [resSessao, resDisp, resColegios, resTextos] = await Promise.all([
          fetch('/api/cliente/sessao', { cache: 'no-store' }),
          fetch('/api/disponibilidade', { cache: 'no-store' }),
          fetch('/api/cliente', { cache: 'no-store' }),
          fetch('/api/admin/textos-portal', { cache: 'no-store' }),
        ]);

        const jsonSessao = await resSessao.json();
        const jsonDisp = await resDisp.json();
        const jsonColegios = await resColegios.json();
        const jsonTextos = resTextos.ok ? await resTextos.json() : null;
        if (cancelado) return;

        if (jsonTextos?.textos) {
          setTextos(jsonTextos.textos);
        }

        if (resColegios.ok && Array.isArray(jsonColegios.colegios)) {
          const listaCol: ColegioOficial[] = jsonColegios.colegios;
          setColegiosOficiais(listaCol);
          setColegioOpcao(
              listaCol.length > 0 ? String(listaCol[0].id) : 'outros'
          );
        }

        const unIni = jsonDisp.unidadeIdSelecionada || 0;
        const dtIni = jsonDisp.dataSelecionada || '';

        if (resDisp.ok) {
          setSistemaAberto(jsonDisp.sistemaAberto !== false);
          setMotivoFechado(jsonDisp.motivoFechado || null);
          setUnidades(jsonDisp.unidades || []);
          setDatas(jsonDisp.datas || []);
          setMaterias(jsonDisp.materias || []);
          setProfessores(jsonDisp.professores || []);

          if (unIni) setUnidadeId(unIni);
          if (dtIni) setDataSelecionada(dtIni);
        } else {
          setErroGeral(jsonDisp.error || 'Falha ao carregar horários.');
        }

        if (resSessao.ok && jsonSessao.autenticado && jsonSessao.telefone) {
          await carregarDadosFamiliaAutenticada(
              jsonSessao.telefone,
              unIni,
              dtIni
          );
        }
      } catch {
        if (!cancelado) {
          setErroGeral('Erro de conexão com o servidor.');
        }
      } finally {
        if (!cancelado) {
          setInicializandoPortal(false);
          setBuscandoCliente(false);
          setCarregandoHorarios(false);
        }
      }
    }

    void inicializar();
    return () => {
      cancelado = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function atualizarProximasAulas(tel: string) {
    if (!tel) return;
    try {
      const res = await fetch(
          `/api/cliente?telefone=${encodeURIComponent(tel)}`,
          { cache: 'no-store' }
      );
      if (res.ok) {
        const json = await res.json();
        setProximasAulas(json.proximasAulas || []);
      }
    } catch {
      // Ignora falha silenciosa
    }
  }

  async function handleVerificarTelefone(e: React.FormEvent) {
    e.preventDefault();
    const tel = normalizarTelefone(telefoneInput);

    if (tel.length < 10 || tel.length > 11) {
      setErroCliente('Digite um número de WhatsApp válido com DDD.');
      return;
    }

    setBuscandoCliente(true);
    setErroCliente(null);

    try {
      const res = await fetch('/api/cliente/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          acao: 'verificar_telefone',
          telefone: tel,
        }),
      });
      const json = await res.json();

      if (!res.ok) {
        setErroCliente(json.error || 'Não foi possível verificar o número.');
        return;
      }

      setTelefonePendente(tel);
      setTelefoneInput(formatarTelefone(tel));
      setPinInput('');
      setConfirmarPinInput('');
      setCodigoOtpInput('');
      setAvisoOtp(null);
      setExigeVerificacaoCadastro(Boolean(json.exigeVerificacaoCadastro));

      if (json.status === 'exige_pin') {
        setEtapaLogin('exige_pin');
      } else if (json.status === 'criar_pin') {
        setEtapaLogin('criar_pin');
      } else {
        setEtapaLogin('novo_cadastro');
      }
    } catch {
      setErroCliente('Falha de conexão ao verificar seu WhatsApp.');
    } finally {
      setBuscandoCliente(false);
    }
  }

  async function handleSolicitarRecuperacaoPin() {
    if (!telefonePendente) return;
    setEnviandoCodigoOtp(true);
    setErroCliente(null);
    setAvisoOtp(null);

    try {
      const res = await fetch('/api/cliente/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          acao: 'solicitar_recuperacao_pin',
          telefone: telefonePendente,
        }),
      });
      const json = await res.json();

      if (!res.ok) {
        if (json.aguardarSegundos) {
          setCooldownOtpSegundos(Number(json.aguardarSegundos));
          setEtapaLogin('recuperar_pin');
        }
        setErroCliente(
          json.error || 'Não foi possível enviar o código no WhatsApp.'
        );
        return;
      }

      setCodigoOtpInput('');
      setPinInput('');
      setConfirmarPinInput('');
      setCooldownOtpSegundos(Number(json.cooldownSegundos || 60));
      setAvisoOtp(
        `Código de 4 dígitos enviado para ${formatarTelefone(telefonePendente)}. Válido por ${json.expiraMinutos || 10} minutos.`
      );
      setEtapaLogin('recuperar_pin');
    } catch {
      setErroCliente('Erro de conexão ao solicitar código de recuperação.');
    } finally {
      setEnviandoCodigoOtp(false);
    }
  }

  async function handleConfirmarRecuperacaoPin(e: React.FormEvent) {
    e.preventDefault();
    if (codigoOtpInput.length !== 4) {
      setErroCliente('Digite o código de 4 dígitos enviado no seu WhatsApp.');
      return;
    }
    if (pinInput.length !== 4 || confirmarPinInput.length !== 4) {
      setErroCliente('Defina e confirme um novo PIN de 4 números.');
      return;
    }
    if (pinInput !== confirmarPinInput) {
      setErroCliente('Os dois PINs digitados não conferem.');
      return;
    }

    setBuscandoCliente(true);
    setErroCliente(null);

    try {
      const res = await fetch('/api/cliente/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          acao: 'redefinir_pin_codigo',
          telefone: telefonePendente,
          codigo: codigoOtpInput,
          pin: pinInput,
          confirmarPin: confirmarPinInput,
        }),
      });
      const json = await res.json();

      if (!res.ok) {
        setErroCliente(json.error || 'Não foi possível redefinir o PIN.');
        return;
      }


      await carregarDadosFamiliaAutenticada(telefonePendente);
      setPinInput('');
      setConfirmarPinInput('');
      setCodigoOtpInput('');
      setAvisoOtp(null);
    } catch {
      setErroCliente('Erro de conexão ao redefinir seu PIN.');
    } finally {
      setBuscandoCliente(false);
    }
  }

  async function handleEntrarComPin(e: React.FormEvent) {
    e.preventDefault();
    if (pinInput.length !== 4) {
      setErroCliente('Digite os 4 números do seu PIN.');
      return;
    }

    setBuscandoCliente(true);
    setErroCliente(null);

    try {
      const res = await fetch('/api/cliente/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          acao: 'entrar_pin',
          telefone: telefonePendente,
          pin: pinInput,
        }),
      });
      const json = await res.json();

      if (!res.ok) {
        setErroCliente(json.error || 'PIN incorreto.');
        setPinInput('');
        return;
      }


      await carregarDadosFamiliaAutenticada(telefonePendente);
      setPinInput('');
    } catch {
      setErroCliente('Erro de conexão ao validar seu PIN.');
    } finally {
      setBuscandoCliente(false);
    }
  }

  async function enviarCodigoPrimeiroAcesso() {
    setEnviandoCodigoOtp(true);
    setErroCliente(null);
    setAvisoOtp(null);
    try {
      const res = await fetch('/api/cliente/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ acao: 'enviar_codigo_primeiro_acesso', telefone: telefonePendente }),
      });
      const dados = await res.json();
      if (!res.ok) {
        setErroCliente(dados.erro || dados.error || 'Não foi possível enviar o código.');
        setCooldownOtpSegundos(Number(dados.aguardarSegundos || 0));
        return;
      }
      setAvisoOtp('Código enviado para o seu WhatsApp.');
      setCooldownOtpSegundos(Number(dados.cooldownSegundos || 60));
    } catch {
      setErroCliente('Falha de conexão ao enviar o código.');
    } finally {
      setEnviandoCodigoOtp(false);
    }
  }

  async function handleCriarPinPrimeiroAcesso(e: React.FormEvent, confirmado = false) {
    e.preventDefault();
    if (pinInput.length !== 4 || confirmarPinInput.length !== 4) {
      setErroCliente('O PIN deve ter exatamente 4 números.');
      return;
    }
    if (pinInput !== confirmarPinInput) {
      setErroCliente('Os dois PINs digitados não são iguais.');
      return;
    }

    if (!confirmado) {
      setConfirmacaoNome(() => () => handleCriarPinPrimeiroAcesso(e, true));
      return;
    }

    setBuscandoCliente(true);
    setErroCliente(null);

    try {
      const res = await fetch('/api/cliente/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          acao: 'criar_pin',
          responsavelNome: responsavelInput.trim(),
          telefone: telefonePendente,
          codigoVerificacao: codigoOtpInput,
          pin: pinInput,
          confirmarPin: confirmarPinInput,
        }),
      });
      const json = await res.json();

      if (!res.ok) {
        setErroCliente(json.error || 'Não foi possível criar o PIN.');
        return;
      }


      await carregarDadosFamiliaAutenticada(telefonePendente);
      setPinInput('');
      setConfirmarPinInput('');
    } catch {
      setErroCliente('Erro de conexão ao salvar seu PIN.');
    } finally {
      setBuscandoCliente(false);
    }
  }

  async function concluirCadastroNoServidor(codigoVerificacao?: string) {
    const nomeResp = responsavelInput.trim();
    const nomeAl = novoAlunoNome.trim();

    setBuscandoCliente(true);
    setErroCliente(null);

    try {
      const resConta = await fetch('/api/cliente/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          acao: 'cadastrar_conta',
          telefone: telefonePendente,
          responsavelNome: nomeResp,
          nomeAluno: nomeAl,
          colegioOpcao,
          colegioOutroNome,
          serie: serieAluno,
          pin: pinInput,
          confirmarPin: confirmarPinInput,
          codigoVerificacao: codigoVerificacao || '',
        }),
      });
      const jsonConta = await resConta.json();

      if (!resConta.ok) {
        if (resConta.status === 409 && jsonConta.status) {
          setPinInput('');
          setConfirmarPinInput('');
          setEtapaLogin(jsonConta.status);
        } else if (jsonConta.exigeCodigoVerificacao) {
          setExigeVerificacaoCadastro(true);
          setEtapaLogin('confirmar_codigo_cadastro');
        }
        setErroCliente(jsonConta.error || 'Não foi possível salvar o cadastro.');
        return;
      }


      setNovoAlunoNome('');
      setColegioOutroNome('');
      setPinInput('');
      setConfirmarPinInput('');
      setCodigoOtpInput('');
      setAvisoOtp(null);

      await carregarDadosFamiliaAutenticada(telefonePendente);
    } catch {
      setErroCliente('Erro de rede ao concluir cadastro.');
    } finally {
      setBuscandoCliente(false);
    }
  }

  async function solicitarCodigoParaCadastro(irParaEtapaCodigo: boolean) {
    setEnviandoCodigoOtp(true);
    setErroCliente(null);
    setAvisoOtp(null);

    try {
      const res = await fetch('/api/cliente/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          acao: 'enviar_codigo_cadastro',
          telefone: telefonePendente,
          responsavelNome: responsavelInput.trim(),
        }),
      });
      const json = await res.json();

      if (!res.ok) {
        if (json.aguardarSegundos) {
          setCooldownOtpSegundos(Number(json.aguardarSegundos));
          if (irParaEtapaCodigo) {
            setEtapaLogin('confirmar_codigo_cadastro');
          }
        }
        setErroCliente(
          json.error || 'Não foi possível enviar o código no WhatsApp.'
        );
        return;
      }

      if (json.verificacaoDispensada) {
        await concluirCadastroNoServidor();
        return;
      }

      setCodigoOtpInput('');
      setCooldownOtpSegundos(Number(json.cooldownSegundos || 60));
      setAvisoOtp(
        `Código de 4 dígitos enviado para ${formatarTelefone(telefonePendente)}. Válido por ${json.expiraMinutos || 10} minutos.`
      );
      if (irParaEtapaCodigo) {
        setEtapaLogin('confirmar_codigo_cadastro');
      }
    } catch {
      setErroCliente('Falha de conexão ao enviar o código de verificação.');
    } finally {
      setEnviandoCodigoOtp(false);
    }
  }

  async function handleFinalizarNovoCadastro(e: React.FormEvent, confirmado = false) {
    e.preventDefault();
    const nomeResp = responsavelInput.trim();
    const nomeAl = novoAlunoNome.trim();

    if (nomeResp.length < 2) {
      setErroCliente('Informe o nome completo do responsável.');
      return;
    }
    if (nomeAl.length < 2) {
      setErroCliente('Informe o nome completo do aluno(a).');
      return;
    }
    if (colegioOpcao === 'outros' && colegioOutroNome.trim().length < 2) {
      setErroCliente('Informe o nome do colégio do aluno.');
      return;
    }
    if (pinInput.length !== 4 || confirmarPinInput.length !== 4) {
      setErroCliente('Defina e confirme um PIN de 4 números.');
      return;
    }
    if (pinInput !== confirmarPinInput) {
      setErroCliente('Os dois PINs digitados não conferem.');
      return;
    }

    if (!confirmado) {
      setConfirmacaoNome(() => () => handleFinalizarNovoCadastro(e, true));
      return;
    }

    if (exigeVerificacaoCadastro) {
      await solicitarCodigoParaCadastro(true);
      return;
    }

    await concluirCadastroNoServidor();
  }

  async function handleConfirmarCodigoCadastro(e: React.FormEvent) {
    e.preventDefault();
    if (codigoOtpInput.length !== 4) {
      setErroCliente('Digite o código de 4 dígitos enviado no seu WhatsApp.');
      return;
    }
    await concluirCadastroNoServidor(codigoOtpInput);
  }

  async function handleSairConta() {
    await desligarPushAluno().catch(() => {});
    await fetch('/api/cliente/sessao', { method: 'DELETE' });
    setTelefoneConfirmado('');
    setAbaPortal('inicio');
    setFeedbackAlvo(null);
    setAgendaAluno(0);
    setAgendaSoDia(false);
    setHistoricoAgenda([]);
    setEmailPerfil('');
    setConfirmarSaida(false);
    setResponsavelConfirmado('');
    setResponsavelInput('');
    setTelefonePendente('');
    setEtapaLogin('telefone');
    setPinInput('');
    setConfirmarPinInput('');
    setRemarcarId(null);
    setAvisoVinculo(null);
    setFichasPendentes([]);
    setFichasSelecionadas([]);
    setErroVinculo('');
    setAlunos([]);
    setProximasAulas([]);
    setAlunoSelecionadoId(0);
    setAlunoEditandoId(null);
    setExibirFormNovoAluno(false);
    setComprovante(null);
    setSelecaoSlot(null);
    setAvisoProximasAulas(null);
  }


  async function handleCadastrarAluno(e: React.FormEvent, confirmado = false) {
    e.preventDefault();
    if (!alunoEditandoId && !confirmado) {
      setConfirmacaoNome(() => () => handleCadastrarAluno(e, true));
      return;
    }
    setSalvandoAluno(true);
    setErroFormAluno(null);

    try {
      const res = await fetch('/api/cliente', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          acao: alunoEditandoId ? 'editarAluno' : 'cadastrarAluno',
          alunoId: alunoEditandoId,
          telefone: telefoneConfirmado,
          responsavelNome: responsavelConfirmado,
          nomeAluno: alunoEditandoId ? undefined : novoAlunoNome,
          colegioOpcao,
          colegioOutroNome,
          serie: serieAluno,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        setErroFormAluno(json.error || 'Erro ao salvar aluno.');
        return;
      }

      const listaAtualizada: AlunoCadastrado[] = json.alunos || [];
      setAlunos(listaAtualizada);
      const idAtivo =
          json.alunoCriado?.id || alunoEditandoId || alunoSelecionadoId;
      if (idAtivo) {
        setAlunoSelecionadoId(idAtivo);
      }
      const alunoAtualizado = listaAtualizada.find((a) => a.id === idAtivo);
      if (alunoAtualizado) {
        setMateriaFiltro('todas');
        await atualizarDisponibilidade(
            unidadeId,
            dataSelecionada,
            'todas',
            alunoAtualizado.serie
        );
      }
      setNovoAlunoNome('');
      setColegioOutroNome('');
      setAlunoEditandoId(null);
      setExibirFormNovoAluno(false);
    } catch {
      setErroFormAluno('Erro de rede ao salvar aluno.');
    } finally {
      setSalvandoAluno(false);
    }
  }

  const alunoAtivo = alunos.find((a) => a.id === alunoSelecionadoId) || null;

  const [confirmandoAula, setConfirmandoAula] = useState<number | null>(null);
  const confirmacaoEmCurso = useRef(false);

  async function confirmarPelaAgenda(aula: ProximaAula) {
    if (confirmacaoEmCurso.current) return;
    confirmacaoEmCurso.current = true;
    setConfirmandoAula(aula.id);
    setAvisoProximasAulas(null);
    try {
      const resposta = await fetch('/api/cliente/confirmar-aula', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: aula.id }),
      });
      const dados = await resposta.json();
      if (resposta.ok) {
        setProximasAulas((itens) => itens.map((item) => item.id === aula.id ? { ...item, status: 'confirmado' } : item));
        setAvisoProximasAulas({ tipo: 'sucesso', texto: 'Aula confirmada.' });
      } else {
        setAvisoProximasAulas({ tipo: 'erro', texto: dados.error || 'Não foi possível confirmar a aula.' });
      }
      await atualizarProximasAulas(telefoneConfirmado);
    } catch {
      setAvisoProximasAulas({ tipo: 'erro', texto: 'Não foi possível atualizar a Agenda. Confira a aula antes de tentar novamente.' });
    } finally {
      confirmacaoEmCurso.current = false;
      setConfirmandoAula(null);
    }
  }

  async function handleCancelarProximaAula(aula: ProximaAula) {
    setCancelandoAulaId(aula.id);
    setAvisoProximasAulas(null);

    try {
      const res = await fetch('/api/cliente', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          acao: 'cancelarAgendamento',
          agendamentoId: aula.id,
          versaoWhatsApp: aula.versao_whatsapp,
          aceitarCobranca: !aula.pode_cancelar,
          telefone: telefoneConfirmado,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        if (Array.isArray(json.proximasAulas)) setProximasAulas(json.proximasAulas);
        setConfirmandoCancelamentoId(null);
        setAvisoProximasAulas({
          tipo: 'erro',
          texto: json.error || 'Não foi possível cancelar a aula.',
        });
        return;
      }

      setProximasAulas(json.proximasAulas || []);
      setConfirmandoCancelamentoId(null);
      setAvisoProximasAulas({
        tipo: 'sucesso',
        texto:
            json.status === 'desmarcado_com_cobranca' ? 'Aula cancelada com cobrança.' : 'Aula cancelada sem cobrança.',
      });

      if (sistemaAberto && dataSelecionada) {
        await atualizarDisponibilidade(
            unidadeId,
            dataSelecionada,
            materiaFiltro,
            alunoAtivo?.serie
        );
      }
    } catch {
      setAvisoProximasAulas({
        tipo: 'erro',
        texto: 'Erro de conexão ao cancelar o agendamento.',
      });
    } finally {
      setCancelandoAulaId(null);
    }
  }

  function iniciarRemarcacao(aula: ProximaAula) {
    const aluno = alunos.find((item) => item.id === aula.aluno_id);
    if (!aluno) return;
    handleSelecionarAluno(aluno);
    setRemarcarId(aula.id);
    navegarPortal('inicio');
    requestAnimationFrame(() => document.getElementById('grade-portal')?.scrollIntoView({ block: 'start' }));
  }

  function handleSelecionarAluno(al: AlunoCadastrado) {
    setRemarcarId(null);
    setAlunoSelecionadoId(al.id);
    setExibirFormNovoAluno(false);
    setAlunoEditandoId(null);
    setSelecaoSlot(null);
    setMateriaFiltro('todas');
    void atualizarDisponibilidade(
        unidadeId,
        dataSelecionada,
        'todas',
        al.serie
    );
  }

  function handleTrocarUnidade(novoId: number) {
    setUnidadeId(novoId);
    setMateriaFiltro('todas');
    setSelecaoSlot(null);
    void atualizarDisponibilidade(
        novoId,
        dataSelecionada,
        'todas',
        alunoAtivo?.serie
    );
  }

  function handleTrocarData(novaData: string) {
    setDataSelecionada(novaData);
    setSelecaoSlot(null);
    void atualizarDisponibilidade(
        unidadeId,
        novaData,
        materiaFiltro,
        alunoAtivo?.serie
    );
  }

  function handleTrocarMateria(novaMateria: string) {
    setMateriaFiltro(novaMateria);
    setSelecaoSlot(null);
    void atualizarDisponibilidade(
        unidadeId,
        dataSelecionada,
        novaMateria,
        alunoAtivo?.serie
    );
  }

  const [modalidade, setModalidade] = useState<'presencial' | 'online'>('presencial');
  const [whatsappAluno, setWhatsappAluno] = useState('');
  const onlineDireto = unidades.find((u) => u.id === unidadeId)?.nome.trim().toLowerCase() === 'online';
  const aulaOnline = onlineDireto || modalidade === 'online';

  const [bloqueioAgenda, setBloqueioAgenda] = useState<CodigoBloqueio | null>(null);
  const [checandoHorario, setChecandoHorario] = useState(false);
  const [erroHorario, setErroHorario] = useState('');
  const consultaHorario = useRef(false);
  const envioHorario = useRef(false);
  const selecaoAtual = useRef('');
  selecaoAtual.current = JSON.stringify([abaPortal, unidadeId, dataSelecionada, materiaFiltro, alunoAtivo?.id, telefoneConfirmado, remarcarId]);

  function mostrarBloqueio(codigo: unknown) {
    if (codigo !== 'SALDO_INSUFICIENTE' && codigo !== 'CONFIRMACAO_PENDENTE') return false;
    setSelecaoSlot(null);
    setBloqueioAgenda(codigo);
    return true;
  }

  async function abrirModalAgendamento(prof: ProfessorDisponivel, slot: SlotAula) {
    if (!alunoAtivo || consultaHorario.current || envioHorario.current) return;
    const contexto = selecaoAtual.current;
    consultaHorario.current = true;
    setChecandoHorario(true);
    setErroHorario('');
    try {
      const minutos = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5));
      const params = new URLSearchParams({
        aluno: String(alunoAtivo.id), duracao: String(minutos(slot.fim) - minutos(slot.inicio)),
        remarcacao: String(remarcarId ?? 0), data: dataSelecionada,
      });
      const resposta = await fetch('/api/agendar?' + params, { cache: 'no-store' });
      const dados = await resposta.json();
      if (contexto !== selecaoAtual.current) return;
      if (!resposta.ok) {
        if (!mostrarBloqueio(dados.codigo)) setErroHorario(dados.error || 'Não foi possível verificar o horário.');
        return;
      }
    } catch {
      if (contexto === selecaoAtual.current) setErroHorario('Não foi possível verificar o horário. Tente novamente.');
      return;
    } finally {
      consultaHorario.current = false;
      setChecandoHorario(false);
    }
    setModalidade(prof.presencial === false ? 'online' : 'presencial');
    setWhatsappAluno('');
    setSelecaoSlot({ professor: prof, slot });
    const matInicial =
        materiaFiltro !== 'todas'
            ? materiaFiltro
            : prof.materias[0] || 'Reforço Escolar';
    setMateriaAula(matInicial);
    setErroModal(null);
  }

  async function handleConfirmarAgendamento(e: React.FormEvent) {
    e.preventDefault();
    if (!selecaoSlot || !alunoAtivo || envioHorario.current) return;
    envioHorario.current = true;

    setEnviandoAgendamento(true);
    setErroModal(null);

    try {
      const res = await fetch('/api/agendar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          unidadeId,
          modalidade: aulaOnline ? 'online' : 'presencial',
          whatsappAluno: aulaOnline ? whatsappAluno : undefined,
          remarcarId,
          professorId: selecaoSlot.professor.id,
          alunoId: alunoAtivo.id,
          materia: materiaAula,
          data: dataSelecionada,
          horaInicio: selecaoSlot.slot.inicio,
          alunoNome: alunoAtivo.nome_aluno,
          alunoTelefone: telefoneConfirmado,
          responsavelNome: responsavelConfirmado,
          colegioNome: alunoAtivo.colegio_nome,
          serie: alunoAtivo.serie,
          observacoes,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        if (mostrarBloqueio(json.codigo)) return;
        if (res.status === 401) {
          await handleSairConta();
        }
        setErroModal(json.error || 'Não foi possível concluir o agendamento.');
        return;
      }

      window.dispatchEvent(new Event(eventoNotificacoesPortal));
      setRemarcarId(null);
      setComprovante({
        ...json.agendamento,
        modalidade: aulaOnline ? 'online' : 'presencial',
        respostaWhatsAppEnviada: json.respostaWhatsAppEnviada,
      });
      setSelecaoSlot(null);
      setObservacoes('');
      await Promise.all([
        atualizarDisponibilidade(
            unidadeId,
            dataSelecionada,
            materiaFiltro,
            alunoAtivo.serie
        ),
        atualizarProximasAulas(telefoneConfirmado),
      ]);
    } catch {
      setErroModal('Falha de rede ao enviar agendamento.');
    } finally {
      envioHorario.current = false;
      setEnviandoAgendamento(false);
    }
  }

  const escuro = tema === 'escuro';
  const dialogoNome = confirmacaoNome && <ConfirmacaoNomePortal escuro={escuro}
    voltar={() => setConfirmacaoNome(null)} confirmar={() => {
      setConfirmacaoNome(null);
      void confirmacaoNome();
    }} />;

  const clsBg = escuro
      ? 'bg-[#0B0F19] text-slate-100'
      : 'bg-[#f8fafc] text-slate-900';
  const clsCard = 'r4-painel shadow-xs';
  const clsSubCard = escuro
      ? 'bg-[#1e293b] border-[#334155]'
      : 'bg-slate-50 border-slate-200/80';
  const clsInput = escuro
      ? 'bg-slate-800 border-slate-700 text-slate-100 placeholder:text-slate-400 focus:border-[#0284c7]'
      : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-[#0284c7]';
  const clsTitulo = 'r4-texto';
  const clsSubtexto = escuro ? 'text-slate-300' : 'text-slate-600';

  const unidadeAtual = unidades.find((u) => u.id === unidadeId);
  const professoresExibidos = professores.filter(
      (p) =>
          !buscaProfessor.trim() ||
          p.nome.toLowerCase().includes(buscaProfessor.trim().toLowerCase())
  );

  const aulaDoFiltro = (aula: ProximaAula) => {
    if (alunos.length <= 1 || !agendaAluno || !alunos.some((aluno) => aluno.id === agendaAluno)) return true;
    if (aula.aluno_id != null) return Number(aula.aluno_id) === agendaAluno;
    return alunos.find((aluno) => aluno.id === agendaAluno)?.nome_aluno.trim().toLowerCase() === aula.aluno_nome.trim().toLowerCase();
  };
  const aulasCalendario = [...proximasAulas, ...historicoAgenda].filter(aulaDoFiltro);
  const aulasAgenda = agendaSoDia ? aulasCalendario.filter((aula) => aula.data === agendaDia)
      : proximasAulas.filter(aulaDoFiltro);


  const todosFilhos = alunos.length > 1 && !alunos.some((aluno) => aluno.id === agendaAluno);

  const regrasPortal = (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              <div className="rounded-xl bg-[#0284c7]/15 border border-[#0284c7]/35 px-4 py-3 text-xs space-y-1" data-aviso-portal="horario">
                <p className="font-bold uppercase tracking-wide text-[11px]">
                  {textos.aviso_proxima_semana_titulo}
                </p>
                <p>{textos.aviso_proxima_semana_texto}</p>
              </div>

              <div className="rounded-xl bg-[#BE1E23]/15 border border-[#BE1E23]/45 px-4 py-3 text-xs space-y-1" data-aviso-portal="cancelamento">
                <p className="font-bold uppercase tracking-wide text-[11px] flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  {textos.aviso_cancelamento_titulo}
                </p>
                <p>{textos.aviso_cancelamento_texto}</p>
              </div>
            </div>
  );

  if (inicializandoPortal) return <main className={escuro ? 'bg-[#0B0F19] min-h-dvh' : 'bg-white min-h-dvh'}>
    <ModuleLoadingState title="Carregando Portal do Aluno..." dark={escuro} />
  </main>;

  if (!telefoneConfirmado) {
    const destaqueAcesso = escuro ? 'text-[#38BDF8]' : 'text-sky-800';
    const bordaAcesso = escuro ? 'border-slate-700' : 'border-slate-200';
    const superficieAcesso = escuro ? 'border-slate-700 bg-[#151E32]' : 'border-slate-200 bg-[#F8FAFC]';
    const campoAcesso = `min-h-11 transition-all duration-150 ease-out focus:border-sky-500 focus:ring-2 focus:ring-sky-500/30 ${
        escuro ? 'border-slate-600 bg-[#151E32] text-slate-100 placeholder:text-slate-400 [color-scheme:dark]' : 'border-slate-300 bg-[#F8FAFC] text-slate-900 placeholder:text-slate-500'
    }`;
    const interacaoAcesso = 'enabled:cursor-pointer transition-all duration-150 ease-out motion-safe:enabled:active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 disabled:opacity-50';
    const acaoAcesso = `min-h-11 px-3 text-sm font-semibold enabled:hover:brightness-110 enabled:hover:shadow-md ${interacaoAcesso} ${
        escuro ? 'bg-[#38BDF8] text-[#0B0F19]' : 'bg-sky-700 text-white'
    }`;
    const erroAcesso = `rounded-xl border px-3.5 py-2.5 text-sm ${escuro ? 'border-red-400/30 bg-red-400/10 text-red-300' : 'border-red-200 bg-red-50 text-red-800'}`;
    const avisoAcesso = `rounded-xl border px-3.5 py-2.5 text-sm ${escuro ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`;
    const rotuloTema = escuro ? 'Ativar tema claro' : 'Ativar tema escuro';

    return (
        <main data-tema={tema} style={variaveisCoresR4(paleta[tema])}
            className={`relative isolate grid min-h-[100dvh] place-items-center px-4 pb-10 pt-20 transition-colors duration-200 ease-in-out sm:px-6 ${escuro ? 'bg-[#0B0F19] text-slate-100' : 'bg-white text-[#10233B]'}`}>
          {dialogoNome}
          <InstalacaoPwaR4 app="portal" />
          <div aria-hidden="true"
               className={`pointer-events-none absolute inset-0 -z-10 bg-repeat transition-opacity duration-200 ${escuro ? 'opacity-[0.05]' : 'opacity-[0.06]'}`}
               style={{ backgroundImage: padraoEscolarR4[tema] }} />
          <button type="button" onClick={alternarTema} aria-label={rotuloTema} title={rotuloTema}
              className={`absolute right-4 top-[max(1rem,env(safe-area-inset-top))] grid size-11 place-items-center rounded-xl sm:right-6 ${interacaoAcesso} ${destaqueAcesso} ${escuro ? 'hover:bg-[#151E32]' : 'hover:bg-sky-50'}`}>
            {escuro ? <Sun aria-hidden="true" className="size-5" /> : <Moon aria-hidden="true" className="size-5" />}
          </button>

          <div className="w-full max-w-md">
            <header className="mb-7 flex flex-col items-center gap-3 text-center">
              <Image src="/logo-r4-natal.png" alt="R4" width={88} height={100} className="h-20 w-auto object-contain" loading="eager" unoptimized />
              <h1 className="font-serif text-4xl font-semibold tracking-tight">Portal do Aluno</h1>
            </header>
            <section aria-label="Acesso ao Portal do Aluno" className={`space-y-4 rounded-2xl border p-5 shadow-xl transition-colors duration-200 sm:p-6 ${bordaAcesso} ${escuro ? 'bg-[#151E32] shadow-black/20' : 'bg-white shadow-slate-900/5'}`}>
                {etapaLogin === 'telefone' && (
                    <>
                      <div className="space-y-1">
                  <span className={`inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider ${destaqueAcesso}`}>
                    <Lock className="w-3.5 h-3.5" />{' ' + textoR4("Acesso Exclusivo R4 Ensina")}</span>
                        <h2 className="text-xl font-bold">{iniciandoCadastro ? 'Criar conta' : textoR4("Informe seu WhatsApp")}</h2>
                        <p className={`text-sm ${clsSubtexto}`}>{textoR4("Digite o número cadastrado com DDD. Sua sessão ficará lembrada neste dispositivo por 30 dias.")}</p>
                      </div>

                      <form onSubmit={handleVerificarTelefone} className="space-y-4">
                        <div>
                          <label htmlFor="portal-telefone"
                              className={`block text-xs font-medium mb-1.5 ${clsSubtexto}`}
                          >{textoR4("Número do WhatsApp com DDD *")}</label>
                          <div className="relative">
                            <Phone aria-hidden="true" className={`pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 ${destaqueAcesso}`} />
                          <input
                              id="portal-telefone"
                              type="tel"
                              autoComplete="tel-national"
                              required
                              value={telefoneInput}
                              onChange={(e) =>
                                  setTelefoneInput(formatarTelefone(e.target.value))
                              }
                              placeholder="(71) 99999-9999"
                              className={`w-full rounded-xl border pl-11 pr-4 py-3 text-base focus:outline-none ${campoAcesso}`}
                          />
                          </div>
                        </div>

                        {erroCliente && (
                            <div role="alert" className={erroAcesso}>
                              {erroCliente}
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={buscandoCliente}
                            className={`w-full py-3 rounded-xl ${acaoAcesso}`}
                        >
                          {buscandoCliente ? textoR4("Verificando...") : iniciandoCadastro ? 'Continuar cadastro' : textoR4("Continuar")}
                        </button>
                      </form>
                      <div className={`border-t pt-4 text-center text-sm ${bordaAcesso}`}>
                        <button
                            type="button"
                            disabled={buscandoCliente}
                            onClick={() => {
                              setIniciandoCadastro((atual) => !atual);
                              setErroCliente(null);
                            }}
                            className={`min-h-11 rounded-lg px-3 font-semibold hover:underline ${destaqueAcesso} ${interacaoAcesso}`}
                        >
                          {iniciandoCadastro ? 'Já tenho conta' : 'Ainda não tem acesso? Cadastre-se'}
                        </button>
                      </div>
                    </>
                )}

                {etapaLogin === 'exige_pin' && (
                    <>
                      <div className="space-y-1">
                  <span className={`inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider ${destaqueAcesso}`}>
                    <KeyRound className="w-3.5 h-3.5" />{' ' + textoR4("Verificação de Segurança")}</span>
                        <h2 className="text-xl font-bold">{textoR4("Digite seu PIN de 4 dígitos")}</h2>
                        <p className={`text-sm ${clsSubtexto}`}>{textoR4("Número:")}{' '}
                          <strong className={clsTitulo}>
                            {formatarTelefone(telefonePendente)}
                          </strong>
                        </p>
                      </div>

                      <form onSubmit={handleEntrarComPin} className="space-y-4">
                        <div>
                          <label htmlFor="portal-acesso-1"
                              className={`block text-xs font-medium mb-1.5 ${clsSubtexto}`}
                          >{textoR4("PIN de Acesso (4 números) *")}</label>
                          <input id="portal-acesso-1"
                              type="password"
                              inputMode="numeric"
                              pattern="\d{4}"
                              maxLength={4}
                              required
                              autoFocus
                              value={pinInput}
                              onChange={(e) =>
                                  setPinInput(
                                      e.target.value.replace(/\D/g, '').slice(0, 4)
                                  )
                              }
                              placeholder="••••"
                              className={`w-full rounded-xl border px-4 py-3.5 text-center text-2xl font-bold tracking-[0.6em] focus:outline-none ${campoAcesso}`}
                          />
                        </div>

                        {erroCliente && (
                            <div role="alert" className={erroAcesso}>
                              {erroCliente}
                            </div>
                        )}

                        <div className="flex items-center gap-2.5">
                          <button
                              type="button"
                              onClick={() => {
                                setIniciandoCadastro(false);
                                setEtapaLogin('telefone');
                                setErroCliente(null);
                                setPinInput('');
                              }}
                              className={`px-4 py-3 rounded-xl border text-sm font-semibold ${interacaoAcesso} ${superficieAcesso} ${clsSubtexto}`}
                          >{textoR4("Voltar")}</button>
                          <button
                              type="submit"
                              disabled={buscandoCliente || pinInput.length < 4}
                              className={`flex-1 py-3 rounded-xl ${acaoAcesso}`}
                          >
                            {buscandoCliente ? textoR4("Validando...") : textoR4("Entrar na Agenda")}
                          </button>
                        </div>

                        <div className="pt-1 text-center">
                          <button
                              type="button"
                              disabled={enviandoCodigoOtp || buscandoCliente}
                              onClick={() => void handleSolicitarRecuperacaoPin()}
                              className={`text-xs font-semibold ${destaqueAcesso} hover:underline ${interacaoAcesso}`}
                          >
                            {enviandoCodigoOtp
                                ? textoR4("Enviando código no WhatsApp...")
                                : textoR4("Esqueci meu PIN (enviar código no WhatsApp)")}
                          </button>
                        </div>
                      </form>
                    </>
                )}

                {etapaLogin === 'recuperar_pin' && (
                    <>
                      <div className="space-y-1">
                  <span className={`inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider ${destaqueAcesso}`}>
                    <KeyRound className="w-3.5 h-3.5" />{' ' + textoR4("Recuperação via WhatsApp")}</span>
                        <h2 className="text-xl font-bold">{textoR4("Redefinir seu PIN")}</h2>
                        <p className={`text-xs ${clsSubtexto}`}>{textoR4("WhatsApp:")}{' '}
                          <strong className={clsTitulo}>
                            {formatarTelefone(telefonePendente)}
                          </strong>
                        </p>
                      </div>

                      {avisoOtp && (
                          <div role="status" className={avisoAcesso}>
                            {avisoOtp}
                          </div>
                      )}

                      <form
                          onSubmit={handleConfirmarRecuperacaoPin}
                          className="space-y-4"
                      >
                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <label
                                className={`text-xs font-medium ${clsSubtexto}`}
                            >{textoR4("Código de 4 dígitos (WhatsApp) *")}</label>
                            <button
                                type="button"
                                disabled={
                                    enviandoCodigoOtp || cooldownOtpSegundos > 0
                                }
                                onClick={() => void handleSolicitarRecuperacaoPin()}
                                className={`text-[11px] font-semibold ${destaqueAcesso} hover:underline ${interacaoAcesso}`}
                            >
                              {enviandoCodigoOtp
                                  ? textoR4("Reenviando...")
                                  : cooldownOtpSegundos > 0
                                      ? `Reenviar em ${cooldownOtpSegundos}s`
                                      : textoR4("Reenviar código")}
                            </button>
                          </div>
                          <input
                              type="text"
                              inputMode="numeric"
                              pattern="\d{4}"
                              maxLength={4}
                              required
                              autoFocus
                              value={codigoOtpInput}
                              onChange={(e) =>
                                  setCodigoOtpInput(
                                      e.target.value.replace(/\D/g, '').slice(0, 4)
                                  )
                              }
                              placeholder="0000"
                              className={`w-full rounded-xl border px-4 py-3 text-center text-2xl font-bold tracking-[0.6em] focus:outline-none ${campoAcesso}`}
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label
                                className={`block text-xs font-medium mb-1.5 ${clsSubtexto}`}
                            >{textoR4("Novo PIN (4 dígitos) *")}</label>
                            <input
                                type="password"
                                inputMode="numeric"
                                pattern="\d{4}"
                                maxLength={4}
                                required
                                value={pinInput}
                                onChange={(e) =>
                                    setPinInput(
                                        e.target.value.replace(/\D/g, '').slice(0, 4)
                                    )
                                }
                                placeholder="••••"
                                className={`w-full rounded-xl border px-3 py-3 text-center text-xl font-bold tracking-[0.5em] focus:outline-none ${campoAcesso}`}
                            />
                          </div>

                          <div>
                            <label htmlFor="portal-acesso-2"
                                className={`block text-xs font-medium mb-1.5 ${clsSubtexto}`}
                            >{textoR4("Confirmar PIN *")}</label>
                            <input id="portal-acesso-2"
                                type="password"
                                inputMode="numeric"
                                pattern="\d{4}"
                                maxLength={4}
                                required
                                value={confirmarPinInput}
                                onChange={(e) =>
                                    setConfirmarPinInput(
                                        e.target.value.replace(/\D/g, '').slice(0, 4)
                                    )
                                }
                                placeholder="••••"
                                className={`w-full rounded-xl border px-3 py-3 text-center text-xl font-bold tracking-[0.5em] focus:outline-none ${campoAcesso}`}
                            />
                          </div>
                        </div>

                        {erroCliente && (
                            <div role="alert" className={erroAcesso}>
                              {erroCliente}
                            </div>
                        )}

                        <div className="flex items-center gap-2.5">
                          <button
                              type="button"
                              onClick={() => {
                                setEtapaLogin('exige_pin');
                                setErroCliente(null);
                                setAvisoOtp(null);
                                setPinInput('');
                                setConfirmarPinInput('');
                                setCodigoOtpInput('');
                              }}
                              className={`px-4 py-3 rounded-xl border text-sm font-semibold ${interacaoAcesso} ${superficieAcesso} ${clsSubtexto}`}
                          >{textoR4("Voltar")}</button>
                          <button
                              type="submit"
                              disabled={
                                  buscandoCliente ||
                                  codigoOtpInput.length < 4 ||
                                  pinInput.length < 4
                              }
                              className={`flex-1 py-3 rounded-xl ${acaoAcesso}`}
                          >
                            {buscandoCliente
                                ? textoR4("Salvando...")
                                : textoR4("Redefinir PIN e Entrar")}
                          </button>
                        </div>
                      </form>
                    </>
                )}

                {etapaLogin === 'criar_pin' && (
                    <>
                      <div className="space-y-1">
                  <span className={`inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider ${destaqueAcesso}`}>
                    <ShieldCheck className="w-3.5 h-3.5" />{' ' + textoR4("Primeiro Acesso Protegido")}</span>
                        <h2 className="text-xl font-bold">{textoR4("Crie seu PIN de 4 dígitos")}</h2>
                        <p className={`text-sm ${clsSubtexto}`}>{textoR4("Para proteger os agendamentos de")}{' '}
                          <strong className={clsTitulo}>
                            {formatarTelefone(telefonePendente)}
                          </strong>{textoR4(", escolha uma senha numérica de 4 dígitos que você lembre facilmente.")}</p>
                      </div>

                      <form
                          onSubmit={handleCriarPinPrimeiroAcesso}
                          className="space-y-4"
                      >
                        <div className="grid gap-2">
                          <label className="grid gap-1 text-sm">Seu nome como responsável
                            <input required minLength={2} maxLength={120} autoComplete="name"
                              value={responsavelInput} onChange={(e) => setResponsavelInput(e.target.value)}
                              className={`rounded-lg border px-3 py-2 ${campoAcesso}`} />
                          </label>
                          <p className="text-sm">Confirme seu WhatsApp para acessar os alunos cadastrados no R4.</p>
                          <button type="button" className={`rounded-xl px-3 py-2 ${acaoAcesso}`}
                            disabled={enviandoCodigoOtp || cooldownOtpSegundos > 0}
                            onClick={() => void enviarCodigoPrimeiroAcesso()}>
                            {enviandoCodigoOtp ? 'Enviando…' : cooldownOtpSegundos > 0
                              ? `Reenviar em ${cooldownOtpSegundos}s` : 'Enviar código pelo WhatsApp'}
                          </button>
                          {avisoOtp && <p role="status" className="text-sm">{avisoOtp}</p>}
                          <label className="grid gap-1 text-sm">Código recebido
                            <input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{4}"
                              maxLength={4} value={codigoOtpInput}
                              onChange={(e) => setCodigoOtpInput(e.target.value.replace(/[^0-9]/g, ''))}
                              className={`rounded-lg border px-3 py-2 ${campoAcesso}`} />
                          </label>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label
                                className={`block text-xs font-medium mb-1.5 ${clsSubtexto}`}
                            >{textoR4("Criar PIN (4 dígitos) *")}</label>
                            <input
                                type="password"
                                inputMode="numeric"
                                pattern="\d{4}"
                                maxLength={4}
                                required
                                autoFocus
                                value={pinInput}
                                onChange={(e) =>
                                    setPinInput(
                                        e.target.value.replace(/\D/g, '').slice(0, 4)
                                    )
                                }
                                placeholder="••••"
                                className={`w-full rounded-xl border px-3 py-3 text-center text-xl font-bold tracking-[0.5em] focus:outline-none ${campoAcesso}`}
                            />
                          </div>

                          <div>
                            <label htmlFor="portal-acesso-3"
                                className={`block text-xs font-medium mb-1.5 ${clsSubtexto}`}
                            >{textoR4("Confirmar PIN *")}</label>
                            <input id="portal-acesso-3"
                                type="password"
                                inputMode="numeric"
                                pattern="\d{4}"
                                maxLength={4}
                                required
                                value={confirmarPinInput}
                                onChange={(e) =>
                                    setConfirmarPinInput(
                                        e.target.value.replace(/\D/g, '').slice(0, 4)
                                    )
                                }
                                placeholder="••••"
                                className={`w-full rounded-xl border px-3 py-3 text-center text-xl font-bold tracking-[0.5em] focus:outline-none ${campoAcesso}`}
                            />
                          </div>
                        </div>

                        {erroCliente && (
                            <div role="alert" className={erroAcesso}>
                              {erroCliente}
                            </div>
                        )}

                        <div className="flex items-center gap-2.5">
                          <button
                              type="button"
                              onClick={() => {
                                setEtapaLogin('telefone');
                                setErroCliente(null);
                              }}
                              className={`px-4 py-3 rounded-xl border text-sm font-semibold ${interacaoAcesso} ${superficieAcesso} ${clsSubtexto}`}
                          >{textoR4("Voltar")}</button>
                          <button
                              type="submit"
                              disabled={buscandoCliente}
                              className={`flex-1 py-3 rounded-xl ${acaoAcesso}`}
                          >
                            {buscandoCliente ? textoR4("Salvando...") : textoR4("Salvar PIN e Entrar")}
                          </button>
                        </div>
                      </form>
                    </>
                )}

                {etapaLogin === 'novo_cadastro' && (
                    <>
                      <div className="space-y-1">
                  <span className={`inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider ${destaqueAcesso}`}>
                    <UserCheck className="w-3.5 h-3.5" />{' ' + textoR4("Primeiro Cadastro R4")}</span>
                        <h2 className="text-xl font-bold">{textoR4("Complete seus dados e crie seu PIN")}</h2>
                        <p className={`text-xs ${clsSubtexto}`}>{textoR4("WhatsApp:")}{' '}
                          <strong className={clsTitulo}>
                            {formatarTelefone(telefonePendente)}
                          </strong>
                        </p>
                      </div>

                      <form
                          onSubmit={handleFinalizarNovoCadastro}
                          className="space-y-3.5"
                      >
                        <div>
                          <label htmlFor="portal-acesso-4"
                              className={`block text-xs font-medium mb-1 ${clsSubtexto}`}
                          >{textoR4("Nome Completo do Responsável *")}</label>
                          <input id="portal-acesso-4"
                              type="text"
                              required
                              value={responsavelInput}
                              onChange={(e) => setResponsavelInput(e.target.value)}
                              placeholder={textoR4("Ex: Maria Silva")}
                              className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none ${campoAcesso}`}
                          />
                        </div>

                        <div>
                          <label htmlFor="portal-acesso-5"
                              className={`block text-xs font-medium mb-1 ${clsSubtexto}`}
                          >{textoR4("Nome Completo do Aluno(a) *")}</label>
                          <input id="portal-acesso-5"
                              type="text"
                              required
                              value={novoAlunoNome}
                              onChange={(e) => setNovoAlunoNome(e.target.value)}
                              placeholder={textoR4("Ex: Lucas Andrade")}
                              className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none ${campoAcesso}`}
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label htmlFor="portal-acesso-6"
                                className={`block text-xs font-medium mb-1 ${clsSubtexto}`}
                            >{textoR4("Colégio *")}</label>
                            <select id="portal-acesso-6"
                                required
                                value={colegioOpcao}
                                onChange={(e) => setColegioOpcao(e.target.value)}
                                className={`w-full rounded-xl border px-3 py-2.5 text-sm focus:outline-none ${campoAcesso}`}
                            >
                              {colegiosOficiais.map((col) => (
                                  <option key={col.id} value={String(col.id)}>
                                    {col.nome}
                                  </option>
                              ))}
                              <option value="outros">{textoR4("Outros (digitar)")}</option>
                            </select>
                          </div>

                          <div>
                            <label htmlFor="portal-acesso-7"
                                className={`block text-xs font-medium mb-1 ${clsSubtexto}`}
                            >{textoR4("Série / Ano *")}</label>
                            <select id="portal-acesso-7"
                                required
                                value={serieAluno}
                                onChange={(e) => setSerieAluno(e.target.value)}
                                className={`w-full rounded-xl border px-3 py-2.5 text-sm focus:outline-none ${campoAcesso}`}
                            >
                              {SERIES_ESCOLARES.map((s) => (
                                  <option key={s} value={s}>
                                    {s}
                                  </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        {colegioOpcao === 'outros' && (
                            <div>
                              <label htmlFor="portal-acesso-8" className="block text-xs font-medium text-inherit mb-1">{textoR4("Nome do Colégio *")}</label>
                              <input id="portal-acesso-8"
                                  type="text"
                                  required
                                  value={colegioOutroNome}
                                  onChange={(e) => setColegioOutroNome(e.target.value)}
                                  placeholder={textoR4("Ex: Colégio Antônio Vieira")}
                                  className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none ${campoAcesso}`}
                              />
                            </div>
                        )}

                        <div
                            className={`border rounded-xl p-3.5 space-y-2.5 ${superficieAcesso}`}
                        >
                          <p className={`text-xs font-semibold ${destaqueAcesso}`}>{textoR4("Crie um PIN de 4 números para proteger seus próximos acessos:")}</p>
                          <div className="grid grid-cols-2 gap-3">
                            <input
                                type="password"
                                inputMode="numeric"
                                pattern="\d{4}"
                                maxLength={4}
                                required
                                value={pinInput}
                                onChange={(e) =>
                                    setPinInput(
                                        e.target.value.replace(/\D/g, '').slice(0, 4)
                                    )
                                }
                                placeholder={textoR4("PIN (4 dígitos)")}
                                className={`w-full rounded-xl border px-3 py-2.5 text-center text-base font-bold tracking-widest focus:outline-none ${campoAcesso}`}
                            />
                            <input
                                type="password"
                                inputMode="numeric"
                                pattern="\d{4}"
                                maxLength={4}
                                required
                                value={confirmarPinInput}
                                onChange={(e) =>
                                    setConfirmarPinInput(
                                        e.target.value.replace(/\D/g, '').slice(0, 4)
                                    )
                                }
                                placeholder={textoR4("Confirmar PIN")}
                                className={`w-full rounded-xl border px-3 py-2.5 text-center text-base font-bold tracking-widest focus:outline-none ${campoAcesso}`}
                            />
                          </div>
                        </div>

                        {erroCliente && (
                            <div role="alert" className={erroAcesso}>
                              {erroCliente}
                            </div>
                        )}

                        <div className="flex items-center gap-2.5">
                          <button
                              type="button"
                              onClick={() => {
                                setEtapaLogin('telefone');
                                setErroCliente(null);
                              }}
                              className={`px-4 py-3 rounded-xl border text-sm font-semibold ${interacaoAcesso} ${superficieAcesso} ${clsSubtexto}`}
                          >{textoR4("Voltar")}</button>
                          <button
                              type="submit"
                              disabled={buscandoCliente || enviandoCodigoOtp}
                              className={`flex-1 py-3 rounded-xl ${acaoAcesso}`}
                          >
                            {enviandoCodigoOtp
                                ? textoR4("Enviando código...")
                                : buscandoCliente
                                    ? textoR4("Finalizando...")
                                    : exigeVerificacaoCadastro
                                        ? textoR4("Confirmar WhatsApp com Código")
                                        : textoR4("Concluir Cadastro e Acessar")}
                          </button>
                        </div>
                      </form>
                    </>
                )}

                {etapaLogin === 'confirmar_codigo_cadastro' && (
                    <>
                      <div className="space-y-1">
                  <span className={`inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider ${destaqueAcesso}`}>
                    <ShieldCheck className="w-3.5 h-3.5" />{' ' + textoR4("Confirmação de WhatsApp")}</span>
                        <h2 className="text-xl font-bold">{textoR4("Digite o código de 4 dígitos")}</h2>
                        <p className={`text-xs ${clsSubtexto}`}>{textoR4("Enviamos um código para")}{' '}
                          <strong className={clsTitulo}>
                            {formatarTelefone(telefonePendente)}
                          </strong>{' '}{textoR4("para confirmar que este WhatsApp pertence a você.")}</p>
                      </div>

                      {avisoOtp && (
                          <div role="status" className={avisoAcesso}>
                            {avisoOtp}
                          </div>
                      )}

                      <form
                          onSubmit={handleConfirmarCodigoCadastro}
                          className="space-y-4"
                      >
                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <label
                                className={`text-xs font-medium ${clsSubtexto}`}
                            >{textoR4("Código de Verificação *")}</label>
                            <button
                                type="button"
                                disabled={
                                    enviandoCodigoOtp || cooldownOtpSegundos > 0
                                }
                                onClick={() =>
                                    void solicitarCodigoParaCadastro(false)
                                }
                                className={`text-[11px] font-semibold ${destaqueAcesso} hover:underline ${interacaoAcesso}`}
                            >
                              {enviandoCodigoOtp
                                  ? textoR4("Reenviando...")
                                  : cooldownOtpSegundos > 0
                                      ? `Reenviar em ${cooldownOtpSegundos}s`
                                      : textoR4("Reenviar código")}
                            </button>
                          </div>
                          <input
                              type="text"
                              inputMode="numeric"
                              pattern="\d{4}"
                              maxLength={4}
                              required
                              autoFocus
                              value={codigoOtpInput}
                              onChange={(e) =>
                                  setCodigoOtpInput(
                                      e.target.value.replace(/\D/g, '').slice(0, 4)
                                  )
                              }
                              placeholder="0000"
                              className={`w-full rounded-xl border px-4 py-3.5 text-center text-2xl font-bold tracking-[0.6em] focus:outline-none ${campoAcesso}`}
                          />
                        </div>

                        {erroCliente && (
                            <div role="alert" className={erroAcesso}>
                              {erroCliente}
                            </div>
                        )}

                        <div className="flex items-center gap-2.5">
                          <button
                              type="button"
                              onClick={() => {
                                setEtapaLogin('novo_cadastro');
                                setErroCliente(null);
                                setAvisoOtp(null);
                                setCodigoOtpInput('');
                              }}
                              className={`px-4 py-3 rounded-xl border text-sm font-semibold ${interacaoAcesso} ${superficieAcesso} ${clsSubtexto}`}
                          >{textoR4("Voltar")}</button>
                          <button
                              type="submit"
                              disabled={
                                  buscandoCliente || codigoOtpInput.length < 4
                              }
                              className={`flex-1 py-3 rounded-xl ${acaoAcesso}`}
                          >
                            {buscandoCliente
                                ? textoR4("Concluindo...")
                                : textoR4("Validar Código e Entrar")}
                          </button>
                        </div>
                      </form>
                    </>
                )}
            </section>

            <details className={`group mt-4 rounded-xl border px-4 py-2 transition-colors duration-200 ${superficieAcesso}`}>
              <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold">
                {textoR4("Ver regras de horário e cancelamento")}
                <span aria-hidden="true" className="text-lg motion-safe:transition-transform motion-safe:duration-200 duration-200 ease-out group-open:rotate-45">+</span>
              </summary>
              <div className="space-y-2 pb-2">
                <p className="text-sm font-semibold">{textos.titulo_principal}</p>
                <p className={`text-xs ${clsSubtexto}`}>{textos.subtitulo_principal}</p>
                <p className={`text-xs ${clsSubtexto}`}>{textos.horario_secretaria}</p>
                {regrasPortal}
              </div>
            </details>
          </div>
        </main>
    );
  }

  return (
      <main data-tema={tema} className={`r4-portal portal-editorial min-h-screen [--r4-portal-area-inferior:env(safe-area-inset-bottom,0px)] [@media(pointer:coarse)]:[--r4-portal-area-inferior:max(24px,env(safe-area-inset-bottom,0px))] transition-colors ${clsBg}`} style={variaveisCoresR4(paleta[escuro ? 'escuro' : 'claro'])}>
        {dialogoNome}
        <InstalacaoPwaR4 app="portal" />
        <header className="mx-auto grid max-w-5xl gap-3 px-4 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <h1 className="text-2xl font-bold">Olá, <span className={escuro ? 'text-[#38BDF8]' : 'text-[var(--editorial-accent)]'}>{responsavelConfirmado.trim().split(/\s+/)[0] || 'Responsável'}</span></h1>
            <button type="button" aria-haspopup="dialog" aria-expanded={seletorFilhosAberto}
                className={acaoPortal + ' flex min-w-0 items-center gap-1 rounded-full px-2.5 text-xs portal-aluno-pilula'}
                onClick={() => setSeletorFilhosAberto(true)}>
              <span aria-hidden="true" className="portal-aluno-avatar">{(alunoAtivo?.nome_aluno || "Alunos").trim().split(/\s+/).slice(0, 2).map((nome) => nome[0]).join("").toUpperCase()}</span><span className="truncate">{alunoAtivo?.nome_aluno || 'Alunos'}</span><ChevronDown size={14} className={`shrink-0 motion-safe:transition-transform ${seletorFilhosAberto ? "rotate-180" : ""}`} />
            </button>
            <div className="flex gap-2">
              <button type="button" className={acaoPortal} onClick={alternarTema} aria-label={escuro ? 'Tema claro' : 'Tema escuro'}>
                <IconeTemaPortal escuro={escuro} />
              </button>
              <PushAlunoPortal key={telefoneConfirmado} conta={telefoneConfirmado} preferencias={preferencias} escuro={escuro}
                mostrarControle={abaPortal === 'perfil' && perfilTela === 'avisos'}
                pushCredito={preferencias[preferenciaPushPix] ?? true}
                abrirFeedback={(id) => { setFeedbackAlvo(id); navegarPortal('feedbacks'); }} />
            </div>
          </div>
        </header>

        <div className="mx-auto max-w-5xl space-y-4 px-4 pt-4 pb-[calc(6rem_+_var(--r4-portal-area-inferior))] sm:px-6">
          {abaPortal === 'inicio' && (
              <RegrasInicio titulo={textoR4("Ver regras de horário e cancelamento")}>{regrasPortal}</RegrasInicio>
          )}

          {telefoneConfirmado && avisoVinculo && <p role="status" className={`rounded-xl border p-3 text-sm ${clsCard}`}>{avisoVinculo}</p>}
              <>
                {fichasPendentes.length > 0 && (
                  <section className={`rounded-2xl border p-5 space-y-3 ${clsCard}`}>
                    <h2 className="font-bold">Alunos encontrados neste WhatsApp</h2>
                    <p className="text-sm">Marque as fichas que deseja vincular à sua conta.</p>
                    {fichasPendentes.map((ficha) => (
                      <label key={ficha.id} className={`flex items-center gap-3 rounded-xl border px-3 py-2 ${clsInput}`}>
                        <input type="checkbox" checked={fichasSelecionadas.includes(ficha.id)} disabled={salvandoVinculo}
                          onChange={(e) => {
                            const marcado = e.target.checked;
                            setFichasSelecionadas((ids) => marcado ? [...ids, ficha.id] : ids.filter((id) => id !== ficha.id));
                          }} />
                        <span>
                          <strong className="block text-sm">{ficha.nome_aluno}</strong>
                          <span className="text-xs">{[ficha.colegio_nome?.trim(), ficha.serie?.trim()].filter(Boolean).join(' • ')}</span>
                        </span>
                      </label>
                    ))}
                    {erroVinculo && <p role="alert" className="text-sm text-rose-500">{erroVinculo}</p>}
                    <button type="button" className="r4-acao rounded-xl px-3 py-2 text-sm disabled:opacity-50"
                      disabled={salvandoVinculo || !fichasSelecionadas.length} onClick={() => void vincularFichasSelecionadas()}>
                      {salvandoVinculo ? 'Vinculando…' : 'Vincular selecionados'}
                    </button>
                  </section>
                )}
                {abaPortal === 'perfil' && <>
                  {perfilTela !== 'regras' && <motion.section initial={reduzirInicio ? false : { opacity: 0, y: 7 }} animate={{ opacity: 1, y: 0 }} transition={molaInicio} className={`relative isolate overflow-hidden rounded-3xl border px-5 pb-5 pt-12 text-center ${clsCard}`}>
                    <div aria-hidden="true" className="absolute inset-x-0 top-0 -z-10 h-28 rounded-b-[50%_32%] bg-[radial-gradient(ellipse_at_top_left,color-mix(in_srgb,var(--editorial-accent)_24%,transparent),transparent_78%),linear-gradient(120deg,var(--editorial-raised),var(--editorial-surface))]" />
                    <FotoEditavelPortal grande nome={responsavelConfirmado} foto={fotos.responsavel}
                      salvar={(foto) => salvarFoto('responsavel', foto)} />
                    <h2 className="mt-3 text-xl font-bold">{responsavelConfirmado}</h2>
                    <p className="mt-1 inline-flex rounded-full border border-[var(--editorial-line)] bg-[var(--editorial-raised)] px-3 py-1 text-sm tabular-nums">{formatarTelefone(telefoneConfirmado)}</p>
                  </motion.section>}
                  {perfilTela !== 'menu' && perfilTela !== 'regras' && <button type="button" className={acaoPortal} onClick={() => setPerfilTela('menu')}>‹ Voltar</button>}
                  {perfilTela === 'menu' && <OpcoesPerfilPortal escuro={escuro} opcoes={[
                    { titulo: 'Meus Dados', subtitulo: 'Informações do responsável', Icone: UserRound, acao: () => { setStatusPerfil(''); setPerfilTela('dados'); } },
                    { titulo: 'Alunos / Filhos Cadastrados', subtitulo: 'Fotos e dados dos alunos', Icone: Users, acao: () => setPerfilTela('filhos') },
                    { titulo: 'Notificações', subtitulo: 'Preferências de avisos', Icone: Bell, acao: () => setPerfilTela('avisos') },
                    { titulo: 'Regras e Suporte', subtitulo: 'Orientações e atendimento', Icone: CircleHelp, acao: () => setPerfilTela('regras') },
                    { titulo: 'Sair / Trocar Conta', subtitulo: 'Encerrar a sessão neste dispositivo', Icone: LogOut, sair: true, acao: () => { setStatusPerfil(''); setConfirmarSaida(true); } },
                  ]} />}
                  {perfilTela === 'dados' && <section className={`grid gap-3 rounded-2xl border p-4 ${clsCard}`}>
                    <NomeBloqueadoPortal nome={responsavelConfirmado} rotulo="Nome do responsável" classe={clsInput} />
                    <p className="text-sm">E-mail: {emailPerfil || 'Não informado'}</p>
                    <p className="text-xs">Para alterar os dados do responsável ou do aluno, fale com o atendimento.</p>
                  </section>}
                  <div id="controle-push-perfil" />
                  {perfilTela === 'avisos' && <section className={`grid gap-2 rounded-2xl border p-4 ${clsCard}`}>
                    <p className="text-xs">Escolha quais notificações push receber neste aparelho. Os avisos da coordenação continuam disponíveis ao abrir o portal.</p>
                    {['Lembrete 2h antes da aula', 'Confirmação de agendamento', 'Feedback do professor disponível', 'Aprovação de créditos Pix', 'Avisos da coordenação'].map((aviso) =>
                      <label key={aviso} className="flex min-h-11 items-center justify-between gap-2 text-sm">{aviso}
                        <input type="checkbox" role="switch" checked={preferencias[aviso] ?? true} onChange={(e) => {
                          const valor = { ...preferencias, [aviso]: e.target.checked };
                          setPreferencias(valor);
                          try { localStorage.setItem('r4-avisos-' + telefoneConfirmado, JSON.stringify(valor)); } catch {}
                        }} className="size-5 accent-sky-500" />
                      </label>)}
                  </section>}
                  {perfilTela === 'regras' && <CentralAjudaAluno escuro={escuro} horario={textos.horario_secretaria}
                      regras={regrasPortal} voltar={() => setPerfilTela('menu')} />}
                  {perfilTela === 'filhos' && <section className={`grid gap-4 rounded-2xl border p-4 ${clsCard}`}>
                    <div className="flex items-center gap-2">
                      {(alunos.length > 0 || fichasPendentes.length > 0) && (
                          <button
                              type="button"
                              onClick={() => {
                                setAlunoEditandoId(null);
                                setNovoAlunoNome('');
                                setColegioOutroNome('');
                                setExibirFormNovoAluno((v) => !v);
                                setErroFormAluno(null);
                              }}
                              className={`px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition ${
                                  escuro
                                      ? 'bg-[#0284c7]/15 hover:bg-[#0284c7]/25 border-[#0284c7]/40 text-[#38bdf8]'
                                      : 'bg-[#0284c7]/10 hover:bg-[#0284c7]/20 border-[#0284c7]/30 text-[#075985]'
                              }`}
                          >
                            <Plus className="w-3.5 h-3.5" />{' ' + textoR4("Cadastrar Outro Filho(a)")}</button>
                      )}

                    </div>

                  {alunos.length > 0 && (
                      <div className="space-y-2">
                        <p className={`text-xs font-medium ${clsSubtexto}`}>{textoR4("Selecione o aluno(a) que terá a aula:")}</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                          {alunos.map((al) => {
                            const ativo = al.id === alunoSelecionadoId;
                            return (
                                <div
                                    key={al.id}
                                    onClick={() => handleSelecionarAluno(al)}
                                    className={`text-left rounded-xl p-3.5 border transition cursor-pointer flex items-start justify-between gap-2 ${
                                        ativo
                                            ? escuro
                                                ? 'bg-[#0284c7]/20 border-[#0284c7] text-white'
                                                : 'bg-[#0284c7]/10 border-[#0284c7] text-slate-900'
                                            : `${clsSubCard} hover:border-[#0284c7]/50`
                                    }`}
                                >
                                  <FotoEditavelPortal nome={al.nome_aluno} foto={fotos[String(al.id)]}
                                    salvar={(foto) => salvarFoto(String(al.id), foto)} />
                                  <div>
                                    <p className="text-sm font-bold">{al.nome_aluno}</p>
                                    <p
                                        className={`text-xs mt-0.5 ${
                                            ativo
                                                ? escuro
                                                    ? 'text-[#38bdf8]'
                                                    : 'text-[#075985]'
                                                : clsSubtexto
                                        }`}
                                    >
                                      {[al.colegio_nome?.trim(), al.serie?.trim()].filter(Boolean).join(' • ')}
                                    </p>
                                  </div>


                                </div>
                            );
                          })}
                        </div>
                      </div>
                  )}

                  {exibirFormNovoAluno && (
                      <form
                          onSubmit={handleCadastrarAluno}
                          className={`rounded-xl border p-4 sm:p-5 space-y-4 ${clsSubCard}`}
                      >
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm font-bold text-[#0284c7]">
                            {alunoEditandoId
                                ? textoR4("Editar Dados do Aluno(a)")
                                : textoR4("Cadastrar Aluno(a) na R4 Ensina")}
                          </h3>
                          {alunos.length > 0 && (
                              <button
                                  type="button"
                                  onClick={() => {
                                    setExibirFormNovoAluno(false);
                                    setAlunoEditandoId(null);
                                  }}
                                  className={`text-xs cursor-pointer ${clsSubtexto}`}
                              >{textoR4("Cancelar")}</button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            {alunoEditandoId ? (
                              <NomeBloqueadoPortal nome={novoAlunoNome} rotulo="Nome do aluno(a)" classe={clsInput} />
                            ) : (<>
                            <label
                                className={`block text-xs font-medium mb-1 ${clsSubtexto}`}
                            >{textoR4("Nome Completo do Aluno(a) *")}</label>
                            <input
                                type="text"
                                required
                                value={novoAlunoNome}
                                onChange={(e) => setNovoAlunoNome(e.target.value)}
                                placeholder={textoR4("Ex: Lucas Andrade")}
                                className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none ${clsInput}`}
                            />
                            </>)}
                          </div>

                          <div>
                            <label
                                className={`block text-xs font-medium mb-1 ${clsSubtexto}`}
                            >{textoR4("Colégio *")}</label>
                            <select
                                required
                                value={colegioOpcao}
                                onChange={(e) => setColegioOpcao(e.target.value)}
                                className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none ${clsInput}`}
                            >
                              {colegiosOficiais.map((col) => (
                                  <option key={col.id} value={String(col.id)}>
                                    {col.nome}
                                  </option>
                              ))}
                              <option value="outros">{textoR4("Outros (digitar)")}</option>
                            </select>
                          </div>

                          <div>
                            <label
                                className={`block text-xs font-medium mb-1 ${clsSubtexto}`}
                            >{textoR4("Série / Ano *")}</label>
                            <select
                                required
                                value={serieAluno}
                                onChange={(e) => setSerieAluno(e.target.value)}
                                className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none ${clsInput}`}
                            >
                              {SERIES_ESCOLARES.map((s) => (
                                  <option key={s} value={s}>
                                    {s}
                                  </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        {colegioOpcao === 'outros' && (
                            <div>
                              <label className="block text-xs font-medium text-[#0284c7] mb-1">{textoR4("Nome do Colégio *")}</label>
                              <input
                                  type="text"
                                  required
                                  value={colegioOutroNome}
                                  onChange={(e) => setColegioOutroNome(e.target.value)}
                                  placeholder={textoR4("Ex: Colégio Antônio Vieira")}
                                  className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none ${clsInput}`}
                              />
                            </div>
                        )}

                        {erroFormAluno && (
                            <div className="rounded-xl border border-[#BE1E23]/40 bg-[#BE1E23]/15 px-3.5 py-2.5 text-xs text-rose-400">
                              {erroFormAluno}
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={salvandoAluno}
                            className="px-5 py-2.5 rounded-xl r4-acao disabled:opacity-50 text-xs font-semibold  cursor-pointer"
                        >
                          {salvandoAluno
                              ? textoR4("Salvando...")
                              : alunoEditandoId
                                  ? textoR4("Salvar Alterações")
                                  : textoR4("Salvar Aluno(a)")}
                        </button>
                      </form>
                  )}
                                  </section>}
                </>}

                {abaPortal === 'feedbacks' && <FeedbacksPortal key={telefoneConfirmado} alvo={feedbackAlvo} escuro={escuro}
                    voltar={() => setFeedbackAlvo(null)} selecionar={setFeedbackAlvo} />}

                {abaPortal === 'agenda' && (
                    <section className="grid gap-3">
                      <h2 className="text-lg font-bold">Minha agenda</h2>
                      {alunos.length > 1 && <div role="group" aria-label="Filtrar agenda por aluno" className="flex gap-2 overflow-x-auto py-1">
                        {[{ id: 0, nome_aluno: 'Todos os filhos' }, ...alunos].map(({ id, nome_aluno }) => {
                          const ativo = id ? agendaAluno === id : todosFilhos;
                          return <button type="button" key={id} aria-label={nome_aluno} aria-pressed={ativo} title={nome_aluno}
                              onClick={() => setAgendaAluno(id)}
                              className={`grid min-h-10 shrink-0 cursor-pointer place-items-center rounded-full border border-slate-500/30 px-3 text-xs font-semibold transition-colors duration-200 ease-in-out active:scale-[0.98] ${ativo ? escuro ? 'bg-[#38BDF8] text-[#0B0F19]' : 'bg-sky-700 text-white' : 'hover:bg-sky-500/10'}`}>
                            {id ? <AvatarPortal nome={nome_aluno} foto={fotos[String(id)]} classe="size-6 text-[10px] !text-current" /> : nome_aluno}
                          </button>;
                        })}
                      </div>}
                      <CalendarioPortal escuro={escuro} dia={agendaDia} selecionar={(dia) => { setAgendaDia(dia); setAgendaSoDia(true); }} aulas={aulasCalendario} />
                      {erroHistorico && <p role="status" className="text-sm">Não foi possível carregar as aulas realizadas.</p>}
                      <div className={`grid grid-cols-2 gap-1 rounded-xl border p-1 ${clsCard}`}>
                        {[false, true].map((soDia) => <motion.button whileTap={pressionarInicio} key={String(soDia)} type="button" aria-pressed={agendaSoDia === soDia}
                          className="relative isolate rounded-lg px-2 py-2 text-sm font-semibold transition-colors duration-200 ease-in-out cursor-pointer active:scale-[0.98] aria-pressed:text-[var(--editorial-on-accent)]"
                          onClick={() => setAgendaSoDia(soDia)}>{agendaSoDia === soDia && <motion.span layoutId={reduzirInicio ? undefined : "filtroAgendaTab"} transition={molaInicio} className="portal-dock-ativa absolute inset-0 -z-10 rounded-lg" />}{soDia ? 'Aulas do dia' : 'Todas as próximas'}</motion.button>)}
                      </div>
                      <div className="rounded-2xl bg-sky-500/8 border border-sky-500/15 px-4 py-3 text-xs leading-relaxed flex items-start gap-3">
                        <Clock className="mt-0.5 size-4 shrink-0 text-[var(--editorial-accent)]" aria-hidden="true" />
                        <span>{textos.aviso_agenda_cancelamento}</span>
                      </div>

                      {avisoProximasAulas && (
                          <div
                              className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-center justify-between gap-2 ${
                                  avisoProximasAulas.tipo === 'sucesso'
                                      ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400'
                                      : 'bg-[#BE1E23]/15 border-[#BE1E23]/40 text-rose-400'
                              }`}
                          >
                            <span>{avisoProximasAulas.texto}</span>
                            <button
                                type="button"
                                onClick={() => setAvisoProximasAulas(null)}
                                className="cursor-pointer shrink-0"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {aulasAgenda.length === 0 && <p className="text-sm">Nenhuma aula neste filtro.</p>}
                        {aulasAgenda.map((aula) => {
                          const horarios = aula.horario.match(/\d{2}:\d{2}/g);
                          const inicio = aula.hora_inicio?.slice(0, 5) || horarios?.[0] || '—';
                          const fim = aula.hora_fim?.slice(0, 5) || horarios?.[1] || '—';
                          const realizada = aula.status === 'realizado' || aula.status === 'concluido';
                          const confirmada = aula.status === 'confirmado';
                          const aguardando = aula.status === 'agendado';
                          const rotuloStatus = realizada
                              ? 'Realizada'
                              : confirmada
                                  ? 'Confirmada'
                                  : aguardando
                                      ? 'Aguardando confirmação'
                                      : null;

                          return (
                              <article key={aula.id} className="grid grid-cols-[4.25rem_minmax(0,1fr)] items-stretch gap-3">
                                {/* Coluna de horário e data à esquerda */}
                                <div className="relative flex flex-col items-center border-r border-[var(--editorial-line)] pr-3 pt-3 text-center tabular-nums before:absolute before:-right-1 before:top-4 before:size-2 before:rounded-full before:bg-[var(--editorial-accent)] after:absolute after:-bottom-3 after:-right-px after:h-3 after:w-px after:bg-[var(--editorial-line)]">
                                  <strong className="text-sm font-extrabold tracking-tight">{inicio}</strong>
                                  <span className="text-[11px] opacity-65">às</span>
                                  <strong className="text-sm font-extrabold tracking-tight">{fim}</strong>
                                  <time dateTime={aula.data} className="mt-1.5 text-xs font-semibold opacity-75">
                                    {aula.data.slice(8, 10)}/{aula.data.slice(5, 7)}
                                  </time>
                                </div>

                                {/* Card da aula à direita */}
                                <div
                                    className={`flex flex-col gap-3 rounded-2xl border p-4 ${clsCard} `}
                                >
                                  <div className="space-y-1.5">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <h3 className="text-base font-bold">{aula.materia}</h3>
                                      {rotuloStatus && (
                                          <span
                                              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                                  realizada
                                                      ? 'bg-sky-500/15 text-sky-400'
                                                      : confirmada
                                                          ? 'bg-emerald-500/15 text-emerald-700 [.portal-editorial[data-tema=escuro]_&]:text-emerald-300'
                                                          : 'bg-amber-500/15 text-amber-800 [.portal-editorial[data-tema=escuro]_&]:text-amber-200'
                                              }`}
                                          >
                {aguardando && <span aria-hidden="true" className="mr-1.5 inline-block size-1.5 rounded-full bg-current motion-safe:animate-pulse" />}{rotuloStatus}
              </span>
                                      )}
                                    </div>

                                    <p className="flex items-center gap-1.5 text-xs opacity-80">
                                      <MapPin className="size-3.5 shrink-0 text-sky-400" />
                                      <span>{aula.unidade_nome}</span>
                                    </p>

                                    <div className="flex items-center gap-2 pt-0.5 text-xs font-medium">
                                      <AvatarPortal
                                          nome={aula.aluno_nome}
                                          foto={fotos[String(aula.aluno_id ?? '')]}
                                          classe="size-6 text-[10px]"
                                      />
                                      <span><small className="block opacity-70">Aluno</small>{aula.aluno_nome}</span>
                                    </div>

                                    <div className="flex items-center gap-2 text-xs opacity-75">
            <span className="shrink-0 [&>span]:size-5 [&>span]:text-[9px]">
              <AvatarProfessor nome={aula.professor_nome} />
            </span>
                                      <span className="min-w-0 break-words"><small className="block opacity-70">Professor</small>{aula.professor_nome}</span>
                                    </div>

                                    {aula.modelo_cobranca === 'pre_pago' && (
                                        <p className="text-[11px] opacity-70">
                                          {aula.cobertura_financeira === 'reservado'
                                              ? 'Pagamento coberto'
                                              : aula.cobertura_financeira === 'revisao'
                                                  ? 'Pagamento em revisão'
                                                  : 'Reserva sem cobertura'}
                                        </p>
                                    )}
                                  </div>

                                  <button
                                      type="button"
                                      aria-haspopup="dialog"
                                      onClick={() => setGerenciarAula(aula)}
                                      className={`flex min-h-10 w-full cursor-pointer items-center justify-center rounded-xl border text-xs font-bold transition-colors ${
                                          escuro
                                              ? 'border-slate-700 bg-slate-800/80 text-slate-100 hover:border-sky-400/50 hover:bg-slate-800'
                                              : 'border-slate-200 bg-slate-100 text-slate-800 hover:border-sky-600/40 hover:bg-slate-200/70'
                                      }`}
                                  >
                                    Gerenciar aula
                                  </button>
                                </div>
                              </article>
                          );
                        })}
                      </div>
                    </section>
                )}

                {abaPortal === 'carteira' && (alunoAtivo ? <FinanceiroR4 familia embutido destinoCarteira={responsavelConfirmado} escuro={escuro} onFechar={() => navegarPortal('inicio')} />
                  : <p>Selecione um aluno para consultar a carteira.</p>)}

                {abaPortal === 'inicio' && erroHorario && <p role="alert" className="rounded-xl bg-sky-500/10 p-3 text-sm">{erroHorario}</p>}

                {abaPortal === 'inicio' && alunoAtivo && (
                    <>
                      {!sistemaAberto && (
                          <AgendamentoFechadoPortal
                              escuro={escuro}
                              aluno={alunoAtivo.nome_aluno}
                              titulo={textoR4("Agendamento Online Indisponível Neste Momento")}
                              horario={textos.horario_secretaria}
                              aviso={textos.aviso_sistema_fechado?.trim() !== TEXTOS_PORTAL_PADRAO.aviso_sistema_fechado
                                  ? textos.aviso_sistema_fechado : motivoFechado || undefined}
                          />
                      )}

                      {sistemaAberto && (
                          <>
                            <section
                                className={`border rounded-2xl p-5 space-y-5 ${clsCard}`}
                            >
                              <div className="space-y-2">
                                {remarcarId !== null && <p className="mb-2 text-sm" role="status">
                                    Escolha o novo horário. A aula atual fica reservada até você confirmar.
                                    <button type="button" className="ml-2 underline" onClick={() => { setRemarcarId(null); setSelecaoSlot(null); }}>Sair da remarcação</button>
                                  </p>}
                                  <label id="grade-portal"
                                    className={`flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider ${clsSubtexto}`}
                                >
                                  <MapPin className="w-3.5 h-3.5 text-[#0284c7]" />{' ' + textoR4("1. Escolha a Unidade R4")}</label>
                                <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5">
                                  {unidades.map((u) => {
                                    const ativa = u.id === unidadeId;
                                    return (
                                        <motion.button whileTap={pressionarInicio} aria-pressed={ativa}
                                            key={u.id}
                                            type="button"
                                            onClick={() => handleTrocarUnidade(u.id)}
                                            className="inicio-chip relative isolate min-h-11 rounded-full border px-3 py-2 text-sm font-semibold">
                                                {ativa && <motion.span aria-hidden="true" layoutId={reduzirInicio ? undefined : "unidadeAtiva"} transition={molaInicio} className="inicio-chip-ativo absolute inset-0 -z-10 rounded-[inherit]" />}
                                          {u.nome}
                                        </motion.button>
                                    );
                                  })}
                                </div>
                              </div>

                              <div className="space-y-2">
                                <label
                                    className={`flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider ${clsSubtexto}`}
                                >
                                  <Calendar className="w-3.5 h-3.5 text-[#0284c7]" />{' ' + textoR4("2. Datas Liberadas Esta Semana")}</label>

                                {datas.length === 0 ? (
                                    <div
                                        className={`rounded-xl border p-3.5 text-xs ${clsSubCard} ${clsSubtexto}`}
                                    >{textoR4("Não há mais datas disponíveis para esta semana. Para marcar na próxima semana, fale com nossa secretaria (segunda a sexta, das 08:00 às 18:00).")}</div>
                                ) : (
                                    <div className="flex gap-2.5 overflow-x-auto pb-1">
                                      {datas.map((d) => {
                                        const ativa = d.data === dataSelecionada;
                                        return (
                                            <motion.button whileTap={pressionarInicio} aria-pressed={ativa}
                                                key={d.data}
                                                type="button"
                                                onClick={() => handleTrocarData(d.data)}
                                                className="inicio-chip relative isolate min-w-[105px] shrink-0 rounded-2xl border px-3 py-2 text-center">
                                                {ativa && <motion.span aria-hidden="true" layoutId={reduzirInicio ? undefined : "dataInicioAtiva"} transition={molaInicio} className="inicio-chip-ativo absolute inset-0 -z-10 rounded-[inherit]" />}
                                  <span
                                      className={`block text-[10px] font-bold tracking-wider ${
                                          ativa
                                              ? 'text-current'
                                              : 'text-[#0284c7]'
                                      }`}
                                  >
                                    {formatarDiaSemana(d.data)}
                                  </span>
                                              <span className="block text-sm font-bold mt-0.5">
                                    {d.data_formatada}
                                  </span>
                                            </motion.button>
                                        );
                                      })}
                                    </div>
                                )}
                              </div>

                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                                <div>
                                  <label
                                      className={`block text-xs font-medium mb-1 ${clsSubtexto}`}
                                  >{alunoAtivo.serie?.trim() ? `${textoR4("Filtrar por Matéria (para")} ${alunoAtivo.serie.trim()})` : textoR4("Filtrar por Matéria")}
                                  </label>
                                  <select
                                      value={materiaFiltro}
                                      onChange={(e) =>
                                          handleTrocarMateria(e.target.value)
                                      }
                                      className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none ${clsInput}`}
                                  >
                                    <option value="todas">{textoR4("Todas as matérias para esta série")}</option>
                                    {materias.map((m) => (
                                        <option key={m} value={m}>
                                          {m}
                                        </option>
                                    ))}
                                  </select>
                                </div>

                                <div>
                                  <label
                                      className={`block text-xs font-medium mb-1 ${clsSubtexto}`}
                                  >{textoR4("Buscar Professor(a)")}</label>
                                  <div className="relative">
                                    <Search
                                        className={`w-4 h-4 absolute left-3.5 top-3 ${clsSubtexto}`}
                                    />
                                    <input
                                        type="text"
                                        value={buscaProfessor}
                                        onChange={(e) =>
                                            setBuscaProfessor(e.target.value)
                                        }
                                        placeholder={textoR4("Digite o nome do professor...")}
                                        className={`w-full rounded-xl border pl-10 pr-11 py-2.5 text-sm focus:ring-2 focus:ring-sky-500/25 ${clsInput}`}
                                    />
                                    {buscaProfessor && <motion.button type="button" whileTap={pressionarInicio}
                                        aria-label="Limpar busca de professor" onClick={() => setBuscaProfessor('')}
                                        className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-xl"><X size={16} /></motion.button>}
                                  </div>
                                </div>
                              </div>
                            </section>

                            {erroGeral && (
                                <div className="rounded-xl border border-[#BE1E23]/40 bg-[#BE1E23]/15 p-4 text-sm text-rose-400">
                                  {erroGeral}
                                </div>
                            )}

                            <section className="space-y-4">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <h2 className={`text-base font-bold ${clsTitulo}`}>{textoR4("3. Horários Disponíveis (100 min) —")}{' '}
                                  {unidadeAtual?.nome || 'Unidade'}
                                </h2>
                                <span className={`text-xs ${clsSubtexto}`}>
                          <NumeroInicio valor={professoresExibidos.length} />{' '}{alunoAtivo.serie?.trim()
                              ? `${textoR4("professor(es) para")} ${alunoAtivo.serie.trim()}`
                              : textoR4("professor(es)")}
                        </span>
                              </div>

                              {carregandoHorarios ? (
                                  <ModuleLoadingState title="Carregando horários..." dark={escuro} />
                              ) : datas.length === 0 ? null : professoresExibidos.length ===
                              0 ? (
                                  <div
                                      className={`border rounded-2xl p-10 text-center text-sm ${clsCard} ${clsSubtexto}`}
                                  >{alunoAtivo.serie?.trim() ? `${textoR4("Nenhum professor encontrado para")} ${alunoAtivo.serie.trim()} ${textoR4("com esta matéria/unidade.")}` : textoR4("Nenhum professor encontrado com esta matéria/unidade.")}</div>
                              ) : (
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    {professoresExibidos.map((prof, indice) => {
                                      const livresSet = new Set(
                                          prof.slotsDisponiveis.map((s) => s.inicio)
                                      );

                                      return (
                                          <motion.article initial={reduzirInicio ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ ...molaInicio, delay: reduzirInicio ? 0 : Math.min(indice, 10) * 0.04 }}
                                              key={prof.id}
                                              className={`border rounded-2xl p-5 flex flex-col justify-between gap-4 transition ${clsCard}`}
                                          >
                                            <div className="space-y-1.5">
                                              <div className="flex items-center justify-between gap-2">
                                                <h3
                                                    className={`flex min-w-0 items-center gap-2 text-base font-bold ${clsTitulo}`}
                                                >
                                                  <span className="inicio-avatar"><AvatarProfessor nome={prof.nome} /></span>
                                                  <span className="min-w-0 break-words">{prof.nome}</span>
                                                </h3>
                                                <span
                                                    className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                                                        prof.slotsDisponiveis.length > 0
                                                            ? 'inicio-disponivel bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35'
                                                            : `${clsSubCard} ${clsSubtexto}`
                                                    }`}
                                                >
                                      <NumeroInicio valor={prof.slotsDisponiveis.length} />{' ' + textoR4("livre(s)")}</span>
                                              </div>
                                              <p className={`text-xs ${clsSubtexto}`}>
                                                {prof.materias.join(' • ')}
                                              </p>
                                            </div>

                                            <div className="grid grid-cols-2 gap-2">
                                              {prof.todosSlots.map((slot) => {
                                                const disponivel = livresSet.has(
                                                    slot.inicio
                                                );
                                                return (
                                                    <motion.button whileTap={disponivel ? pressionarInicio : undefined}
                                                        key={slot.inicio}
                                                        type="button"
                                                        disabled={!disponivel || checandoHorario}
                                                        onClick={() =>
                                                            abrirModalAgendamento(prof, slot)
                                                        }
                                                        className={`r4-horario flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl border px-2 tabular-nums py-2.5 text-center text-xs font-semibold transition ${
                                                            disponivel ? 'cursor-pointer' : 'cursor-not-allowed opacity-55 line-through'
                                                        }`}
                                                    >
                                                      <Clock className="hidden h-3.5 w-3.5 shrink-0 sm:block" />
                                                      <span>{slot.label}</span>
                                                    </motion.button>
                                                );
                                              })}
                                            </div>
                                          </motion.article>
                                      );
                                    })}
                                  </div>
                              )}
                            </section>
                          </>
                      )}
                    </>
                )}
              </>
        </div>

        {telefoneConfirmado && comprovante && (
          <DetalhesAulaPortal
            escuro={escuro}
            fechar={() => setComprovante(null)}
            aula={{
              data: comprovante.data,
              data_formatada: comprovante.data,
              horario: comprovante.horario,
              unidade_nome: comprovante.unidade,
              modalidade: comprovante.modalidade,
              materia: comprovante.materia,
              aluno_nome: comprovante.alunoNome,
            }}
            confirmacao={{
              professor: comprovante.professor,
              whatsappEnviado: comprovante.respostaWhatsAppEnviada,
              linkWhatsApp: comprovante.linkWaMe,
            }}
          />
        )}

        {(() => {
          const aula = proximasAulas.find((item) => item.id === confirmandoCancelamentoId);
          if (!aula) return null;
          const ocupado = cancelandoAulaId === aula.id;
          return <ModalCarteira titulo="Confirmar Cancelamento da Aula?" escuro={escuro} ocupado={ocupado}
            fechar={() => setConfirmandoCancelamentoId(null)} rotuloFechar="Não, manter aula">
            <span className="grid size-11 place-items-center rounded-full bg-rose-500/15 text-rose-500"><Calendar aria-hidden="true" size={21} /></span>
            <p className="text-sm font-semibold">{aula.materia} · {aula.aluno_nome}<br />{aula.data_formatada} · {aula.horario}</p>
            <p className="text-sm">{aula.pode_cancelar
              ? `Cancelamento dentro do prazo gratuito de 2h.${aula.cobertura_financeira === 'reservado' ? ' O crédito reservado volta à carteira no mês da aula.' : ''}`
              : 'Faltam menos de 2h para o início. A aula será cancelada com cobrança.'}</p>
            <button type="button" disabled={ocupado} className={acaoPortal + ' bg-rose-700 text-white hover:brightness-110 active:scale-[0.98]'}
              onClick={() => void handleCancelarProximaAula(aula)}>{ocupado ? 'Cancelando…' : 'Sim, cancelar aula'}</button>
          </ModalCarteira>;
        })()}

        {bloqueioAgenda && <BloqueioAgendamentoPortal codigo={bloqueioAgenda} escuro={escuro}
          fechar={() => setBloqueioAgenda(null)} navegar={(aba) => {
            setBloqueioAgenda(null);
            navegarPortal(aba);
          }} />}

        {gerenciarAula && (
            <FolhaPortal editorial
                titulo={gerenciarAula.materia}
                fechar={() => setGerenciarAula(null)}
            >
              <div className="grid gap-3">
                <p className="text-xs opacity-75">
                  {gerenciarAula.data_formatada} · {gerenciarAula.horario} · {gerenciarAula.unidade_nome}
                </p>

                <dl className="grid gap-2 rounded-xl bg-[var(--editorial-raised)] p-3 text-sm">
                  <div><dt className="text-xs opacity-70">Aluno</dt><dd>{gerenciarAula.aluno_nome}</dd></div>
                  <div><dt className="text-xs opacity-70">Professor</dt><dd>{gerenciarAula.professor_nome}</dd></div>
                </dl>
                {gerenciarAula.status !== 'realizado' &&
                    gerenciarAula.status !== 'concluido' && (
                        <div
                            className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs leading-relaxed ${
                                gerenciarAula.pode_cancelar
                                    ? escuro
                                        ? 'border-sky-400/25 bg-sky-500/10 text-sky-100'
                                        : 'border-sky-600/20 bg-sky-500/10 text-slate-700'
                                    : escuro
                                        ? 'border-amber-500/30 bg-amber-500/15 text-amber-200'
                                        : 'border-amber-500/25 bg-amber-500/10 text-amber-900'
                            }`}
                        >
                          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                          <p>
                            O cancelamento gratuito fica disponível até{' '}
                            <strong>2 horas antes</strong> do início da aula. Após esse
                            limite, a taxa será cobrada normalmente.
                          </p>
                        </div>
                    )}

                {gerenciarAula.status === 'agendado' &&
                    gerenciarAula.cancelamento_disponivel && (
                        <button
                            type="button"
                            disabled={
                                confirmandoAula !== null ||
                                cancelandoAulaId === gerenciarAula.id
                            }
                            onClick={() => {
                              const alvo = gerenciarAula;
                              setGerenciarAula(null);
                              void confirmarPelaAgenda(alvo);
                            }}
                            className={
                                acaoPortal +
                                ' w-full bg-emerald-600 text-white hover:brightness-110'
                            }
                        >
                          {confirmandoAula === gerenciarAula.id
                              ? 'Confirmando…'
                              : 'Confirmar presença da aula'}
                        </button>
                    )}

                <button
                    type="button"
                    onClick={() => {
                      const alvo = gerenciarAula;
                      setGerenciarAula(null);
                      setAulaDetalhes(alvo);
                    }}
                    className={
                        acaoPortal +
                        ' w-full border ' +
                        (escuro
                            ? 'border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700'
                            : 'border-slate-300 bg-slate-100 text-slate-900 hover:bg-slate-200')
                    }
                >
                  Detalhes
                </button>

                {gerenciarAula.status !== 'realizado' &&
                    gerenciarAula.status !== 'concluido' &&
                    gerenciarAula.pode_cancelar &&
                    sistemaAberto &&
                    alunos.some((aluno) => aluno.id === gerenciarAula.aluno_id) && (
                        <button
                            type="button"
                            onClick={() => {
                              const alvo = gerenciarAula;
                              setGerenciarAula(null);
                              iniciarRemarcacao(alvo);
                            }}
                            className={acaoPortal + ' r4-acao w-full'}
                        >
                          Remarcar
                        </button>
                    )}

                {gerenciarAula.status !== 'realizado' &&
                    gerenciarAula.status !== 'concluido' &&
                    (gerenciarAula.cancelamento_disponivel ? (
                        <button
                            type="button"
                            disabled={cancelandoAulaId === gerenciarAula.id}
                            onClick={() => {
                              const alvo = gerenciarAula;
                              setGerenciarAula(null);
                              setConfirmandoCancelamentoId(alvo.id);
                            }}
                            className={
                                acaoPortal +
                                ' w-full border ' +
                                (escuro
                                    ? 'border-rose-500/35 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25'
                                    : 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100')
                            }
                        >
                          {gerenciarAula.pode_cancelar
                              ? 'Cancelar sem cobrança'
                              : 'Cancelar aula (com cobrança)'}
                        </button>
                    ) : (
                        <p className="text-center text-xs opacity-70">
                          Cancelamento indisponível após o início da aula.
                        </p>
                    ))}
              </div>
            </FolhaPortal>
        )}

        {aulaDetalhes && <DetalhesAulaPortal aula={aulaDetalhes} escuro={escuro} fechar={() => setAulaDetalhes(null)} />}

        {seletorFilhosAberto && <FolhaPortal editorial titulo="Escolher aluno" fechar={() => setSeletorFilhosAberto(false)}>
          <div className="grid gap-2">
            {alunos.map((aluno) => <button key={aluno.id} type="button" aria-pressed={aluno.id === alunoSelecionadoId}
                className={acaoPortal + ' grid gap-0.5 text-left aria-pressed:border-sky-500 aria-pressed:bg-sky-500/10'}
                onClick={() => { if (aluno.id !== alunoSelecionadoId) handleSelecionarAluno(aluno); setSeletorFilhosAberto(false); }}>
              <strong>{aluno.nome_aluno}</strong>
              <span className="text-xs font-normal">{[aluno.colegio_nome, aluno.serie].filter(Boolean).join(' · ')}</span>
            </button>)}
            <button type="button" className={acaoPortal + ' r4-acao hover:brightness-110'} onClick={() => {
              setSeletorFilhosAberto(false);
              navegarPortal('perfil');
              setPerfilTela('filhos');
              setAlunoEditandoId(null);
              setNovoAlunoNome('');
              setColegioOutroNome('');
              setErroFormAluno(null);
              setExibirFormNovoAluno(true);
            }}>+ Cadastrar outro filho</button>
          </div>
        </FolhaPortal>}

        <NavegacaoPortal aba={abaPortal} mudar={navegarPortal} escuro={escuro} />
        {confirmarSaida && <FolhaPortal editorial titulo="Sair / Trocar Conta" fechar={() => { if (!saindoPortal) setConfirmarSaida(false); }}>
          <p className="mb-4 text-sm">Deseja sair desta conta?</p>
          {statusPerfil && <p role="alert" className="mb-2 text-sm">{statusPerfil}</p>}
          <button type="button" disabled={saindoPortal} className={acaoPortal + ' w-full bg-rose-700 text-white'} onClick={async () => {
            setSaindoPortal(true);
            try { await handleSairConta(); }
            catch { setStatusPerfil('Não foi possível sair. Tente novamente.'); }
            finally { setSaindoPortal(false); }
          }}>Confirmar saída</button>
        </FolhaPortal>}

        {/* MODAL DE CONFIRMAÇÃO DE AGENDAMENTO */}
        {selecaoSlot && alunoAtivo && (
            <FolhaPortal editorial titulo={textoR4("Agendar aula")} fechar={() => setSelecaoSlot(null)}>
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                <span className="text-xs font-bold uppercase tracking-wider text-[#0284c7]">{textoR4("Agendar aula")}</span>
                    <h2 className={`text-lg font-bold mt-0.5 ${clsTitulo}`}>
                      {selecaoSlot.professor.nome}
                    </h2>
                    <p className={`text-xs mt-0.5 ${clsSubtexto}`}>
                      {unidadeAtual?.nome} •{' '}
                      {datas.find((d) => d.data === dataSelecionada)
                          ?.data_formatada || dataSelecionada}{' '}{textoR4("às") + ' '}{selecaoSlot.slot.label}
                    </p>
                  </div>
                  <button
                      type="button"
                      onClick={() => setSelecaoSlot(null)}
                      className={`p-1.5 rounded-lg cursor-pointer ${clsSubtexto}`}
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div
                    className={`rounded-xl border p-3.5 text-xs space-y-1 ${clsSubCard}`}
                >
                  <p>
                    <strong>{textoR4("Aluno(a):")}</strong> {alunoAtivo.nome_aluno}
                  </p>
                  <p>
                    <strong>{textoR4("Colégio / Série:")}</strong> {[alunoAtivo.colegio_nome?.trim(), alunoAtivo.serie?.trim()].filter(Boolean).join(' • ') || '—'}
                  </p>
                  <p>
                    <strong>{textoR4("Responsável:")}</strong> {responsavelConfirmado} (
                    {formatarTelefone(telefoneConfirmado)})
                  </p>
                </div>

                <form onSubmit={handleConfirmarAgendamento} className="space-y-3">
                  {!onlineDireto && <fieldset>
                    <legend className="mb-1 text-xs font-semibold">Modalidade da aula</legend>
                    <div className="grid grid-cols-2 gap-2">
                      {(['presencial', 'online'] as const).filter((opcao) => selecaoSlot.professor[opcao] !== false).map((opcao) => (
                        <label key={opcao} className={`flex min-h-10 items-center gap-2 rounded-xl border px-3 text-sm font-semibold ${modalidade === opcao ? 'border-sky-500' : clsSubCard}`}>
                          <input type="radio" name="modalidade" checked={modalidade === opcao} onChange={() => setModalidade(opcao)} />
                          {opcao === 'online' ? 'Online' : 'Presencial'}
                        </label>
                      ))}
                    </div>
                  </fieldset>}
                  {aulaOnline && <div className={`space-y-2 rounded-xl border p-3 text-xs ${clsSubCard}`}>
                    <p>O professor enviará o link para o WhatsApp do responsável. Para receber no número do aluno, informe-o abaixo.</p>
                    <label className="block font-semibold">WhatsApp do aluno (opcional)
                      <input type="tel" inputMode="tel" value={whatsappAluno}
                        onChange={(e) => setWhatsappAluno(formatarTelefone(e.target.value))}
                        placeholder="(71) 99999-9999" className={`mt-1 w-full rounded-lg border px-3 py-2 ${clsInput}`} />
                    </label>
                  </div>}
                  <div>
                    <label
                        className={`block text-xs font-medium mb-1 ${clsSubtexto}`}
                    >{textoR4("Matéria da Aula *")}</label>
                    <select
                        required
                        value={materiaAula}
                        onChange={(e) => setMateriaAula(e.target.value)}
                        className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none ${clsInput}`}
                    >
                      {selecaoSlot.professor.materias.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                        className={`block text-xs font-medium mb-1 ${clsSubtexto}`}
                    >{textoR4("Conteúdo / Assunto da Prova (opcional)")}</label>
                    <textarea
                        rows={2}
                        value={observacoes}
                        onChange={(e) => setObservacoes(e.target.value)}
                        placeholder={textoR4("Ex: Revisão de equações do 2º grau para prova")}
                        className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none ${clsInput}`}
                    />
                  </div>

                  {erroModal && (
                      <div className="rounded-xl border border-[#BE1E23]/40 bg-[#BE1E23]/15 px-3.5 py-2.5 text-xs text-rose-400">
                        {erroModal}
                      </div>
                  )}

                  <div className="flex items-center justify-end gap-2.5 pt-2">
                    <button
                        type="button"
                        onClick={() => setSelecaoSlot(null)}
                        className={`px-4 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${clsSubCard} ${clsSubtexto}`}
                    >{textoR4("Voltar")}</button>
                    <button
                        type="submit"
                        disabled={enviandoAgendamento}
                        className="px-5 py-2.5 rounded-xl r4-acao disabled:opacity-50 text-xs font-bold  shadow-md cursor-pointer"
                    >
                      {enviandoAgendamento
                          ? textoR4("Agendando...")
                          : textoR4("Agendar aula")}
                    </button>
                  </div>
                </form>
              </div>
            </FolhaPortal>
        )}
      </main>
  );
}