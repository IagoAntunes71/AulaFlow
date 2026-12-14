'use client';
import { motion, useReducedMotion } from 'motion/react';
import { gravarBloqueioR4, revisarHorarioBloqueio } from './ModalBloqueioR4';
import css from './ModalNovoAgendamentoR4.module.css';
import { useOperacaoR4 } from './OperacaoPainelR4';
import { SERIES_ESCOLARES } from '@/lib/cliente-helpers';
import { podeOperacao } from '@/lib/operacao-r4';
import { useTextoR4 } from '@/components/TextosInterfaceR4';


import { adicionarDiasISO, obterAgoraBahia } from '@/lib/horarios-reforco';
import type { RecorrenciaMapa, ConflitoMapa } from '@/lib/recorrencia-mapa';
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Ban, BookOpen, Building2, CalendarPlus, Check, ChevronDown, Plus, UserRound, UsersRound, X } from 'lucide-react';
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
    const [reservaSemCobertura, setReservaSemCobertura] = useState(false);
    const [modoRecorrencia, setModoRecorrencia] = useState<RecorrenciaMapa['modo']>('unica');
    const [diasRecorrencia, setDiasRecorrencia] = useState<number[]>([]);
    const [ateRecorrencia, setAteRecorrencia] = useState('');
    const [anoRecorrencia, setAnoRecorrencia] = useState(false);
    const [revisaoDatas, setRevisaoDatas] = useState<{ chave: string; livres: string[]; conflitos: ConflitoMapa[] } | null>(null);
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
        setReservaSemCobertura(false);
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

    if (!aberto) return null;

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

    const alunoPrincipal = alunos.find((aluno) => aluno.id === alunoId);
    const normalizarDadoEscolar = (valor?: string | null) => valor?.trim().toLocaleLowerCase('pt-BR');
    const colegas = alunoPrincipal?.colegio_nome?.trim() && alunoPrincipal?.serie?.trim()
        ? alunos.filter((aluno) => aluno.id !== alunoId &&
            normalizarDadoEscolar(aluno.colegio_nome) === normalizarDadoEscolar(alunoPrincipal.colegio_nome) &&
            normalizarDadoEscolar(aluno.serie) === normalizarDadoEscolar(alunoPrincipal.serie))
        : [];
    const termo = buscaAluno.trim().toLocaleLowerCase('pt-BR');
    const telefoneBusca = termo.replace(/\D/g, '');
    const alunosFiltrados = alunos.filter((aluno) => !termo ||
        [aluno.nome_aluno, aluno.serie, aluno.colegio_nome, aluno.responsavel_nome]
            .some((valor) => valor?.toLocaleLowerCase('pt-BR').includes(termo)) ||
        (/^[+()\d\s-]+$/.test(termo) && telefoneBusca && aluno.telefone?.replace(/\D/g, '').includes(telefoneBusca)));

    function selecionarAluno(id: number) {
        setAlunoId(id);
        setAlunosAdicionais([]);
        setBuscaAluno('');
        setOpcaoAtiva(0);
        setListaAberta(!id);
        setGrupoAberto(false);
        setHistoricoAberto(false);
    }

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
        reservaSemCobertura,
        recorrencia: { modo: modoRecorrencia, dias: diasRecorrencia,
            ate: anoRecorrencia ? adicionarDiasISO(data, 364) : ateRecorrencia },
    };
    const chaveAula = JSON.stringify(parametrosAula);
    const revisaoAtual = revisaoDatas?.chave === chaveAula ? revisaoDatas : null;

    async function handleSalvar(e: React.FormEvent) {
        e.preventDefault();
        if (envio.current || aguardandoPermissao) return;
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
        envio.current = true;
        setSalvando(true);
        try {
            const dados = parametrosAula;
            const verificar = modoRecorrencia !== 'unica' && !revisaoAtual;
            const res = await fetch('/api/admin/agendamentos', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...dados, acao: verificar ? 'preverRecorrencia' : undefined,
                    datas_confirmadas: revisaoAtual?.livres }),
            });
            const json = await res.json();
            if (modoRecorrencia !== 'unica' && (verificar && res.ok || Array.isArray(json.conflitos))) {
                const conflitos: ConflitoMapa[] = [
                    ...(revisaoAtual?.conflitos ?? []).filter((anterior) => !json.conflitos.some((item: ConflitoMapa) => item.data === anterior.data)),
                    ...json.conflitos,
                ];
                setRevisaoDatas({ chave: chaveAula, conflitos, livres: (json.livres ?? revisaoAtual?.livres ?? [])
                    .filter((dia: string) => !conflitos.some((item) => item.data === dia)) });
                if (json.error) setErro(json.error);
                return;
            }
            if (!res.ok) {
                setErro(json.error || 'Erro ao agendar aula.');
                return;
            }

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

    return <dialog ref={dialogo} className={css.dialogo} data-tema={escuro ? 'escuro' : 'claro'} data-recepcao={naRecepcao}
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

            <fieldset className={css.campos} disabled={salvando || aguardandoPermissao} aria-busy={salvando || aguardandoPermissao}>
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
                                        const nome = alunos.find((a) => a.id === id)?.nome_aluno || 'Aluno selecionado';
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
                            <select className={css.campo} value={semanasBloqueio} onChange={(e) => setSemanasBloqueio(Number(e.target.value))}>
                                {[1, 2, 4, 8].map((n) => <option key={n} value={n}>{n === 1 ? 'Não se repete' : `Semanalmente por ${n} semanas`}</option>)}
                            </select>
                        </label>
                    </section> : <>
                    <section className={css.bloco}>
                        <label className={css.recorrencia}>Recorrência
                            <select aria-label="Recorrência" value={modoRecorrencia} onChange={(e) => {
                                setModoRecorrencia(e.target.value as RecorrenciaMapa['modo']);
                                if (!ateRecorrencia || ateRecorrencia < data) setAteRecorrencia(adicionarDiasISO(data, 28));
                                if (!diasRecorrencia.length) setDiasRecorrencia([new Date(data + 'T12:00:00Z').getUTCDay()]);
                            }} className={css.campo}>
                                <option value="unica">Não se repete</option>
                                <option value="diaria">Todos os dias</option>
                                <option value="semanal">Toda {data ? new Intl.DateTimeFormat('pt-BR', { weekday: 'long', timeZone: 'UTC' }).format(new Date(data + 'T12:00:00Z')) : 'semana'}</option>
                                <option value="uteis">Dias úteis (seg–sex)</option>
                                <option value="personalizada">Personalizar…</option>
                            </select>
                        </label>
                        {modoRecorrencia === 'personalizada' && <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold">Repetir em</span>
                            {['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'].map((dia, i) => <button key={dia} type="button"
                                aria-pressed={diasRecorrencia.includes(i)}
                                className="rounded-full border px-2.5 py-1.5 text-xs transition-colors duration-200 ease-in-out aria-pressed:bg-sky-700 aria-pressed:text-white"
                                onClick={() => setDiasRecorrencia((antes) => antes.includes(i) ? antes.filter((n) => n !== i) : [...antes, i])}>{dia}</button>)}
                        </div>}
                        {modoRecorrencia !== 'unica' && <>
                            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={anoRecorrencia}
                                onChange={(e) => setAnoRecorrencia(e.target.checked)} /> Preencher as próximas 52 semanas</label>
                            {!anoRecorrencia && <label className="flex items-center justify-between gap-3 text-sm">Terminar em
                                <input type="date" required min={data} max={adicionarDiasISO(data,364)} value={ateRecorrencia}
                                    onChange={(e) => setAteRecorrencia(e.target.value)} className={css.campo} />
                            </label>}
                        </>}
                    </section>
                        {!ehProfessor && modoRecorrencia === 'unica' && <label className={css.check}>
                            <input type="checkbox" checked={reservaSemCobertura} onChange={(e) => setReservaSemCobertura(e.target.checked)} />
                            Autorizar reserva sem cobertura se a aula for pré-paga
                        </label>}
                    {revisaoAtual && <section className={css.bloco} aria-label="Revisão da recorrência">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <strong>{revisaoAtual.livres.length} {revisaoAtual.livres.length === 1 ? 'data disponível' : 'datas disponíveis'}</strong>
                            <button type="button" disabled={salvando} className="text-xs underline transition-all duration-150 active:scale-[0.98]"
                                onClick={() => { setRevisaoDatas(null); setErro(null); }}>Alterar ou consultar de novo</button>
                        </div>
                        <p className="max-h-24 overflow-auto text-xs">{revisaoAtual.livres.map(formatarDataBR).join(' · ') || 'Altere o horário ou os dias da semana para tentar novamente.'}</p>
                        {revisaoAtual.conflitos.length > 0 && <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-2 text-sm">
                            <strong>Datas em conflito não serão criadas</strong>
                            <ul className="max-h-32 overflow-auto">{revisaoAtual.conflitos.map(({ data, motivo }) =>
                                <li key={data + motivo}>{formatarDataBR(data)} · {motivo}</li>)}</ul>
                        </div>}
                    </section>}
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
                        disabled={salvando || aguardandoPermissao || (!bloqueio && revisaoAtual?.livres.length === 0)}>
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
    </dialog>;
}
