'use client';

import ModalPagamentoAntecipadoR4 from './ModalPagamentoAntecipadoR4';
import type { CotacaoAntecipado, PlanoAntecipado } from '@/lib/pagamento-antecipado-agendamento';
import { reaisCaixa } from '@/lib/fluxo-caixa';
import { cotarPacote } from '@/services/pixWalletService';
import { createPortal } from 'react-dom';
import { eventoPacotesR4, formatarCreditosAula, MINUTOS_POR_CREDITO_AULA, type SaldoPacoteAluno } from '@/lib/pacotesSaldo';
import { tonsSaldoPacote } from './SaldoPacoteR4';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { gravarBloqueioR4, revisarHorarioBloqueio } from './ModalBloqueioR4';
import css from './ModalNovoAgendamentoR4.module.css';
import { useOperacaoR4 } from './OperacaoPainelR4';
import { SERIES_ESCOLARES } from '@/lib/cliente-helpers';
import { podeOperacao } from '@/lib/operacao-r4';
import { useTextoR4 } from '@/components/TextosInterfaceR4';

import { adicionarDiasISO, obterAgoraBahia } from '@/lib/horarios-reforco';
import { datasRecorrenciaMapa, type RecorrenciaMapa, type ConflitoMapa } from '@/lib/recorrencia-mapa';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AlertCircle, AlertTriangle, Ban, PackageCheck, BookOpen, Building2, CalendarPlus, Check, ChevronDown, Clock, Plus, UserRound, UsersRound, X } from 'lucide-react';
import { RoleSistema } from '@/lib/admin-auth';
import { materiasBase } from '@/lib/materia-aula';
import {
    formatarDataBR,
    AlunoAdmin,
    ProfessorAdmin,
    TemaClasses,
    UnidadeAdmin,
} from './types';

const HORAS_INICIO = Array.from({ length: 15 }, (_, i) =>
    String(8 + i).padStart(2, '0')
);
const MINUTOS_PASSO = ['00', '10', '20', '30', '40', '50'];

const HORAS_BLOQUEIO = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTOS_BLOQUEIO = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));
const DIAS_SEMANA_CURTOS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;

function removerAcentos(texto: string): string {
    return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function compararAlunosPorNome(a: AlunoAdmin, b: AlunoAdmin): number {
    const nomeA = (a.nome_aluno ?? '').trim();
    const nomeB = (b.nome_aluno ?? '').trim();
    const baseA = removerAcentos(nomeA);
    const baseB = removerAcentos(nomeB);
    const iniciaComLetraA = /^[a-zA-Z]/.test(baseA);
    const iniciaComLetraB = /^[a-zA-Z]/.test(baseB);

    if (iniciaComLetraA !== iniciaComLetraB) {
        return iniciaComLetraA ? -1 : 1;
    }

    if (iniciaComLetraA) {
        const comparacao = nomeA.localeCompare(nomeB, 'pt-BR', { sensitivity: 'base' });
        return comparacao !== 0 ? comparacao : a.id - b.id;
    }

    const limpoA = nomeA.replace(/^#+\s*/, '').trim();
    const limpoB = nomeB.replace(/^#+\s*/, '').trim();
    const comparacaoSimbolo = limpoA.localeCompare(limpoB, 'pt-BR', { sensitivity: 'base' });
    if (comparacaoSimbolo !== 0) return comparacaoSimbolo;

    const comparacaoOriginal = nomeA.localeCompare(nomeB, 'pt-BR', { sensitivity: 'base' });
    return comparacaoOriginal !== 0 ? comparacaoOriginal : a.id - b.id;
}

function formatarDiaSemanaCurto(dataISO: string): string {
    if (!/^20\d{2}-\d{2}-\d{2}$/.test(dataISO)) return '';
    const bruto = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'UTC' })
        .format(new Date(dataISO + 'T12:00:00Z'))
        .replace(/\.$/, '');
    return bruto ? bruto.charAt(0).toUpperCase() + bruto.slice(1) : '';
}

function calcularHorarioFim(hora: string, minuto: string, duracaoMinutos: number): string {
    const inicioTotal = Number(hora) * 60 + Number(minuto);
    if (!Number.isFinite(inicioTotal)) return '';
    const fimTotal = (inicioTotal + duracaoMinutos) % (24 * 60);
    const hFim = String(Math.floor(fimTotal / 60)).padStart(2, '0');
    const mFim = String(fimTotal % 60).padStart(2, '0');
    return `${hFim}:${mFim}`;
}

function Linha({ icone, tom, children }: { icone: ReactNode; tom: 'azul' | 'indigo' | 'ambar' | 'verde'; children: ReactNode }) {
    return <div className={css.linha}><span className={css.iconeCampo} data-tom={tom} aria-hidden="true">{icone}</span>{children}</div>;
}

function SeletorNumerico({ rotulo, valor, onChange, children }: {
    rotulo: string;
    valor: string | number;
    onChange: (valor: string) => void;
    children: ReactNode;
}) {
    return <span className={css.seletorNumerico}>
        <select aria-label={rotulo} className={css.campo} value={valor} onChange={(e) => onChange(e.target.value)}>
            {children}
        </select>
        <ChevronDown size={14} aria-hidden="true" />
    </span>;
}

export default function ModalNovoAgendamentoR4({
                                                   aberto, naRecepcao = false,
                                                   onFecharAction,
                                                   modoInicial = 'aula',
                                                   escuro,
                                                   roleUsuario,
                                                   professorTravadoId,
                                                   unidadeInicialId,
                                                   professorInicialId,
                                                   dataInicial,
                                                   horaInicial = '08:00',
                                                   unidades,
                                                   professores,
                                                   alunos,
                                                   onSucessoAction,
                                               }: {
    aberto: boolean;
    naRecepcao?: boolean;
    onFecharAction: () => void;
    modoInicial?: 'aula' | 'bloqueio';
    escuro: boolean;
    roleUsuario: RoleSistema;
    professorTravadoId?: number | null;
    unidadeInicialId: number;
    professorInicialId: number;
    dataInicial: string;
    horaInicial?: string;
    unidades: UnidadeAdmin[];
    professores: ProfessorAdmin[];
    alunos: AlunoAdmin[];
    onSucessoAction: () => Promise<void>;
    classes: TemaClasses;
}) {
    const reduzirRecepcao = useReducedMotion();
    const textoR4 = useTextoR4();
    const tituloId = useId();
    const dialogo = useRef<HTMLDialogElement>(null);
    const confirmacao = useRef<HTMLButtonElement>(null);
    const initializedForOpenRef = useRef(false);
    const envio = useRef(false);
    const ehProfessor = roleUsuario === 'professor';
    const { cfg, carregado, erro: erroOperacao } = useOperacaoR4();
    const podeAgendar = podeOperacao(cfg, roleUsuario, 'agenda');
    const [acompanhamento, setAcompanhamento] = useState(false);

    const [modo, setModo] = useState<'aula' | 'bloqueio'>(
        podeAgendar ? modoInicial : 'bloqueio'
    );
    const [unidadeId, setUnidadeId] = useState<number>(unidadeInicialId);
    const [professorId, setProfessorId] = useState<number>(
        ehProfessor && professorTravadoId ? professorTravadoId : professorInicialId
    );
    const [materia, setMateria] = useState<string>('');
    const [data, setData] = useState<string>(dataInicial);
    const [hora, setHora] = useState<string>('08');
    const [minuto, setMinuto] = useState<string>('00');

    const [duracaoHoras, setDuracaoHoras] = useState<number>(1);
    const [duracaoMinutos, setDuracaoMinutos] = useState<number>(40);
    const [duracaoBloqueio, setDuracaoBloqueio] = useState(60);
    const [motivoBloqueio, setMotivoBloqueio] = useState('Indisponível');
    const [descricaoBloqueio, setDescricaoBloqueio] = useState('');
    const [semanasBloqueio, setSemanasBloqueio] = useState(1);
    const [revisaoBloqueio, setRevisaoBloqueio] = useState<{ urgente: boolean } | null>(null);
    const [grupoAberto, setGrupoAberto] = useState(false);
    const [historicoAberto, setHistoricoAberto] = useState(false);
    const [autorizacao, setAutorizacao] = useState<{ chave: string; modalidade: 'antecipado' | 'pospago_boleto' }>();
    const [etapaFinanceira, setEtapaFinanceira] = useState<string>();
    const dialogoFinanceiro = useRef<HTMLDialogElement>(null);
    const [cotacaoAntecipado, setCotacaoAntecipado] = useState<CotacaoAntecipado[]>();
    const [planoAntecipado, setPlanoAntecipado] = useState<{ chave: string; itens: PlanoAntecipado[] }>();
    const [cotandoAntecipado, setCotandoAntecipado] = useState(false);
    const [saldoRecorrenciaInsuficiente, setSaldoRecorrenciaInsuficiente] = useState('');
    const [mesesSemCobertura, setMesesSemCobertura] = useState<{ chave: string; meses: { mes: string; minutos: number }[] }>();
    const [consultaPacote, setConsultaPacote] = useState<{ chave: string; saldos?: Record<number, SaldoPacoteAluno> }>();
    const [revisaoPacote, setRevisaoPacote] = useState(0);
    useEffect(() => {
        const atualizarPacote = () => setRevisaoPacote(valor => valor + 1);
        window.addEventListener(eventoPacotesR4, atualizarPacote);
        return () => window.removeEventListener(eventoPacotesR4, atualizarPacote);
    }, []);
    const [modoRecorrencia, setModoRecorrencia] = useState<RecorrenciaMapa['modo']>('unica');
    const [diasRecorrencia, setDiasRecorrencia] = useState<number[]>([]);
    const [ateRecorrencia, setAteRecorrencia] = useState('');
    const [anoRecorrencia, setAnoRecorrencia] = useState(false);
    const [revisaoDatas, setRevisaoDatas] = useState<{
        chave: string;
        livres: string[];
        selecionadas: string[];
        conflitos: ConflitoMapa[];
    } | null>(null);
    const [buscaAluno, setBuscaAluno] = useState<string>('');
    const [alunoId, setAlunoId] = useState<number>(0);
    const [alunosAdicionais, setAlunosAdicionais] = useState<number[]>([]);
    const [historico, setHistorico] = useState<{
        alunoId: number; aulas?: { id: number; data: string; materia: string; professor: string | null }[]; erro?: boolean;
    }>();
    useEffect(() => {
        if (!aberto || !alunoId) return;
        const pedido = new AbortController();
        fetch('/api/admin/agendamentos?historicoAluno=' + alunoId, { signal: pedido.signal, cache: 'no-store' })
            .then(async (resposta) => {
                if (!resposta.ok) throw new Error('Histórico indisponível');
                const { aulas } = await resposta.json();
                if (!pedido.signal.aborted) setHistorico({ alunoId, aulas });
            })
            .catch(() => {
                if (!pedido.signal.aborted) setHistorico({ alunoId, erro: true });
            });
        return () => pedido.abort();
    }, [aberto, alunoId]);

    const [cadastroRapido, setCadastroRapido] = useState<boolean>(false);
    const [novoAlunoNome, setNovoAlunoNome] = useState<string>('');
    const [novoRespNome, setNovoRespNome] = useState<string>('');
    const [novoTelefone, setNovoTelefone] = useState<string>('');
    const [novoColegio, setNovoColegio] = useState<string>('');
    const [novoSerie, setNovoSerie] = useState<string>('');
    const [listaAberta, setListaAberta] = useState(false);
    const [opcaoAtiva, setOpcaoAtiva] = useState(0);
    const listaId = useId();
    const [colegios, setColegios] = useState<{ id: number; nome: string }[]>([]);
    const [colegioId, setColegioId] = useState('');
    const [criarColegio, setCriarColegio] = useState(false);
    const [erroColegios, setErroColegios] = useState(false);

    useEffect(() => {
        if (!aberto || !cadastroRapido) return;
        const pedido = new AbortController();
        fetch('/api/admin/colegios?lista=agendamento', { signal: pedido.signal, cache: 'no-store' })
            .then(async (resposta) => {
                if (!resposta.ok) throw new Error('Colégios indisponíveis');
                const dados = await resposta.json();
                if (!pedido.signal.aborted) {
                    setColegios(dados.colegios);
                    setErroColegios(false);
                }
            }).catch(() => { if (!pedido.signal.aborted) setErroColegios(true); });
        return () => pedido.abort();
    }, [aberto, cadastroRapido]);

    const [salvando, setSalvando] = useState<boolean>(false);
    const [erro, setErro] = useState<string | null>(null);

    const aguardandoPermissao = ehProfessor && !carregado && !erroOperacao;
    const bloqueio = modo === 'bloqueio' || !podeAgendar;

    useLayoutEffect(() => {
        if (!aberto) {
            initializedForOpenRef.current = false;
            return;
        }
        if (aguardandoPermissao || initializedForOpenRef.current) return;
        initializedForOpenRef.current = true;

        const unidadeAlvo = unidadeInicialId || unidades[0]?.id || 0;
        const unidadePai = unidades.find((u) => u.id === unidadeAlvo)?.unidade_presencial_id;
        const profAlvo = ehProfessor && professorTravadoId ? professorTravadoId : professorInicialId ||
            professores.find((p) => p.ativo && (!unidadeAlvo || p.unidade_id === unidadeAlvo || p.unidade_id === unidadePai))?.id || 0;
        const [h, m] = (horaInicial || '08:00').split(':');
        setModo(podeAgendar ? modoInicial : 'bloqueio');
        setUnidadeId(unidadeAlvo);
        setProfessorId(profAlvo);
        setMateria(materiasBase(professores.find((p) => p.id === profAlvo)?.materias)[0] || '');
        setData(dataInicial);
        setHora(HORAS_BLOQUEIO.includes(h) ? h : '08');
        setMinuto(MINUTOS_BLOQUEIO.includes(m) ? m : '00');
        setDuracaoHoras(1);
        setDuracaoMinutos(40);
        setDuracaoBloqueio(60);
        setSemanasBloqueio(1);
        setMotivoBloqueio('Indisponível');
        setDescricaoBloqueio('');
        setRevisaoBloqueio(null);
        setAcompanhamento(false);
        setAutorizacao(undefined);
        setEtapaFinanceira(undefined);
        setPlanoAntecipado(undefined);
        setCotacaoAntecipado(undefined);
        setSaldoRecorrenciaInsuficiente('');
        setMesesSemCobertura(undefined);
        setConsultaPacote(undefined);
        setModoRecorrencia('unica');
        setDiasRecorrencia([]);
        setAteRecorrencia('');
        setAnoRecorrencia(false);
        setRevisaoDatas(null);
        setAlunoId(0);
        setAlunosAdicionais([]);
        setHistorico(undefined);
        setBuscaAluno('');
        setListaAberta(false);
        setOpcaoAtiva(0);
        setGrupoAberto(false);
        setHistoricoAberto(false);
        setCadastroRapido(false);
        setNovoAlunoNome('');
        setNovoRespNome('');
        setNovoTelefone('');
        setNovoColegio('');
        setNovoSerie('');
        setColegioId('');
        setCriarColegio(false);
        setErro(null);
    }, [aberto, aguardandoPermissao, ehProfessor, podeAgendar, modoInicial, professorTravadoId, unidadeInicialId,
        professorInicialId, dataInicial, horaInicial, unidades, professores]);

    useLayoutEffect(() => {
        if (!aberto) return;
        const elemento = dialogo.current;
        if (elemento && !elemento.open) elemento.showModal();
        return () => elemento?.close();
    }, [aberto]);

    useEffect(() => {
        if (revisaoBloqueio) confirmacao.current?.focus();
    }, [revisaoBloqueio]);

    const alunosOrdenados = useMemo(
        () => [...alunos].sort(compararAlunosPorNome),
        [alunos]
    );

    const competenciaPacote = data.slice(0, 7);
    const chavePacote = aberto && !bloqueio && !cadastroRapido && alunoId && competenciaPacote.length === 7
        ? [alunoId, ...alunosAdicionais].join(',') + ':' + competenciaPacote : '';
    useEffect(() => {
        if (!chavePacote) return;
        const pedido = new AbortController();
        const ids = chavePacote.split(':')[0].split(',');
        const consultas = ids.map(async (id) => {
            const query = new URLSearchParams({ pacoteAluno: id, mes: competenciaPacote });
            const resposta = await fetch('/api/admin/agendamentos?' + query, { signal: pedido.signal, cache: 'no-store' });
            if (!resposta.ok) throw new Error('Saldo indisponível');
            return [Number(id), await resposta.json() as SaldoPacoteAluno] as const;
        });
        Promise.all(consultas)
            .then(saldos => {
                if (!pedido.signal.aborted) setConsultaPacote({ chave: chavePacote, saldos: Object.fromEntries(saldos) });
            }).catch(() => {
                if (!pedido.signal.aborted) setConsultaPacote({ chave: chavePacote });
            });
        return () => pedido.abort();
    }, [alunoId, chavePacote, competenciaPacote, revisaoPacote]);

    const totalMinutos = duracaoHoras * 60 + duracaoMinutos;
    const profSelecionado = professores.find((p) => p.id === professorId);
    function pertenceUnidade(professor: ProfessorAdmin, id: number) {
        return !id || professor.unidade_id === id || professor.unidade_id === unidades.find((u) => u.id === id)?.unidade_presencial_id;
    }

    function trocarProfessor(id: number) {
        setProfessorId(id);
        setMateria(materiasBase(professores.find((p) => p.id === id)?.materias)[0] || '');
    }

    function trocarUnidade(id: number) {
        setUnidadeId(id);
        if (!profSelecionado || !pertenceUnidade(profSelecionado, id)) {
            trocarProfessor(professores.find((p) => p.ativo && pertenceUnidade(p, id))?.id || 0);
        }
    }

    const profsDaUnidade = professores.filter(
        (p) => p.ativo && (p.id === professorId || pertenceUnidade(p, unidadeId))
    );

    const alunoPrincipal = alunosOrdenados.find((aluno) => aluno.id === alunoId);
    const normalizarDadoEscolar = (valor?: string | null) => valor?.trim().toLocaleLowerCase('pt-BR');
    const colegas = alunoPrincipal?.colegio_nome?.trim() && alunoPrincipal?.serie?.trim()
        ? alunosOrdenados.filter((aluno) => aluno.id !== alunoId &&
            normalizarDadoEscolar(aluno.colegio_nome) === normalizarDadoEscolar(alunoPrincipal.colegio_nome) &&
            normalizarDadoEscolar(aluno.serie) === normalizarDadoEscolar(alunoPrincipal.serie))
        : [];
    const termo = buscaAluno.trim().toLocaleLowerCase('pt-BR');
    const telefoneBusca = termo.replace(/\D/g, '');
    const alunosFiltrados = alunosOrdenados.filter((aluno) => !termo ||
        [aluno.nome_aluno, aluno.serie, aluno.colegio_nome, aluno.responsavel_nome]
            .some((valor) => valor?.toLocaleLowerCase('pt-BR').includes(termo)) ||
        (/^[+()\d\s-]+$/.test(termo) && telefoneBusca && aluno.telefone?.replace(/\D/g, '').includes(telefoneBusca)));

    function selecionarAluno(id: number) {
        setAlunoId(id);
        setAutorizacao(undefined);
        setEtapaFinanceira(undefined);
        setPlanoAntecipado(undefined);
        setCotacaoAntecipado(undefined);
        setSaldoRecorrenciaInsuficiente('');
        setMesesSemCobertura(undefined);
        setAlunosAdicionais([]);
        setBuscaAluno('');
        setOpcaoAtiva(0);
        setListaAberta(!id);
        setGrupoAberto(false);
        setHistoricoAberto(false);
    }

    const dataValida = /^20\d{2}-\d{2}-\d{2}$/.test(data);
    const dataMaxRecorrencia = dataValida ? adicionarDiasISO(data, 364) : '';
    const consultaAtual = chavePacote && consultaPacote?.chave === chavePacote ? consultaPacote : undefined;
    const saldoPacote = consultaAtual?.saldos?.[alunoId];
    const minutosRestantes = Math.round((saldoPacote?.aulasRestantes ?? 0) * MINUTOS_POR_CREDITO_AULA);
    const saldoParcial = minutosRestantes > 0 && minutosRestantes < totalMinutos;
    const semCobertura = saldoParcial || saldoPacote?.statusSaldo === 'esgotado' || saldoPacote?.statusSaldo === 'sem_pacote';
    const chaveFinanceira = [chavePacote, data, professorId, unidadeId, hora, minuto, totalMinutos, modoRecorrencia, ateRecorrencia, diasRecorrencia.join(','), anoRecorrencia].join(':');
    const grupoSemCobertura = alunosAdicionais.some(id => {
        const saldo = consultaAtual?.saldos?.[id];
        return saldo && Math.round(saldo.aulasRestantes * MINUTOS_POR_CREDITO_AULA) < totalMinutos;
    });
    const parametrosAula = {
        unidade_id: unidadeId,
        professor_id: professorId,
        aluno_id: cadastroRapido ? null : alunoId,
        alunos_adicionais: cadastroRapido ? [] : alunosAdicionais,
        novo_aluno: cadastroRapido
            ? {
                nome_aluno: novoAlunoNome,
                responsavel_nome: novoRespNome,
                telefone: novoTelefone,
                colegio_id: criarColegio ? null : Number(colegioId),
                novo_colegio: criarColegio ? novoColegio.trim() : null,
                serie: novoSerie,
            }
            : null,
        materia,
        data,
        hora_inicio: `${hora}:${minuto}`,
        duracao_minutos: totalMinutos,
        status: 'agendado',
        acompanhamento,
        usarPacoteMapa: true,

        recorrencia: {
            modo: modoRecorrencia,
            dias: diasRecorrencia,
            ate: anoRecorrencia ? dataMaxRecorrencia : ateRecorrencia,
        },
    };
    const chaveAula = JSON.stringify(parametrosAula);
    const revisaoAtual = revisaoDatas?.chave === chaveAula ? revisaoDatas : null;
    const chavePlano = chaveAula + ':' + (revisaoAtual?.selecionadas.join(',') ?? '');
    const modalidadePagamento = autorizacao?.chave === chavePlano ? autorizacao.modalidade : undefined;
    const planoAtual = planoAntecipado?.chave === chavePlano ? planoAntecipado.itens : undefined;
    const revisaoSemCobertura = mesesSemCobertura?.chave === chaveFinanceira &&
        mesesSemCobertura.meses.some(({ mes, minutos }) =>
            (revisaoAtual?.selecionadas ?? []).filter(dia => dia.startsWith(mes)).length * totalMinutos > minutos);
    const precisaRevisar = modoRecorrencia !== 'unica' && !revisaoAtual;
    const exigeAutorizacao = !bloqueio && !ehProfessor && !acompanhamento &&
        (cadastroRapido || (revisaoAtual ? revisaoSemCobertura : semCobertura || grupoSemCobertura) ||
            saldoRecorrenciaInsuficiente === chaveFinanceira);
    const financeiroAberto = etapaFinanceira === chavePlano && !precisaRevisar && !bloqueio;
    const financeiroIncompleto = exigeAutorizacao &&
        (!modalidadePagamento || modalidadePagamento === 'antecipado' && !planoAtual);
    const alunosDoAtendimento = [alunoId, ...alunosAdicionais].map(id => alunosOrdenados.find(aluno => aluno.id === id));
    useLayoutEffect(() => {
        if (!aberto || !financeiroAberto) return;
        const elemento = dialogoFinanceiro.current;
        if (elemento && !elemento.open) elemento.showModal();
        return () => elemento?.close();
    }, [aberto, financeiroAberto]);

    function voltarAoAtendimento() {
        if (envio.current || cotandoAntecipado) return;
        setEtapaFinanceira(undefined);
        setErro(null);
    }

    async function cotarAntecipado() {
        if (cotandoAntecipado || salvando) return;
        setCotandoAntecipado(true);
        setErro(null);
        try {
            const resposta = await fetch('/api/admin/agendamentos', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...parametrosAula, acao: 'cotarAntecipado',
                    modalidade_pagamento: 'antecipado', datas_confirmadas: revisaoAtual?.selecionadas }),
            });
            const resultado = await resposta.json();
            if (!resposta.ok) throw new Error(resultado.error || 'Não foi possível cotar o pagamento.');
            if (!resultado.cotacao.length) {
                setMesesSemCobertura(undefined);
                setAutorizacao(undefined);
                setEtapaFinanceira(undefined);
                setSaldoRecorrenciaInsuficiente('');
                setRevisaoPacote(valor => valor + 1);
                setErro('O saldo foi atualizado. Confira a cobertura antes de continuar.');
                return;
            }
            setCotacaoAntecipado(resultado.cotacao);
        } catch (falha) {
            setErro(falha instanceof Error ? falha.message : 'Não foi possível cotar o pagamento.');
        } finally {
            setCotandoAntecipado(false);
        }
    }

    const datasPrevistasRecorrencia = modoRecorrencia !== 'unica' && dataValida
        ? datasRecorrenciaMapa(data, parametrosAula.recorrencia)
        : [];
    const totalDatasPrevistas = datasPrevistasRecorrencia.length;

    const horaFimFormatada = calcularHorarioFim(hora, minuto, totalMinutos);
    const faixaHorarioLabel = horaFimFormatada ? `${hora}:${minuto} – ${horaFimFormatada}` : `${hora}:${minuto}`;

    const ocorrenciasRevisao = revisaoAtual
        ? [
            ...revisaoAtual.livres.map((dia) => ({ tipo: 'livre' as const, data: dia })),
            ...revisaoAtual.conflitos.map((conflito) => ({
                tipo: 'conflito' as const,
                data: conflito.data,
                motivo: conflito.motivo,
                ehBloqueio: /bloque/i.test(conflito.motivo),
            })),
        ].sort((a, b) => a.data.localeCompare(b.data))
        : [];

    function alternarDataRevisao(dia: string) {
        if (!revisaoAtual) return;
        const jaSelecionada = revisaoAtual.selecionadas.includes(dia);
        const proximas = jaSelecionada
            ? revisaoAtual.selecionadas.filter((item) => item !== dia)
            : [...revisaoAtual.selecionadas, dia].sort();
        setRevisaoDatas({
            ...revisaoAtual,
            selecionadas: proximas,
        });
    }

    async function handleSalvar(e?: React.FormEvent, registrar = false) {
        e?.preventDefault();
        if (envio.current || aguardandoPermissao || cotandoAntecipado || (financeiroAberto && !registrar)) return;
        if (registrar && (!financeiroAberto || financeiroIncompleto)) return;
        setErro(null);

        if (!professorId) {
            setErro('Selecione o professor.');
            return;
        }
        if (bloqueio) {
            try {
                setRevisaoBloqueio({ urgente: revisarHorarioBloqueio(data, hora + ':' + minuto, duracaoBloqueio) });
            } catch (falha) {
                setErro(falha instanceof Error ? falha.message : 'Confira os dados do bloqueio.');
            }
            return;
        }

        if (totalMinutos < 50 || totalMinutos > 300) {
            setErro('A duração da aula deve ficar entre 50 e 300 minutos.');
            return;
        }

        if (!cadastroRapido && !alunoId) {
            setErro('Selecione um aluno da lista.');
            return;
        }
        if (revisaoAtual && revisaoAtual.selecionadas.length === 0) {
            setErro('Selecione ao menos uma data disponível para agendar.');
            return;
        }
        if (!precisaRevisar && exigeAutorizacao && !registrar) {
            setEtapaFinanceira(chavePlano);
            return;
        }
        envio.current = true;
        setSalvando(true);
        try {
            const dados = parametrosAula;
            const verificar = modoRecorrencia !== 'unica' && !revisaoAtual;
            const res = await fetch('/api/admin/agendamentos', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    ...dados,
                    acao: verificar ? 'preverRecorrencia' : undefined,
                    modalidade_pagamento: !ehProfessor && !acompanhamento
                        ? (!verificar && exigeAutorizacao ? modalidadePagamento : 'pacote') : undefined,
                    pagamento_antecipado: !verificar && exigeAutorizacao && modalidadePagamento === 'antecipado' ? planoAtual : undefined,
                    datas_confirmadas: revisaoAtual?.selecionadas,
                }),
            });
            const json = await res.json();
            if (modoRecorrencia !== 'unica' && ((verificar && res.ok) || Array.isArray(json.conflitos))) {
                const novosConflitos: ConflitoMapa[] = Array.isArray(json.conflitos) ? json.conflitos : [];
                const conflitos: ConflitoMapa[] = [
                    ...(revisaoAtual?.conflitos ?? []).filter((anterior) => !novosConflitos.some((item: ConflitoMapa) => item.data === anterior.data)),
                    ...novosConflitos,
                ];
                const livresFiltradas = (json.livres ?? revisaoAtual?.livres ?? [])
                    .filter((dia: string) => !conflitos.some((item) => item.data === dia));
                const selecionadasBase = revisaoAtual
                    ? revisaoAtual.selecionadas.filter((dia) => livresFiltradas.includes(dia))
                    : livresFiltradas;
                setRevisaoDatas({
                    chave: chaveAula,
                    conflitos,
                    livres: livresFiltradas,
                    selecionadas: selecionadasBase,
                });
                if (Array.isArray(json.mesesSemCobertura)) setMesesSemCobertura({ chave: chaveFinanceira, meses: json.mesesSemCobertura });
                setEtapaFinanceira(undefined);
                if (json.error) setErro(json.error);
                return;
            }
            if (!res.ok) {
                if (json.revisarSaldoPacote) {
                    setSaldoRecorrenciaInsuficiente(chaveFinanceira);
                    setAutorizacao(undefined);
                    setEtapaFinanceira(chavePlano);
                    setPlanoAntecipado(undefined);
                    setRevisaoPacote(valor => valor + 1);
                }
                setErro(json.error || 'Erro ao agendar aula.');
                return;
            }

            window.dispatchEvent(new Event(eventoPacotesR4));
            onFecharAction();
            await onSucessoAction();
        } catch {
            setErro('Não foi possível consultar ou salvar a agenda.');
        } finally {
            envio.current = false;
            setSalvando(false);
        }
    }

    async function confirmarBloqueio() {
        if (envio.current || !revisaoBloqueio) return;
        envio.current = true;
        setSalvando(true);
        setErro(null);
        try {
            await gravarBloqueioR4({ professorId, motivo: motivoBloqueio, descricao: descricaoBloqueio, data,
                hora: hora + ':' + minuto, duracao: duracaoBloqueio, semanas: semanasBloqueio });
        } catch (falha) {
            setErro(falha instanceof Error ? falha.message : 'Falha ao salvar o bloqueio.');
            envio.current = false;
            setSalvando(false);
            return;
        }
        onFecharAction();
        await onSucessoAction().catch(() => undefined);
    }

    function alternarModo(proximo: 'aula' | 'bloqueio') {
        setModo(proximo);
        setErro(null);
        setRevisaoBloqueio(null);
        setListaAberta(false);
    }

    const minutosInicio = bloqueio ? MINUTOS_BLOQUEIO : [...new Set([...MINUTOS_PASSO, minuto])].sort();
    const horasInicio = bloqueio ? HORAS_BLOQUEIO : [...new Set([...HORAS_INICIO, hora])].sort();
    const materias = materiasBase(profSelecionado?.materias);
    const profsDisponiveis = ehProfessor ? professores.filter((p) => p.id === professorTravadoId) : profsDaUnidade;
    const interacao = reduzirRecepcao ? undefined : { scale: 0.97 };

    if (!aberto) return null;

    return <><dialog ref={dialogo} className={css.dialogo} data-tema={escuro ? 'escuro' : 'claro'} data-recepcao={naRecepcao}
        data-modo={bloqueio ? 'bloqueio' : 'aula'}
        aria-labelledby={tituloId} onCancel={(e) => { e.preventDefault(); if (!envio.current) onFecharAction(); }}>
        <motion.form className={css.formulario} onSubmit={(e) => void handleSalvar(e)}
            initial={reduzirRecepcao ? false : { opacity: 0, scale: 0.97, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={reduzirRecepcao ? { duration: 0 } : { type: 'spring', stiffness: 400, damping: 34 }}>
            <header className={css.cabecalho}>
                <span className={css.iconeTitulo} aria-hidden="true">{bloqueio ? <Ban size={17} /> : <CalendarPlus size={17} />}</span>
                <h2 id={tituloId}>{bloqueio ? 'Bloqueio de Agenda' : 'Novo Agendamento'}</h2>
                <motion.button type="button" className={css.botaoIcone} aria-label="Fechar" onClick={onFecharAction}
                    disabled={salvando} whileTap={interacao}><X size={18} aria-hidden="true" /></motion.button>
            </header>

            <fieldset className={css.campos} disabled={salvando || aguardandoPermissao || cotandoAntecipado} aria-busy={salvando || aguardandoPermissao || cotandoAntecipado}>
                {aguardandoPermissao ? <p className={css.aviso} role="status">Verificando permissões da agenda…</p>
                : revisaoBloqueio ? <section className={css.bloco} aria-label="Confirmar bloqueio">
                    {revisaoBloqueio.urgente && <strong>O início escolhido está a menos de 24 horas.</strong>}
                    <p>Os bloqueios devem ser realizados com pelo menos 24 horas de antecedência. Deseja confirmar a criação?</p>
                </section> : <>
                    <Linha tom="azul" icone={<UserRound size={17} />}>
                        <select required aria-label="Professor(a)" className={css.campoLinha} value={professorId || ''} disabled={ehProfessor}
                            onChange={(e) => trocarProfessor(Number(e.target.value))}>
                            <option value="" disabled>Selecione o professor</option>
                            {professorId > 0 && !profsDisponiveis.some((p) => p.id === professorId)
                                && <option value={professorId}>{profSelecionado?.nome || 'Professor indisponível'}</option>}
                            {profsDisponiveis.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
                        </select>
                        {!ehProfessor && professorId > 0 && <button type="button" className={css.botaoIcone}
                            aria-label="Limpar professor" title="Trocar professor" onClick={() => trocarProfessor(0)}>
                            <X size={15} aria-hidden="true" />
                        </button>}
                    </Linha>

                    {!bloqueio && <>
                        <div className={css.escolhaAluno} onBlur={(e) => {
                            if (!e.currentTarget.contains(e.relatedTarget)) setListaAberta(false);
                        }}>
                            <Linha tom="indigo" icone={<UsersRound size={17} />}>
                                {cadastroRapido ? <span className={css.textoLinha}>Cadastrar novo aluno</span> :
                                    <input role="combobox" aria-label="Selecione o aluno" aria-expanded={listaAberta}
                                        aria-controls={listaAberta ? listaId : undefined} aria-autocomplete="list"
                                        aria-activedescendant={listaAberta && alunosFiltrados[opcaoAtiva] ? listaId + '-' + opcaoAtiva : undefined}
                                        autoComplete="off" placeholder="Selecione o aluno" className={css.campoLinha}
                                        value={alunoPrincipal?.nome_aluno ?? buscaAluno}
                                        onFocus={() => { if (!alunoId) setListaAberta(true); }}
                                        onClick={() => { if (!alunoId) setListaAberta(true); }}
                                        onChange={(e) => { selecionarAluno(0); setBuscaAluno(e.target.value); }}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Escape' && listaAberta) {
                                                e.preventDefault();
                                                setListaAberta(false);
                                            }
                                            if (!alunoId && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
                                                e.preventDefault();
                                                setListaAberta(true);
                                                const indice = Math.max(0, Math.min(alunosFiltrados.length - 1,
                                                    opcaoAtiva + (e.key === 'ArrowDown' ? 1 : -1)));
                                                setOpcaoAtiva(indice);
                                                document.getElementById(listaId + '-' + indice)?.scrollIntoView({ block: 'nearest' });
                                            }
                                            if (e.key === 'Enter' && listaAberta) {
                                                e.preventDefault();
                                                const aluno = alunosFiltrados[opcaoAtiva];
                                                if (aluno) selecionarAluno(aluno.id);
                                            }
                                        }} />}
                                {!cadastroRapido && alunoId > 0 && <button type="button" aria-label="Trocar aluno" className={css.botaoIcone}
                                    onClick={(e) => { selecionarAluno(0); e.currentTarget.parentElement?.querySelector('input')?.focus(); }}>
                                    <X size={15} aria-hidden="true" />
                                </button>}
                                <motion.button type="button" className={css.botaoIcone} whileTap={interacao}
                                    aria-label={cadastroRapido ? 'Selecionar aluno já cadastrado' : 'Cadastrar novo aluno'}
                                    title={cadastroRapido ? 'Selecionar aluno já cadastrado' : 'Cadastrar novo aluno'}
                                    onClick={() => { setListaAberta(false); setCadastroRapido((aberto) => !aberto); }}>
                                    {cadastroRapido ? <X size={17} aria-hidden="true" /> : <Plus size={17} aria-hidden="true" />}
                                </motion.button>
                            </Linha>
                            {!cadastroRapido && listaAberta && <ul id={listaId} role="listbox" className={css.listaAlunos}>
                                {alunosFiltrados.length === 0 && <li className={css.itemAluno}>Nenhum aluno encontrado.</li>}
                                {alunosFiltrados.map((aluno, indice) => <li key={aluno.id} id={listaId + '-' + indice}
                                    className={css.itemAluno} role="option" aria-selected={indice === opcaoAtiva}
                                    onMouseDown={(e) => e.preventDefault()} onClick={() => selecionarAluno(aluno.id)}>
                                    {[aluno.nome_aluno, aluno.serie?.trim(), aluno.colegio_nome?.trim()].filter(Boolean).join(' — ')}
                                </li>)}
                            </ul>}
                        </div>

                        {cadastroRapido ? (
                            <div className={css.cadastro}>
                                <input
                                    type="text"
                                    required
                                    value={novoAlunoNome}
                                    onChange={(e) => setNovoAlunoNome(e.target.value)}
                                    placeholder={textoR4("Nome do aluno *")}
                                    className={css.campo}
                                />
                                <input
                                    type="text"
                                    required
                                    value={novoTelefone}
                                    onChange={(e) => setNovoTelefone(e.target.value)}
                                    placeholder={textoR4("WhatsApp c/ DDD *")}
                                    className={css.campo}
                                />
                                <input
                                    type="text"
                                    value={novoRespNome}
                                    onChange={(e) => setNovoRespNome(e.target.value)}
                                    placeholder={textoR4("Nome do responsável")}
                                    className={css.campo}
                                />
                                <select required aria-label="Série" value={novoSerie}
                                    onChange={(e) => setNovoSerie(e.target.value)}
                                    className={css.campo}>
                                    <option value="">Selecione a série</option>
                                    {SERIES_ESCOLARES.map((serie) => <option key={serie}>{serie}</option>)}
                                </select>
                                <div className="flex flex-wrap gap-2 col-span-full">
                                    {criarColegio ? <input required minLength={2} maxLength={180} aria-label="Nome do novo colégio"
                                        value={novoColegio} onChange={(e) => setNovoColegio(e.target.value)} placeholder="Nome do novo colégio"
                                        className={css.campo} /> :
                                        <select required aria-label="Colégio" value={colegioId} onChange={(e) => setColegioId(e.target.value)}
                                            className={css.campo}>
                                            <option value="">Selecione o colégio</option>
                                            {colegios.map((colegio) => <option key={colegio.id} value={colegio.id}>{colegio.nome}</option>)}
                                        </select>}
                                    <button type="button" className="px-2 text-xs font-semibold text-[#1496A1]"
                                        onClick={() => setCriarColegio(!criarColegio)}>
                                        {criarColegio ? 'Usar colégio cadastrado' : '+ Novo colégio'}
                                    </button>
                                    {erroColegios && <p role="alert" className="w-full text-xs text-rose-500">Não foi possível carregar os colégios.</p>}
                                </div>
                            </div>
                        ) : alunoId > 0 && <div className={css.detalhesAluno}>
                            <section className={css.gaveta}>
                                <button type="button" className={css.gatilho} aria-expanded={grupoAberto}
                                    aria-controls={listaId + '-grupo'} onClick={() => setGrupoAberto((v) => !v)}>
                                    Adicionar alunos ao grupo ({alunosAdicionais.length + 1}/4)
                                    <ChevronDown size={15} aria-hidden="true" />
                                </button>
                                {alunosAdicionais.length > 0 && <ul className={css.chips} aria-label="Alunos adicionados">
                                    {alunosAdicionais.map((id) => {
                                        const nome = alunosOrdenados.find((a) => a.id === id)?.nome_aluno || 'Aluno selecionado';
                                        return <li key={id}><button type="button" title={nome} aria-label={'Remover ' + nome}
                                            onClick={() => setAlunosAdicionais((anteriores) => anteriores.filter((aluno) => aluno !== id))}>
                                            <span>{nome}</span><X size={12} aria-hidden="true" /></button></li>;
                                    })}
                                </ul>}
                                <div id={listaId + '-grupo'} className={css.gavetaCorpo} hidden={!grupoAberto}>
                                    {colegas.length > 0 ? <ul className={css.opcoesGrupo}>{colegas.map((aluno) => {
                                        const selecionado = alunosAdicionais.includes(aluno.id);
                                        return <li key={aluno.id}><button type="button" aria-pressed={selecionado}
                                            disabled={!selecionado && alunosAdicionais.length >= 3} onClick={() => setAlunosAdicionais((anteriores) =>
                                                anteriores.includes(aluno.id) ? anteriores.filter((id) => id !== aluno.id)
                                                    : anteriores.length < 3 ? [...anteriores, aluno.id] : anteriores)}>
                                            {selecionado ? <Check size={14} aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}
                                            {aluno.nome_aluno}
                                        </button></li>;
                                    })}</ul> : <p>Nenhum outro aluno da mesma série e colégio.</p>}
                                </div>
                            </section>
                            <section className={css.gaveta}>
                                <button type="button" className={css.gatilho} aria-expanded={historicoAberto}
                                    aria-controls={listaId + '-historico'} onClick={() => setHistoricoAberto((v) => !v)}>
                                    Últimas 5 aulas do aluno <ChevronDown size={15} aria-hidden="true" />
                                </button>
                                <div id={listaId + '-historico'} hidden={!historicoAberto} aria-live="polite" className={css.gavetaCorpo}>
                                    {historico?.alunoId !== alunoId ? 'Buscando histórico…' : historico.erro ? 'Histórico indisponível.'
                                        : historico.aulas?.length ? <ul>{historico.aulas.slice(0, 5).map((aula) =>
                                            <li key={aula.id}>{formatarDataBR(aula.data)} · {aula.materia} · {aula.professor || 'Professor indisponível'}</li>
                                        )}</ul> : 'Nenhuma aula anterior encontrada.'}
                                </div>
                            </section>
                        </div>}

                        <Linha tom="ambar" icone={<BookOpen size={17} />}>
                            <select required aria-label="Matéria" className={css.campoLinha} value={materia} onChange={(e) => setMateria(e.target.value)}>
                                <option value="" disabled>Selecione a matéria</option>
                                {materia && !materias.includes(materia) && <option value={materia}>{materia} (indisponível)</option>}
                                {materias.map((m) => <option key={m} value={m}>{m}</option>)}
                            </select>
                        </Linha>
                    </>}

                    {!ehProfessor && <Linha tom="verde" icone={<Building2 size={17} />}>
                        <select aria-label="Unidade" className={css.campoLinha} required={!bloqueio && cfg.unidadeObrigatoria}
                            value={unidadeId || ''} onChange={(e) => trocarUnidade(Number(e.target.value))}>
                            <option value="">{bloqueio ? 'Todas as unidades' : 'Selecione a unidade'}</option>
                            {unidadeId > 0 && !unidades.some((u) => u.id === unidadeId) && <option value={unidadeId}>Unidade indisponível</option>}
                            {unidades.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
                        </select>
                    </Linha>}

                    {bloqueio ? <motion.div className={css.bloco} key="campos-bloqueio"
                        initial={reduzirRecepcao ? false : { opacity: .65, y: 3 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduzirRecepcao ? 0 : .14 }}>
                        <label>Título do bloqueio<input className={css.campo} required value={motivoBloqueio}
                            onChange={(e) => setMotivoBloqueio(e.target.value)} /></label>
                        <label>Descrição (opcional)<textarea className={css.campo} rows={2} value={descricaoBloqueio}
                            onChange={(e) => setDescricaoBloqueio(e.target.value)} /></label>
                    </motion.div> : cfg.acompanhamento && <label className={css.check}>
                        <input type="checkbox" checked={acompanhamento} onChange={(e) => setAcompanhamento(e.target.checked)} /> Acompanhamento sem cobrança
                    </label>}

                    <div className={css.bloco}>
                        <div className={css.linhaTempo}>
                            <span>Início *</span>
                            <div className={css.horario}>
                                <input type="date" aria-label="Data de início" className={css.campo} required value={data}
                                    min={bloqueio && ehProfessor ? obterAgoraBahia().dataISO : undefined} onChange={(e) => setData(e.target.value)} />
                                <SeletorNumerico rotulo="Hora de início" valor={hora} onChange={setHora}>
                                    {horasInicio.map((h) => <option key={h}>{h}</option>)}
                                </SeletorNumerico>
                                <span aria-hidden="true">:</span>
                                <SeletorNumerico rotulo="Minuto de início" valor={minuto} onChange={setMinuto}>
                                    {minutosInicio.map((m) => <option key={m}>{m}</option>)}
                                </SeletorNumerico>
                            </div>
                        </div>
                        <div className={css.linhaTempo}>
                            <span>Duração *</span>
                            <div className={css.duracao}>
                                <SeletorNumerico rotulo="Horas de duração" valor={bloqueio ? Math.floor(duracaoBloqueio / 60) : duracaoHoras}
                                    onChange={(valor) => bloqueio ? setDuracaoBloqueio(Number(valor) * 60 + duracaoBloqueio % 60) : setDuracaoHoras(Number(valor))}>
                                    {Array.from({ length: bloqueio ? 15 : 6 }, (_, hr) => <option key={hr}>{hr}</option>)}
                                </SeletorNumerico>
                                <span aria-hidden="true">hr</span>
                                <SeletorNumerico rotulo="Minutos de duração" valor={bloqueio ? duracaoBloqueio % 60 : duracaoMinutos}
                                    onChange={(valor) => bloqueio ? setDuracaoBloqueio(Math.floor(duracaoBloqueio / 60) * 60 + Number(valor)) : setDuracaoMinutos(Number(valor))}>
                                    {(bloqueio ? MINUTOS_BLOQUEIO : MINUTOS_PASSO).map((m) => <option key={m} value={Number(m)}>{Number(m)}</option>)}
                                </SeletorNumerico>
                                <span aria-hidden="true">min</span>
                                <output>{bloqueio ? duracaoBloqueio : totalMinutos} min</output>
                            </div>
                        </div>
                    </div>

                    {bloqueio ? <section className={css.bloco}>
                        <label className={css.recorrencia}>Recorrência
                            <select
                                className={`${css.campo} ${css.selectRecorrencia} outline-none focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0`}
                                value={semanasBloqueio}
                                onChange={(e) => setSemanasBloqueio(Number(e.target.value))}
                            >
                                {[1, 2, 4, 8].map((n) => <option key={n} value={n}>{n === 1 ? 'Não se repete' : `Semanalmente por ${n} semanas`}</option>)}
                            </select>
                        </label>
                    </section> : <>
                    <section className={css.bloco}>
                        <label className={css.recorrencia}>Recorrência
                            <select
                                aria-label="Recorrência"
                                value={modoRecorrencia}
                                onChange={(e) => {
                                    const proximoModo = e.target.value as RecorrenciaMapa['modo'];
                                    setModoRecorrencia(proximoModo);
                                    if (dataValida) {
                                        if (!ateRecorrencia || ateRecorrencia < data) {
                                            setAteRecorrencia(adicionarDiasISO(data, 28));
                                        }
                                        if (!diasRecorrencia.length) {
                                            setDiasRecorrencia([new Date(data + 'T12:00:00Z').getUTCDay()]);
                                        }
                                    }
                                }}
                                className={`${css.campo} ${css.selectRecorrencia} outline-none focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0`}
                            >
                                <option value="unica">Não se repete</option>
                                <option value="diaria">Todos os dias</option>
                                <option value="semanal">Toda {dataValida ? new Intl.DateTimeFormat('pt-BR', { weekday: 'long', timeZone: 'UTC' }).format(new Date(data + 'T12:00:00Z')) : 'semana'}</option>
                                <option value="uteis">Dias úteis (seg–sex)</option>
                                <option value="personalizada">Personalizar…</option>
                            </select>
                        </label>

                        <AnimatePresence initial={false}>
                            {modoRecorrencia === 'personalizada' && (
                                <motion.div
                                    key="personalizar-dias"
                                    initial={reduzirRecepcao ? false : { opacity: 0, height: 0 }}
                                    animate={{ opacity: 1, height: 'auto' }}
                                    exit={reduzirRecepcao ? undefined : { opacity: 0, height: 0 }}
                                    transition={{ duration: reduzirRecepcao ? 0 : 0.16, ease: 'easeOut' }}
                                    className="overflow-hidden"
                                >
                                    <div className="pt-1 flex flex-col gap-2">
                                        <span className={`text-xs font-semibold ${escuro ? 'text-slate-300' : 'text-slate-700'}`}>
                                            Repetir em
                                        </span>
                                        <div className="grid grid-cols-7 gap-1.5" role="group" aria-label="Dias da semana para repetir">
                                            {DIAS_SEMANA_CURTOS.map((dia, i) => {
                                                const selecionado = diasRecorrencia.includes(i);
                                                return (
                                                    <motion.button
                                                        key={dia}
                                                        type="button"
                                                        aria-pressed={selecionado}
                                                        whileTap={interacao}
                                                        onClick={() =>
                                                            setDiasRecorrencia((antes) =>
                                                                antes.includes(i) ? antes.filter((n) => n !== i) : [...antes, i].sort((x, y) => x - y)
                                                            )
                                                        }
                                                        className={`h-8 w-full min-w-0 px-0 rounded-lg text-xs font-semibold flex items-center justify-center transition-all select-none outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] ${
                                                            selecionado
                                                                ? 'bg-[#0284C7] text-white border border-[#0284C7] shadow-2xs'
                                                                : escuro
                                                                  ? 'bg-[#151E32] border border-slate-700 text-slate-300 hover:border-slate-500 hover:text-white'
                                                                  : 'bg-white border border-slate-200 text-slate-600 hover:border-slate-300 hover:text-slate-900'
                                                        }`}
                                                    >
                                                        {dia}
                                                    </motion.button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                </motion.div>
                            )}
                        </AnimatePresence>

                        {modoRecorrencia !== 'unica' && (
                            <div
                                className={`mt-3 pt-3 border-t flex flex-col gap-2.5 ${
                                    escuro ? 'border-slate-800' : 'border-slate-200/70'
                                }`}
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <label className="flex items-center gap-2 min-w-0 flex-1 text-xs font-semibold">
                                        <span className={`shrink-0 ${escuro ? 'text-slate-300' : 'text-slate-700'}`}>
                                            Terminar em
                                        </span>
                                        <input
                                            type="date"
                                            aria-label="Terminar em"
                                            required={!anoRecorrencia}
                                            disabled={anoRecorrencia}
                                            min={dataValida ? data : undefined}
                                            max={dataMaxRecorrencia || undefined}
                                            value={anoRecorrencia ? dataMaxRecorrencia : ateRecorrencia}
                                            onChange={(e) => setAteRecorrencia(e.target.value)}
                                            className={`${css.campo} min-w-0 flex-1 text-xs ${
                                                anoRecorrencia ? 'opacity-70 cursor-not-allowed' : ''
                                            }`}
                                        />
                                    </label>
                                    <span
                                        aria-live="polite"
                                        className={`shrink-0 text-xs font-semibold px-2.5 py-1 rounded-lg tabular-nums ${
                                            escuro
                                                ? 'bg-sky-950/60 text-[#38BDF8] border border-sky-800/50'
                                                : 'bg-sky-50 text-[#0284C7] border border-sky-200/70'
                                        }`}
                                    >
                                        {totalDatasPrevistas} {totalDatasPrevistas === 1 ? 'data' : 'datas'}
                                    </span>
                                </div>

                                <label
                                    className={`inline-flex items-center gap-2.5 cursor-pointer select-none text-xs font-medium ${
                                        escuro ? 'text-slate-300' : 'text-slate-700'
                                    }`}
                                >
                                    <span className="relative inline-flex items-center shrink-0">
                                        <input
                                            type="checkbox"
                                            checked={anoRecorrencia}
                                            onChange={(e) => setAnoRecorrencia(e.target.checked)}
                                            className="sr-only peer"
                                        />
                                        <span
                                            aria-hidden="true"
                                            className={`h-4.5 w-8 rounded-full transition-colors duration-200 peer-focus-visible:ring-2 peer-focus-visible:ring-[#38BDF8] ${
                                                anoRecorrencia
                                                    ? 'bg-[#0284C7]'
                                                    : escuro
                                                      ? 'bg-slate-700'
                                                      : 'bg-slate-300'
                                            }`}
                                        />
                                        <span
                                            aria-hidden="true"
                                            className={`pointer-events-none absolute left-0.5 h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform duration-200 ${
                                                anoRecorrencia ? 'translate-x-3.5' : 'translate-x-0'
                                            }`}
                                        />
                                    </span>
                                    <span>Preencher as próximas 52 semanas</span>
                                </label>
                            </div>
                        )}
                    </section>

                    {alunoPrincipal && chavePacote && !acompanhamento && <motion.div
                        key={chavePacote + ':' + (saldoParcial ? 'parcial' : saldoPacote?.statusSaldo ?? (consultaAtual ? 'erro' : 'consulta'))}
                        initial={reduzirRecepcao ? false : { opacity: 0, y: 3 }}
                        animate={{ opacity: 1, y: 0 }} transition={{ duration: reduzirRecepcao ? 0 : 0.16 }}
                        aria-live="polite">
                        {!saldoPacote ? <p className={'rounded-xl border px-3.5 py-2 text-xs ' + tonsSaldoPacote.sem_pacote}>
                            {consultaAtual ? 'Saldo do pacote indisponível.' : 'Consultando saldo do pacote…'}
                            {consultaAtual && <button type="button" className="ml-2 font-bold underline"
                                onClick={() => setRevisaoPacote(valor => valor + 1)}>Consultar novamente</button>}
                        </p> : semCobertura ? <div className={'grid gap-2 rounded-xl border px-3.5 py-2.5 ' + (saldoParcial ? tonsSaldoPacote.acabando : tonsSaldoPacote.esgotado)}>
                            <p className="flex items-center gap-2 text-xs font-semibold">
                                <AlertCircle size={16} className="shrink-0" aria-hidden="true" />
                                {saldoParcial
                                    ? 'Saldo parcial: resta ' + formatarCreditosAula(saldoPacote.aulasRestantes) + ' aula (' + minutosRestantes + ' min) no pacote'
                                    : saldoPacote.totalPacote > 0 ? 'Pacote esgotado (0/' + saldoPacote.totalPacote + ' aulas restantes)' : 'Sem pacote ativo'}
                            </p>
                        </div> : <div className={'flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 ' + tonsSaldoPacote[saldoPacote.statusSaldo]}>
                            <div className="flex min-w-0 items-center gap-2">
                                <PackageCheck size={18} className="shrink-0" aria-hidden="true" />
                                <div><p className="text-sm font-bold">Pacote {saldoPacote.totalPacote} {saldoPacote.totalPacote === 1 ? 'Aula' : 'Aulas'}</p>
                                    <p className="text-xs tabular-nums">{formatarCreditosAula(saldoPacote.aulasRealizadas)} realizadas · {formatarCreditosAula(saldoPacote.aulasAgendadas)} agendadas na grade</p>
                                </div>
                            </div>
                            <span className="rounded-lg border border-current/20 px-2.5 py-1 text-xs font-bold tabular-nums">
                                {formatarCreditosAula(saldoPacote.aulasRestantes)}/{saldoPacote.totalPacote} restantes
                            </span>
                        </div>}
                    </motion.div>}

                    <AnimatePresence initial={false}>
                        {revisaoAtual && (
                            <motion.section
                                key="painel-revisao-datas"
                                initial={reduzirRecepcao ? false : { opacity: 0, y: 4 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={reduzirRecepcao ? undefined : { opacity: 0, y: 4 }}
                                transition={{ duration: reduzirRecepcao ? 0 : 0.16, ease: 'easeOut' }}
                                className={css.bloco}
                                aria-label="Revisão da recorrência"
                            >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                        <strong className="text-xs font-bold">
                                            {revisaoAtual.selecionadas.length} de {revisaoAtual.livres.length}{' '}
                                            {revisaoAtual.livres.length === 1 ? 'data selecionada' : 'datas selecionadas'}
                                        </strong>
                                        {revisaoAtual.conflitos.length > 0 && (
                                            <span
                                                className={`text-[11px] font-semibold px-2 py-0.5 rounded-md tabular-nums ${
                                                    escuro
                                                        ? 'bg-amber-950/70 text-amber-300 border border-amber-800/50'
                                                        : 'bg-amber-50 text-amber-700 border border-amber-200'
                                                }`}
                                            >
                                                {revisaoAtual.conflitos.length}{' '}
                                                {revisaoAtual.conflitos.length === 1 ? 'impedimento' : 'impedimentos'}
                                            </span>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-2.5">
                                        {revisaoAtual.livres.length > 1 && (
                                            <button
                                                type="button"
                                                disabled={salvando}
                                                className={`text-xs font-semibold transition-colors ${
                                                    escuro ? 'text-[#38BDF8] hover:text-sky-300' : 'text-[#0284C7] hover:text-sky-800'
                                                }`}
                                                onClick={() =>
                                                    setRevisaoDatas({
                                                        ...revisaoAtual,
                                                        selecionadas:
                                                            revisaoAtual.selecionadas.length === revisaoAtual.livres.length
                                                                ? []
                                                                : [...revisaoAtual.livres],
                                                    })
                                                }
                                            >
                                                {revisaoAtual.selecionadas.length === revisaoAtual.livres.length
                                                    ? 'Desmarcar'
                                                    : 'Marcar todas'}
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            disabled={salvando}
                                            className={`text-xs underline transition-all duration-150 active:scale-[0.98] ${
                                                escuro ? 'text-slate-300 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                                            }`}
                                            onClick={() => {
                                                setRevisaoDatas(null);
                                                setErro(null);
                                            }}
                                        >
                                            Alterar
                                        </button>
                                    </div>
                                </div>

                                {ocorrenciasRevisao.length === 0 ? (
                                    <p className={`text-xs py-1 ${escuro ? 'text-slate-400' : 'text-slate-500'}`}>
                                        Nenhuma data encontrada para os dias escolhidos. Altere o horário, o período ou os dias da semana.
                                    </p>
                                ) : (
                                    <ul
                                        className={`max-h-52 overflow-y-auto rounded-lg border divide-y ${
                                            escuro
                                                ? 'bg-[#151E32] border-slate-800 divide-slate-800/80'
                                                : 'bg-white border-slate-200 divide-slate-100'
                                        }`}
                                    >
                                        {ocorrenciasRevisao.map((item) => {
                                            const diaSemana = formatarDiaSemanaCurto(item.data);
                                            if (item.tipo === 'livre') {
                                                const marcada = revisaoAtual.selecionadas.includes(item.data);
                                                return (
                                                    <li key={'livre-' + item.data}>
                                                        <label
                                                            className={`flex items-center justify-between gap-2.5 px-2.5 py-2 cursor-pointer transition-colors ${
                                                                marcada
                                                                    ? escuro
                                                                        ? 'hover:bg-slate-800/60'
                                                                        : 'hover:bg-sky-50/50'
                                                                    : 'opacity-60'
                                                            }`}
                                                        >
                                                            <div className="flex items-center gap-2.5 min-w-0">
                                                                <input
                                                                    type="checkbox"
                                                                    checked={marcada}
                                                                    disabled={salvando}
                                                                    onChange={() => alternarDataRevisao(item.data)}
                                                                    className="h-3.5 w-3.5 rounded shrink-0 accent-[#0284C7]"
                                                                />
                                                                <div className="min-w-0 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs">
                                                                    <span className="font-semibold tabular-nums">
                                                                        {formatarDataBR(item.data)}
                                                                    </span>
                                                                    {diaSemana && (
                                                                        <span className={escuro ? 'text-slate-400' : 'text-slate-500'}>
                                                                            · {diaSemana}
                                                                        </span>
                                                                    )}
                                                                    <span
                                                                        className={`inline-flex items-center gap-1 tabular-nums ${
                                                                            escuro ? 'text-slate-400' : 'text-slate-500'
                                                                        }`}
                                                                    >
                                                                        <Clock size={11} aria-hidden="true" />
                                                                        {faixaHorarioLabel}
                                                                    </span>
                                                                </div>
                                                            </div>
                                                            <span
                                                                className={`shrink-0 text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                                                                    marcada
                                                                        ? escuro
                                                                            ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-800/50'
                                                                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
                                                                        : escuro
                                                                          ? 'bg-slate-800 text-slate-400'
                                                                          : 'bg-slate-100 text-slate-500'
                                                                }`}
                                                            >
                                                                {marcada ? 'Disponível' : 'Ignorada'}
                                                            </span>
                                                        </label>
                                                    </li>
                                                );
                                            }

                                            return (
                                                <li
                                                    key={'conflito-' + item.data + item.motivo}
                                                    className={`flex items-start justify-between gap-2.5 px-2.5 py-2 ${
                                                        escuro ? 'bg-slate-900/40' : 'bg-slate-50/70'
                                                    }`}
                                                >
                                                    <div className="flex items-start gap-2.5 min-w-0">
                                                        <span
                                                            aria-hidden="true"
                                                            className={`mt-0.5 shrink-0 ${
                                                                item.ehBloqueio ? 'text-rose-500' : 'text-amber-500'
                                                            }`}
                                                        >
                                                            {item.ehBloqueio ? <Ban size={13} /> : <AlertTriangle size={13} />}
                                                        </span>
                                                        <div className="min-w-0 flex flex-col gap-0.5 text-xs">
                                                            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                                                <span className="font-semibold tabular-nums">
                                                                    {formatarDataBR(item.data)}
                                                                </span>
                                                                {diaSemana && (
                                                                    <span className={escuro ? 'text-slate-400' : 'text-slate-500'}>
                                                                        · {diaSemana}
                                                                    </span>
                                                                )}
                                                                <span className={`tabular-nums ${escuro ? 'text-slate-400' : 'text-slate-500'}`}>
                                                                    · {faixaHorarioLabel}
                                                                </span>
                                                            </div>
                                                            <span
                                                                className={`text-[11px] leading-snug ${
                                                                    escuro ? 'text-slate-400' : 'text-slate-600'
                                                                }`}
                                                            >
                                                                {item.motivo}
                                                            </span>
                                                        </div>
                                                    </div>
                                                    <span
                                                        className={`shrink-0 text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                                                            item.ehBloqueio
                                                                ? escuro
                                                                    ? 'bg-rose-950/70 text-rose-300 border border-rose-800/50'
                                                                    : 'bg-rose-50 text-rose-700 border border-rose-200/80'
                                                                : escuro
                                                                  ? 'bg-amber-950/70 text-amber-300 border border-amber-800/50'
                                                                  : 'bg-amber-50 text-amber-700 border border-amber-200/80'
                                                        }`}
                                                    >
                                                        {item.ehBloqueio ? 'Bloqueio' : 'Conflito'}
                                                    </span>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                )}
                            </motion.section>
                        )}
                    </AnimatePresence>
                    </>}
                </>}
                {erro && <p className={css.aviso} role="alert">{erro}</p>}
            </fieldset>

            <footer className={css.rodape}>
                {revisaoBloqueio ? <>
                    <motion.button ref={confirmacao} type="button" className={css.primario} disabled={salvando} whileTap={interacao}
                        onClick={() => void confirmarBloqueio()}>{salvando ? 'Salvando…' : 'Confirmar bloqueio'}</motion.button>
                    <button type="button" className={css.modo} disabled={salvando} onClick={() => { setRevisaoBloqueio(null); setErro(null); }}>Voltar</button>
                </> : <>
                    <motion.button type="submit" className={css.primario} whileTap={interacao}
                        disabled={salvando || cotandoAntecipado || aguardandoPermissao || (!bloqueio && revisaoAtual?.selecionadas.length === 0)}>
                        {salvando ? 'Salvando…' : bloqueio ? 'Salvar bloqueio' : modoRecorrencia === 'unica'
                            ? 'Criar atendimento' : revisaoAtual ? 'Criar datas disponíveis' : 'Revisar datas'}
                    </motion.button>
                    <div className={css.modos} role="group" aria-label="Tipo de marcação">
                        <button type="button" className={css.modo} aria-pressed={!bloqueio}
                            disabled={salvando || aguardandoPermissao || !podeAgendar} onClick={() => alternarModo('aula')}>Agendar aula</button>
                        <button type="button" className={css.modo} data-modo="bloqueio" aria-pressed={bloqueio}
                            disabled={salvando || aguardandoPermissao} onClick={() => alternarModo('bloqueio')}>Bloqueio de agenda</button>
                    </div>
                </>}
            </footer>
        </motion.form>
    </dialog>
    {financeiroAberto && createPortal(<dialog ref={dialogoFinanceiro} aria-labelledby={tituloId + '-financeiro'}
        onCancel={evento => { evento.preventDefault(); voltarAoAtendimento(); }}
        className="m-auto w-[min(94vw,520px)] max-w-none overflow-visible rounded-2xl bg-transparent p-0 backdrop:bg-slate-950/55">
        <motion.div initial={reduzirRecepcao ? false : { opacity: 0, scale: .98, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ duration: reduzirRecepcao ? 0 : .23, ease: 'easeOut' }}
            className={'flex max-h-[85dvh] flex-col gap-3 overflow-y-auto rounded-2xl border border-sky-500/30 p-4 shadow-2xl sm:p-5 ' +
                (escuro ? 'bg-[#151E32] text-slate-100 [color-scheme:dark]' : 'bg-white text-slate-950')}>
            <h2 id={tituloId + '-financeiro'} className="text-lg font-bold">Autorização financeira</h2>
            {cadastroRapido ? <p className="text-sm">{novoAlunoNome || 'Novo aluno'}</p> :
                <ul className="grid gap-1 text-sm">{alunosDoAtendimento.map(aluno => {
                    if (!aluno) return null;
                    const saldo = consultaAtual?.saldos?.[aluno.id];
                    return <li key={aluno.id} className="flex flex-wrap justify-between gap-x-2 rounded-lg bg-sky-500/5 px-3 py-2">
                        <strong>{aluno.nome_aluno}</strong>
                        {!revisaoAtual && saldo && <span>{Math.round(saldo.aulasRestantes * MINUTOS_POR_CREDITO_AULA) >= totalMinutos
                            ? 'Cobertura disponível' : 'Saldo insuficiente'}</span>}
                    </li>;
                })}</ul>}
            {revisaoAtual && <p className="text-xs">A autorização considera as {revisaoAtual.selecionadas.length} datas selecionadas.</p>}
            <fieldset className="grid gap-2" disabled={salvando}>
                <legend className="sr-only">Forma de pagamento</legend>
                {!cadastroRapido && <motion.button type="button" whileTap={interacao}
                    disabled={cotandoAntecipado || salvando}
                    onClick={() => void cotarAntecipado()}
                    className={'rounded-xl border p-3 text-left text-sm motion-safe:transition-colors hover:border-sky-500 ' +
                        (modalidadePagamento === 'antecipado' && planoAtual ? 'border-sky-500 bg-sky-500/10' : 'border-slate-400/40')}>
                    <strong className="block">
                        {cotandoAntecipado ? 'Calculando pagamento…' : modalidadePagamento === 'antecipado' && planoAtual
                            ? 'Editar pagamento antecipado' : 'Registrar pagamento antecipado'}
                    </strong>
                    <span className="text-xs">{modalidadePagamento === 'antecipado' && planoAtual
                        ? reaisCaixa(planoAtual.reduce((total, item) => total +
                            (item.tipo === 'pacote' ? cotarPacote(item.aulas, item.base).total : item.avulso), 0))
                        : 'Pacote de aulas ou aula avulsa antecipada.'}</span>
                </motion.button>}
                {cadastroRapido && <p className="text-xs">Para lançar um antecipado, selecione um aluno cadastrado com responsável vinculado.</p>}
                <motion.label whileTap={interacao}
                    className={'flex cursor-pointer items-start gap-3 rounded-xl border p-3 motion-safe:transition-colors ' +
                        (modalidadePagamento === 'pospago_boleto' ? 'border-sky-500 bg-sky-500/10' : 'border-slate-400/40 hover:border-sky-500')}>
                    <input type="radio" name="modalidade_pagamento" value="pospago_boleto"
                        className="mt-1 accent-sky-600" checked={modalidadePagamento === 'pospago_boleto'}
                        onChange={() => setAutorizacao({ chave: chavePlano, modalidade: 'pospago_boleto' })} />
                    <span><strong className="block text-sm">Autorizar agendamento pós-pago (Boleto)</strong>
                        <span className="text-xs">Será cobrado no mês posterior via boleto bancário.</span></span>
                </motion.label>
            </fieldset>
            {erro && <p className="rounded-lg border border-sky-500/30 bg-sky-500/10 p-2 text-sm" role="alert">{erro}</p>}
            <footer className="flex flex-wrap justify-end gap-2">
                <motion.button type="button" className="rounded-xl border border-slate-500/40 px-4 py-2 text-sm font-semibold transition-colors hover:bg-sky-500/10 disabled:opacity-50" whileTap={interacao}
                    disabled={salvando || cotandoAntecipado} onClick={voltarAoAtendimento}>Voltar</motion.button>
                <motion.button type="button" className="rounded-xl bg-[#0369A1] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#075985] disabled:opacity-50" whileTap={interacao}
                    disabled={financeiroIncompleto || salvando || cotandoAntecipado}
                    onClick={() => void handleSalvar(undefined, true)}>{salvando ? 'Registrando.' : 'Registrar aula'}</motion.button>
            </footer>
        </motion.div>
    </dialog>, document.body)}
    {cotacaoAntecipado && createPortal(<ModalPagamentoAntecipadoR4 cotacao={cotacaoAntecipado} escuro={escuro}
        inicial={planoAtual} onFechar={() => setCotacaoAntecipado(undefined)} onConfirmar={itens => {
            setPlanoAntecipado({ chave: chavePlano, itens });
            setAutorizacao({ chave: chavePlano, modalidade: 'antecipado' });
            setCotacaoAntecipado(undefined);
        }} />, document.body)}
    </>;
}
