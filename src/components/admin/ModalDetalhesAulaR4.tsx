'use client';
import FinanceiroAulaMapaR4 from './FinanceiroAulaMapaR4';
import SeletorStatusAulaR4, { STATUS_USADOS_MAPA } from './SeletorStatusAulaR4';
import { useOperacaoR4 } from './OperacaoPainelR4';
import { podeOperacao } from '@/lib/operacao-r4';
import { useTextoR4 } from '@/components/TextosInterfaceR4';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowLeft, Bell, BookOpen, Building2, Calendar, ChevronRight, Clock3, GraduationCap, History, MessageSquare, Send, Paperclip, Pencil, Trash2, User, Wallet, X } from 'lucide-react';
import type { RoleSistema } from '@/lib/admin-auth';
import { LISTA_STATUS_AULA_R4, normalizarStatusAulaR4 } from '@/lib/agenda-status-r4';
import { filtrarMateriasVisiveis, formatarTelefone } from '@/lib/cliente-helpers';
import { materiaAposentada, materiaBase, materiasBase, rotuloMateriaAula } from '@/lib/materia-aula';
import { horaParaMinutos } from '@/lib/horarios-reforco';
import { formatarDataBR, obterIniciais, type AgendamentoAdmin, type AlunoAdmin, type ProfessorAdmin, type UnidadeAdmin } from './types';
import { lerEvolucao, montarEvolucao, TOPICOS_EVOLUCAO } from '@/lib/evolucao-modelo';
import css from './DetalhesAula.module.css';

type Tela = 'detalhes' | 'editar' | 'agenda' | 'observacoes' | 'anexos' | 'historico' | 'excluir' | 'feedback' | 'historicoAluno' | 'financeiro' | 'confirmacaoWhatsApp' | 'lembreteWhatsApp';
type Anexo = { id: number; nome: string; tamanho: number };
type Evento = { id: string; acao: string; responsavel: string; criado_em: string; campos: string[] };
import { AlcaGavetaProfessor, classeGavetaProfessor } from './MovimentoInicioProfessor';

type Props = {
    gaveta?: boolean;
    aula: AgendamentoAdmin | null;
    roleUsuario: RoleSistema;
    unidades: UnidadeAdmin[];
    professores: ProfessorAdmin[];
    alunos: AlunoAdmin[];
    escuro: boolean;
    origemControle?: boolean;
    iniciarNoHistorico?: boolean;
    iniciarNoFeedback?: boolean;
    onFecharAction: () => void;
    onAtualizadoAction: () => Promise<void>;
    onNotificarAlteracaoAction?: (subtitulo: string) => void;
};

const titulos: Record<Tela, string> = {
    detalhes: 'Detalhes do agendamento', editar: 'Editar agendamento', agenda: 'Editar agenda',
    observacoes: 'Observações', anexos: 'Anexos da aula', historico: 'Histórico do atendimento',
    financeiro: 'Valores e financeiro', confirmacaoWhatsApp: 'Enviar confirmação', lembreteWhatsApp: 'Enviar lembrete',
    excluir: 'Excluir agendamento', feedback: 'Feedback da Aula', historicoAluno: 'Histórico do aluno',
};
type ConfirmacaoProfessor = 'realizar' | 'feedback';
const transicaoConfirmacao = ' transition-all duration-150 ease-out active:scale-[0.98]';

const nomesCampos: Record<string, string> = {
    professor_id: 'Professor', unidade_id: 'Unidade', aluno_id: 'Aluno', materia: 'Matéria',
    data: 'Data', hora_inicio: 'Início', hora_fim: 'Término', duracao_minutos: 'Duração',
    observacoes: 'Observações', feedback_professor: 'Feedback', status: 'Status',
    notificado_whatsapp: 'Notificação por WhatsApp', excluido_em: 'Exclusão',
    aluno_nome: 'Nome do aluno', responsavel_nome: 'Responsável', aluno_telefone: 'Telefone',
    colegio_nome: 'Colégio', serie: 'Série',
};

function duracaoReal(aula: AgendamentoAdmin) {
    const diferenca = horaParaMinutos(aula.hora_fim || '') - horaParaMinutos(aula.hora_inicio);
    return diferenca > 0 ? diferenca : aula.duracao_minutos || 100;
}

function montarFormulario(aula: AgendamentoAdmin) {
    return {
        unidade_id: aula.unidade_id, professor_id: aula.professor_id, aluno_id: aula.aluno_id ?? 0,
        materia: materiaBase(aula.materia), data: aula.data, hora_inicio: aula.hora_inicio?.slice(0, 5) || '08:00',
        duracao_minutos: duracaoReal(aula),
    };
}

function Linha({ titulo, descricao, icone, onClick, perigo = false }: {
    titulo: string; descricao?: string; icone: ReactNode; onClick: () => void; perigo?: boolean;
}) {
    return <button type="button" className={css.linha + ' transition-all duration-150 ease-out active:scale-[0.98]'} data-perigo={perigo} onClick={onClick}>
        <span className={css.icone}>{icone}</span>
        <span><strong>{titulo}</strong>{descricao && <small>{descricao}</small>}</span>
        <ChevronRight className={css.seta} />
    </button>;
}

export default function ModalDetalhesAulaR4(props: Props) {
    return props.aula ? <Detalhes key={props.aula.id} {...props} inicial={props.aula} /> : null;
}

const estadosLembrete: Record<string, string> = {
    em_envio: 'Enviando ao CRM', enviado_ao_crm: 'Enviado ao CRM', entregue: 'Entregue',
    erro: 'Falha no envio', obsoleto: 'Aula alterada antes do envio',
};

interface LembreteAula {
    destino: string | null;
    versao: string;
    disponivel: boolean;
    ultimo?: { estado: string; erro?: string | null };
}

function Detalhes({
    inicial,
    gaveta,
    roleUsuario,
    unidades,
    professores,
    alunos,
    escuro,
    origemControle = false,
    iniciarNoHistorico,
    iniciarNoFeedback,
    onFecharAction,
    onAtualizadoAction,
    onNotificarAlteracaoAction,
}: Props & { inicial: AgendamentoAdmin }) {
    void iniciarNoHistorico;
    const textoR4 = useTextoR4();
    const [aula, setAula] = useState(inicial);
    const [tela, setTela] = useState<Tela>(
        iniciarNoFeedback ? 'feedback' : 'detalhes'
    );
    const [form, setForm] = useState(() => montarFormulario(inicial));
    const [observacoes, setObservacoes] = useState(inicial.observacoes || '');
    const [copiaFeedback, setCopiaFeedback] = useState('');
    const [permissaoFeedback, setPodeEditarFeedback] = useState(false);
    const [acessoAgenda, setAcessoAgenda] = useState(false);
    const [acessoAnexo, setAcessoAnexo] = useState(false);
    const [topicos, setTopicos] = useState(() => lerEvolucao(inicial.feedback_professor || ''));
    const [jornada, setJornada] = useState<{
        aulaIniciadaEm?: string; podeIniciar?: boolean;
        evolucao?: { tem_destino: boolean; estado?: string; envio_interrompido?: boolean };
        historicoAluno?: { id: number; data: string; materia: string; professor?: string; evolucao?: string }[];
    }>({});
    const [anexos, setAnexos] = useState<Anexo[]>([]);
    const [historico, setHistorico] = useState<Evento[]>([]);
    const [lembrete, setLembrete] = useState<LembreteAula | null>(null);
    const [aviso, setAviso] = useState('');
    const [erro, setErro] = useState('');
    const [enviandoWhatsApp, setEnviandoWhatsApp] = useState<'enviarLembrete' | 'enviarConfirmacao' | null>(null);
    const [ocupado, setOcupado] = useState(false);
    const [carregando, setCarregando] = useState(true);
    const dialogo = useRef<HTMLDialogElement>(null);
    const dialogoConfirmacao = useRef<HTMLDialogElement>(null);
    const corpo = useRef<HTMLDivElement>(null);
    const [confirmacao, setConfirmacao] = useState<ConfirmacaoProfessor | null>(null);
    const url = '/api/admin/agendamentos?id=' + inicial.id;
    const { cfg } = useOperacaoR4();
    const professor = roleUsuario === 'professor';
    const podeEditarFeedback = !origemControle && permissaoFeedback && (!professor || !aula.feedback_professor?.trim());
    const podeEditar = !aula.excluido_em && podeOperacao(cfg, roleUsuario, 'agenda') && (!professor || acessoAgenda);
    const podeAnexar = !aula.excluido_em && podeOperacao(cfg, roleUsuario, 'anexos') && (!professor || acessoAnexo);
    const status = normalizarStatusAulaR4(aula.status);
    const telaWhatsApp = tela === 'confirmacaoWhatsApp' || tela === 'lembreteWhatsApp';
    const revisandoConfirmacao = tela === 'confirmacaoWhatsApp';
    const destino = professores.find((p) => p.id === form.professor_id);
    const materias = materiasBase([...(destino ? filtrarMateriasVisiveis(destino.materias) : []), form.materia]);
    const professoresUnidade = professores.filter((p) => p.ativo || p.id === aula.professor_id);

    useEffect(() => {
        const elemento = dialogo.current;
        if (elemento && !elemento.open) elemento.showModal();
        return () => elemento?.close();
    }, []);

    useEffect(() => {
        const elemento = dialogoConfirmacao.current;
        if (confirmacao && elemento && !elemento.open) elemento.showModal();
        return () => elemento?.close();
    }, [confirmacao]);

    useEffect(() => {
        if (corpo.current) corpo.current.scrollTop = 0;
    }, [tela]);

    useEffect(() => {
        const controlador = new AbortController();
        fetch(url, { cache: 'no-store', signal: controlador.signal })
            .then(async (res) => {
                const dados = await res.json();
                if (!res.ok) throw new Error(dados.error);
                if (controlador.signal.aborted) return;
                setAula({ ...inicial, ...dados.aula });
                setPodeEditarFeedback(dados.podeEditarFeedback === true);
                setAcessoAgenda(dados.podeEditarAgenda === true);
                setAcessoAnexo(dados.podeAnexar === true);
                setTopicos(lerEvolucao(dados.aula.feedback_professor || ''));
                setJornada(dados);
                setHistorico(dados.historico);
                setLembrete(dados.lembrete);
                setAnexos(dados.anexos);
            })
            .catch((e: Error) => { if (!controlador.signal.aborted) setErro(e.message || 'Falha ao carregar a aula.'); })
            .finally(() => { if (!controlador.signal.aborted) setCarregando(false); });
        return () => controlador.abort();
    }, [url, inicial]);

    async function enviarWhatsApp(acao: 'enviarLembrete' | 'enviarConfirmacao') {
        if (!lembrete?.destino || ocupado) return;
        setEnviandoWhatsApp(acao);
        setOcupado(true);
        setErro('');
        setAviso('');
        try {
            const resposta = await fetch('/api/admin/agendamentos', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ acao, id: aula.id, destino: lembrete.destino, versao: lembrete.versao }),
            });
            const dados = await resposta.json();
            if (!resposta.ok) throw new Error(dados.error);
            setTela('detalhes');
            if (acao === 'enviarLembrete') {
                setLembrete({ ...lembrete, ultimo: { estado: dados.estado } });
            } else {
                setAviso('Pedido de confirmação enviado ao CRM. A aula será confirmada quando o responsável responder.');
            }
        } catch (falha) {
            setErro(falha instanceof Error ? falha.message : 'Não foi possível enviar a mensagem.');
        } finally {
            setEnviandoWhatsApp(null);
            setOcupado(false);
        }
    }

    function abrir(destinoTela: Tela) {
        setErro('');
        if (destinoTela === 'feedback') {
            setCopiaFeedback('');
            setTopicos(lerEvolucao(aula.feedback_professor || ''));
        }
        if (destinoTela === 'agenda') setForm(montarFormulario(aula));
        if (destinoTela === 'observacoes') setObservacoes(aula.observacoes || '');
        setTela(destinoTela);
    }

    async function alterar(
        opcoes: RequestInit,
        mensagem: string,
        proxima?: Tela,
        caminho = url,
        subtituloToast?: string
    ) {
        setOcupado(true);
        setErro('');
        setAviso('');
        try {
            const resposta = await fetch(caminho, opcoes);
            const resultado = await resposta.json();
            if (!resposta.ok) throw new Error(resultado.error || 'Não foi possível salvar a alteração.');
            if (resultado.status) setAula((anterior) => ({ ...anterior, status: resultado.status }));
            if (proxima) setTela(proxima);
            setAviso(resultado.aviso || mensagem);
            if (subtituloToast) {
                onNotificarAlteracaoAction?.(subtituloToast);
            }
            const [atualizacao] = await Promise.allSettled([
                fetch(url, { cache: 'no-store' }).then(async (res) => {
                    if (!res.ok) throw new Error();
                    const dados = await res.json();
                    setAula((anterior) => ({ ...anterior, ...dados.aula }));
                    setPodeEditarFeedback(dados.podeEditarFeedback === true);
                    setHistorico(dados.historico);
                    setJornada(dados);
                    setLembrete(dados.lembrete);
                    setAnexos(dados.anexos);
                }),
                onAtualizadoAction(),
            ]);
            if (atualizacao.status === 'rejected') setAviso('Alteração salva. Reabra a aula para atualizar os detalhes.');
        } catch (e) {
            setErro(e instanceof Error ? e.message : 'Falha na conexão.');
        } finally {
            setOcupado(false);
        }
    }

    function salvar(campos: object, mensagem: string, proxima?: Tela, subtituloToast?: string) {
        return alterar({
            method: 'PATCH', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: aula.id, ...campos }),
        }, mensagem, proxima, url, subtituloToast);
    }

    function salvarAgenda(e: FormEvent) {
        e.preventDefault();
        if (form.duracao_minutos < 10 || form.duracao_minutos > 300) {
            setErro('A duração precisa ficar entre 10 e 300 minutos.');
            return;
        }
        const transferiuProfessor = form.professor_id !== aula.professor_id;
        const novoProfessor = transferiuProfessor
            ? professores.find((p) => p.id === form.professor_id)
            : undefined;
        const subtituloToast = transferiuProfessor
            ? `Transferido para ${novoProfessor?.nome || 'novo professor'}.`
            : 'Agendamento atualizado.';
        const campos = { ...form, aluno_id: form.aluno_id && form.aluno_id !== aula.aluno_id ? form.aluno_id : undefined };
        void salvar(campos, subtituloToast, 'detalhes', subtituloToast);
    }

    async function confirmarExclusaoAula() {
        if (ocupado) return;
        setOcupado(true);
        setErro('');
        setAviso('');
        try {
            const resposta = await fetch(url, { method: 'DELETE' });
            const resultado = await resposta.json().catch(() => ({}));
            if (!resposta.ok) throw new Error(resultado.error || 'Não foi possível excluir o agendamento.');
            onNotificarAlteracaoAction?.('Agendamento excluído.');
            onFecharAction();
            await onAtualizadoAction();
        } catch (e) {
            setErro(e instanceof Error ? e.message : 'Falha na conexão.');
            setOcupado(false);
        }
    }

    function adicionarArquivo(arquivo: File | undefined) {
        if (!arquivo) return;
        if (arquivo.size > 2 * 1024 * 1024 || arquivo.size === 0) {
            setErro('Selecione um arquivo de até 2 MB.');
            return;
        }
        const dados = new FormData();
        dados.append('arquivo', arquivo);
        void alterar({ method: 'PUT', body: dados }, 'Anexo adicionado.');
    }

    const noHistorico = tela === 'historico';
    const volta = tela === 'detalhes' || (iniciarNoFeedback && tela === 'feedback') ? onFecharAction :
        () => abrir(!professor && (['agenda', 'observacoes', 'excluir', 'feedback', 'financeiro'].includes(tela) ||
            (tela === 'anexos' && podeEditar)) ? 'editar' : 'detalhes');
    const desabilitado = ocupado || carregando;

    const vaiEnviarFeedback = Boolean(jornada.evolucao?.tem_destino);
    const realizando = confirmacao === 'realizar';

    function fecharConfirmacao() {
        dialogoConfirmacao.current?.close();
        setConfirmacao(null);
    }

    function confirmarAcao() {
        if (!confirmacao || desabilitado) return;
        fecharConfirmacao();
        if (realizando) {
            setTopicos(lerEvolucao(aula.feedback_professor || ''));
            void salvar({ status: 'realizado' }, aula.feedback_professor?.trim()
                ? 'Aula marcada como realizada. Você pode revisar o feedback ou voltar à agenda.'
                : 'Aula marcada como realizada. Você pode preencher o feedback agora ou voltar e preencher depois.', 'feedback');
        } else {
            void salvar({ evolucao_topicos: topicos }, 'Feedback salvo.');
        }
    }

    return (
        <dialog
            ref={dialogo}
            className={css.dialogo + (gaveta ? ' ' + classeGavetaProfessor : '') + ' transition-all duration-150 ease-out motion-safe:starting:open:scale-95 motion-safe:starting:open:opacity-0'}
            data-tema={escuro ? 'escuro' : 'claro'}
            data-lateral={!gaveta && noHistorico}
            aria-labelledby="r4-detalhes-titulo"
            onClick={(e) => {
                if (e.target === e.currentTarget && (noHistorico || !ocupado) && !confirmacao) {
                    onFecharAction();
                }
            }}
            onCancel={(e) => {
                e.preventDefault();
                if (noHistorico) {
                    onFecharAction();
                    return;
                }
                if (!ocupado && !confirmacao) volta();
            }}
        >
            {gaveta && <AlcaGavetaProfessor fechar={onFecharAction} ocupado={ocupado || !!confirmacao} />}
            <div className={css.interno}>
                <header className={css.cabecalho}>
                    <span className={css.avatar}>{tela === 'detalhes' ? obterIniciais(aula.nome_aluno || 'R4') :
                        noHistorico ? <History /> : <Pencil />}</span>
                    <div>
                        {tela === 'detalhes' && <small>{textoR4("R4 ·") + ' '}{textoR4(titulos[tela])}</small>}
                        <h2 id="r4-detalhes-titulo">{tela === 'detalhes' ? aula.nome_aluno : textoR4(titulos[tela])}</h2>
                        <p className={tela === 'detalhes' ? css.escola : undefined}>{(tela === 'detalhes' ? [aula.serie_aluno, aula.colegio_aluno] : [aula.nome_aluno, rotuloMateriaAula(aula.materia, duracaoReal(aula))]).filter(Boolean).join(' · ')}</p>
                    </div>
                    <button
                        type="button"
                        className={css.fechar}
                        aria-label={textoR4("Fechar agendamento")}
                        onClick={onFecharAction}
                        disabled={!noHistorico && ocupado}
                    >
                        <X />
                    </button>
                </header>

                <div ref={corpo} className={css.corpo}>
                    {erro && <p className={css.erro} role="alert">{erro}</p>}
                    {aviso && <p className={css.aviso} role="status">{aviso}</p>}
                    {tela === 'detalhes' && <>
                        {aula.observacoes?.trim() && <section className={css.observacao}>
                            <div className="flex items-center justify-between gap-2">
                                <strong className="flex items-center gap-2"><BookOpen size={15} /> Observações</strong>
                                {podeEditar && <button type="button" aria-label="Editar observações" disabled={desabilitado}
                                    className="rounded p-1 transition-colors duration-200 hover:bg-amber-500/15 active:scale-[0.98]"
                                    onClick={() => abrir('observacoes')}><Pencil size={15} /></button>}
                            </div>
                            <p>{aula.observacoes}</p>
                        </section>}
                        <section className={css.ficha}>
                            <div className={css.profissional}>
                                <Dado icone={<GraduationCap />} cor="teal" titulo={textoR4("Professor")} valor={aula.professor_nome} />
                                <SeletorStatusAulaR4 valor={status} rotulo={textoR4('Status da aula')} cores={cfg.status}
                                    disabled={desabilitado || Boolean(aula.excluido_em)}
                                    opcoes={LISTA_STATUS_AULA_R4.filter((item) => item.valor === status ||
                                        (STATUS_USADOS_MAPA.includes(item) && cfg.status[item.valor]?.ativo && (!professor || item.valor === 'realizado')))
                                        .map((item) => ({ ...item, rotulo: textoR4(item.rotulo) }))}
                                    onChange={(novoStatus) => {
                                        if (professor && novoStatus === 'realizado') setConfirmacao('realizar');
                                        else void salvar({ status: novoStatus }, 'Status atualizado.');
                                    }} />
                            </div>
                            <div className={css.grade}>
                                <Dado icone={<Calendar />} cor="azul" titulo={textoR4("Data")} valor={formatarDataBR(aula.data)} />
                                <Dado icone={<Clock3 />} cor="teal" titulo={textoR4("Horário")} valor={
                                    (aula.hora_inicio || '—') + (aula.hora_fim ? ' – ' + aula.hora_fim : '') + ' (' + duracaoReal(aula) + ' min)'} />
                                <Dado icone={<BookOpen />} cor="violeta" titulo={textoR4("Matéria")} valor={rotuloMateriaAula(aula.materia, duracaoReal(aula))} />
                                <Dado icone={<Building2 />} cor="coral" titulo={textoR4("Unidade")} valor={aula.unidade_nome} />
                            </div>
                        </section>
                        {aula.whatsapp_link_aula && <p className={css.contato}><strong>Enviar link da aula para</strong>{' '}{aula.whatsapp_link_aula}</p>}
                        {(aula.nome_responsavel || aula.whatsapp_responsavel) && <p className={css.contato}>
                            <strong>{textoR4("Responsável")}</strong> {[aula.nome_responsavel, aula.whatsapp_responsavel].filter(Boolean).join(' · ')}
                        </p>}
                        {!origemControle && lembrete?.disponivel && ['agendado', 'confirmado'].includes(status) && (
                            <section className={css.ficha + ' flex flex-wrap items-center justify-between gap-3 p-3'}>
                                <div className="flex min-w-0 items-center gap-3">
                                    <span className={css.icone} aria-hidden="true"><Bell /></span>
                                    <div className="min-w-0">
                                        <strong className="block text-sm">Lembrete por WhatsApp</strong>
                                        <p className={css.mudo + ' text-xs'}>
                                            {!lembrete.destino && 'Cadastre um WhatsApp válido para enviar.'}
                                        </p>
                                    </div>
                                </div>
                                {lembrete.destino && (
                                    <button type="button" disabled={ocupado}
                                        className={css.secundario + ' transition-all duration-150 ease-out active:scale-[0.98] hover:brightness-110 hover:shadow-md'}
                                        onClick={() => abrir('lembreteWhatsApp')}>
                                        {enviandoWhatsApp === 'enviarLembrete' ? 'Enviando…' : 'Enviar lembrete'}
                                    </button>
                                )}
                                {lembrete.ultimo && (
                                    <p role="status" className="w-full border-t border-[var(--linha)] pt-2 text-xs text-[var(--mudo)]">
                                        {estadosLembrete[lembrete.ultimo.estado]}
                                        {lembrete.ultimo.erro && ' · ' + lembrete.ultimo.erro}
                                    </p>
                                )}
                            </section>
                        )}
                        <div className={css.lista}>
                            {professor && jornada.evolucao && <>
                                {jornada.aulaIniciadaEm ? <p className={css.contato}>Aula iniciada às {new Intl.DateTimeFormat('pt-BR', {
                                    hour: '2-digit', minute: '2-digit', timeZone: 'America/Bahia',
                                }).format(new Date(jornada.aulaIniciadaEm))}</p> : jornada.podeIniciar && (
                                    <Linha titulo="Iniciar aula" icone={<Clock3 />} onClick={() => {
                                        if (!ocupado) void salvar({ acao: 'iniciarAula' }, 'Início da aula registrado.');
                                    }} />
                                )}
                                <Linha titulo={aula.feedback_professor?.trim() ? 'Ver feedback' : 'Feedback da Aula'} icone={<MessageSquare />} onClick={() => abrir('feedback')} />
                                {aula.aluno_id && <Linha titulo="Histórico do aluno" icone={<History />} onClick={() => abrir('historicoAluno')} />}
                            </>}
                            {!professor && <Linha titulo={textoR4("Histórico do atendimento")} icone={<History />} onClick={() => abrir('historico')} />}
                            {professor && podeEditar && <Linha titulo={textoR4("Observações")}
                                icone={<BookOpen />} onClick={() => abrir('observacoes')} />}
                            {(professor || !podeEditar) && (anexos.length > 0 || podeAnexar) && <Linha titulo={textoR4("Anexos da aula")} icone={<Paperclip />} onClick={() => abrir('anexos')} />}
                        </div>
                    </>}

                    {tela === 'editar' && <>
                        <div className={css.lista}>
                            {podeEditar && <>
                            <Linha titulo={textoR4("Editar agenda")} descricao={textoR4("Professor, unidade, aluno, matéria e horário")} icone={<Calendar />} onClick={() => abrir('agenda')} />
                            {!professor && <Linha titulo="Valores e financeiro" descricao="Recebimento, cobrança e repasse"
                                icone={<Wallet />} onClick={() => abrir('financeiro')} />}
                            <Linha titulo={textoR4("Observações")} descricao={textoR4("Assuntos e anotações da aula")} icone={<BookOpen />} onClick={() => abrir('observacoes')} />
                            <Linha titulo={textoR4("Anexos")} descricao={anexos.length ? anexos.length + ' arquivo(s)' : textoR4("Materiais, arquivos e documentos")} icone={<Paperclip />} onClick={() => abrir('anexos')} />
                            {!origemControle && !professor && lembrete?.disponivel && lembrete.destino && status === 'agendado' && <Linha
                                titulo="Enviar confirmação" descricao="WhatsApp com opções de resposta" icone={<Send />} onClick={() => abrir('confirmacaoWhatsApp')} />}
                            </>}
                            <Linha titulo={textoR4("Feedback da aula")}
                                descricao={textoR4(podeEditarFeedback ? 'Registrar o feedback' : 'Consultar o feedback do professor')}
                                icone={<MessageSquare />} onClick={() => abrir('feedback')} />
                            {!professor && <Linha titulo={textoR4("Histórico do atendimento")}
                                descricao={textoR4("Log de alterações, status e transferências")}
                                icone={<History />} onClick={() => abrir('historico')} />}
                        </div>
                        {podeEditar && !professor && <div className={css.lista}>
                            <Linha titulo={textoR4("Excluir agendamento")} descricao={textoR4("Remover a aula da grade")} icone={<Trash2 />} perigo onClick={() => abrir('excluir')} />
                        </div>}
                    </>}

                    {tela === 'historicoAluno' && (
                        <ol className={css.historico}>
                            {jornada.historicoAluno?.length ? jornada.historicoAluno.map((registro) => (
                                <li key={registro.id}>
                                    <strong>{registro.materia} · {formatarDataBR(registro.data)}</strong>
                                    <small>{registro.professor}</small>
                                    <p className="whitespace-pre-wrap">{registro.evolucao || 'Evolução ainda não registrada.'}</p>
                                </li>
                            )) : <li>Nenhuma aula realizada anterior encontrada.</li>}
                        </ol>
                    )}
                    {tela === 'feedback' && jornada.evolucao && (jornada.evolucao.estado || !jornada.evolucao.tem_destino) && <section className={css.nota + ' space-y-2'}>
                        {!jornada.evolucao.tem_destino && <p>WhatsApp do responsável indisponível para envio.</p>}
                        {jornada.evolucao.estado && <p role="status">
                            {jornada.evolucao.envio_interrompido ? 'Envio interrompido' : ({
                                pendente: 'Envio pendente', enviando: 'Enviando ao CRM', entregue: 'Entregue',
                                enviado_ao_crm: 'Enviado ao CRM', erro: 'Falha no envio',
                            } as Record<string, string>)[jornada.evolucao.estado]}
                        </p>}
                        {(jornada.evolucao.envio_interrompido || ['erro', 'pendente'].includes(jornada.evolucao.estado || '')) && (
                            <button type="button" className={css.secundario + ' transition-all duration-150 ease-out active:scale-[0.98]'}
                                disabled={ocupado || !jornada.evolucao.tem_destino}
                                onClick={() => void salvar({ acao: 'reenviarEvolucao' }, '')}>Tentar enviar novamente</button>
                        )}
                    </section>}
                    {tela === 'feedback' && podeEditarFeedback && <form className={css.form} onSubmit={(e) => {
                        e.preventDefault();
                        if (!desabilitado) setConfirmacao('feedback');
                    }}>
                        {TOPICOS_EVOLUCAO.map((titulo, indice) => <label key={titulo}>{titulo}
                            <textarea required value={topicos[indice]} rows={2}
                                className="transition-all duration-150 focus:ring-2 focus:ring-sky-500/30"
                                onChange={(e) => setTopicos((campos) => campos.map((campo, i) => i === indice ? e.target.value : campo))} />
                        </label>)}
                        <button className={css.primario + ' transition-all duration-150 ease-out active:scale-[0.98] hover:brightness-110 hover:shadow-md'}
                            type="submit" disabled={desabilitado || !topicos.every((campo) => campo.trim()) ||
                                montarEvolucao(topicos).length > 10000 || montarEvolucao(topicos) === aula.feedback_professor}>
                            {vaiEnviarFeedback ? 'Salvar e enviar feedback' : 'Salvar feedback'}
                        </button>
                    </form>}
                    {tela === 'feedback' && !podeEditarFeedback && <section className={css.nota}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <strong>Feedback da Aula</strong>
                            {origemControle && aula.feedback_professor?.trim() && <button type="button"
                                className={css.secundario + ' transition-colors duration-150 hover:brightness-110 motion-safe:active:scale-[0.98]'}
                                onClick={async () => {
                                    try {
                                        await navigator.clipboard.writeText(aula.feedback_professor ?? '');
                                        setCopiaFeedback('Feedback copiado.');
                                    } catch {
                                        setCopiaFeedback('Não foi possível copiar o feedback.');
                                    }
                                }}>Copiar feedback</button>}
                        </div>
                        {copiaFeedback && <p role="status">{copiaFeedback}</p>}
                        <p className="whitespace-pre-wrap">{aula.feedback_professor || 'O professor ainda não registrou feedback.'}</p>
                    </section>}

                    {tela === 'financeiro' && !professor && podeEditar && <FinanceiroAulaMapaR4 id={aula.id} onAtualizado={onAtualizadoAction} />}
                    {telaWhatsApp && !professor && podeEditar && <div className={css.form}>
                        <section className={css.contato + ' grid gap-2 rounded-xl border border-[var(--linha)]'}>
                            <div className="flex justify-between gap-3"><span>Para</span><strong>{aula.nome_responsavel || aula.nome_aluno}</strong></div>
                            <div className="flex justify-between gap-3"><span>WhatsApp</span><strong>{lembrete?.destino ? '+55 ' + formatarTelefone(lembrete.destino.slice(2)) : 'Sem número válido'}</strong></div>
                        </section>
                        <section className={css.previaMensagem} aria-label="Resumo da mensagem">
                            <p><strong>{revisandoConfirmacao ? 'Confirmação de aula' : 'Lembrete de aula'}</strong></p>
                            <p>{aula.nome_aluno}</p>
                            <p>{formatarDataBR(aula.data)} · {aula.hora_inicio?.slice(0,5)}</p>
                            <p>{rotuloMateriaAula(aula.materia, duracaoReal(aula))} · {aula.unidade_nome}</p>
                            {revisandoConfirmacao && <div className="flex flex-wrap gap-2 border-t border-current/15 pt-2 text-xs font-semibold">
                                <span>Confirmar aula</span><span>Cancelar aula</span>
                            </div>}
                        </section>
                        <p className={css.mudo + ' text-xs'}>Resumo do envio. O texto e os botões seguem a automação configurada.</p>
                        <button type="button" className={css.primario + transicaoConfirmacao + ' w-full hover:brightness-110 hover:shadow-md'}
                            disabled={desabilitado || !lembrete?.destino}
                            onClick={() => void enviarWhatsApp(revisandoConfirmacao ? 'enviarConfirmacao' : 'enviarLembrete')}>
                            <Send /> {enviandoWhatsApp ? 'Enviando…' : 'Enviar agora'}
                        </button>
                    </div>}

                    {tela === 'agenda' && <form className={css.form} onSubmit={salvarAgenda}>
                        <label className={css.seletorAgenda}><span><GraduationCap size={16} /> {textoR4("Professor")}</span><select className="transition-all duration-150 focus:ring-2 focus:ring-sky-500/30" required value={form.professor_id || ''} onChange={(e) => {
                            const p = professores.find((item) => item.id === Number(e.target.value));
                            const opcoes = p ? materiasBase(filtrarMateriasVisiveis(p.materias)) : [];
                            setForm({ ...form, professor_id: p?.id ?? 0,
                                unidade_id: p && ![form.unidade_id, unidades.find((u) => u.id === form.unidade_id)?.unidade_presencial_id].includes(p.unidade_id) ? p.unidade_id : form.unidade_id,
                                materia: opcoes.includes(form.materia) ? form.materia : opcoes[0] || '' });
                        }}>
                            <option value="" disabled>{textoR4("Selecione um professor")}</option>
                            {professoresUnidade.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
                        </select></label>
                        <label className={css.seletorAgenda}><span><User size={16} /> {textoR4("Aluno")}</span><select className="transition-all duration-150 focus:ring-2 focus:ring-sky-500/30" value={form.aluno_id} onChange={(e) => setForm({ ...form, aluno_id: Number(e.target.value) })}>
                            <option value={aula.aluno_id ?? 0}>{aula.nome_aluno}{' ' + textoR4("(atual)")}</option>
                            {alunos.filter((a) => a.id !== aula.aluno_id).map((a) =>
                                <option value={a.id} key={a.id}>{a.nome_aluno}{a.colegio_nome ? ' · ' + a.colegio_nome : ''}</option>)}
                        </select></label>
                        <label className={css.seletorAgenda}><span><BookOpen size={16} /> {textoR4("Matéria")}</span><select className="transition-all duration-150 focus:ring-2 focus:ring-sky-500/30" required value={form.materia}
                            onChange={(e) => setForm({ ...form, materia: e.target.value })}>
                            <option value="" disabled>Selecione a matéria</option>
                            {materiaAposentada(form.materia) && <option value={form.materia} disabled>Matéria histórica (mantida)</option>}
                            {materias.map((materia) => <option key={materia} value={materia}>{materia}</option>)}
                        </select></label>
                        <label className={css.seletorAgenda}><span><Building2 size={16} /> {textoR4("Unidade")}</span><select className="transition-all duration-150 focus:ring-2 focus:ring-sky-500/30" required value={form.unidade_id} onChange={(e) =>
                            setForm({ ...form, unidade_id: Number(e.target.value), professor_id: destino &&
                                [Number(e.target.value), unidades.find((u) => u.id === Number(e.target.value))?.unidade_presencial_id].includes(destino.unidade_id) ? form.professor_id : 0 })}>
                            {unidades.filter((u) => u.ativa || u.id === aula.unidade_id).map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
                        </select></label>
                        <div className="grid gap-3 rounded-xl border border-[var(--linha)] p-3">
                            <div className="grid grid-cols-2 gap-2">
                                <label>{textoR4("Data")}<input required type="date" value={form.data} onChange={(e) => setForm({ ...form, data: e.target.value })} /></label>
                                <label>{textoR4("Início")}<input required type="time" value={form.hora_inicio} onChange={(e) => setForm({ ...form, hora_inicio: e.target.value })} /></label>
                            </div>
                            <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
                                <label>Horas<input aria-label="Horas de duração" type="number" min={0} max={5} value={Math.floor(form.duracao_minutos / 60)}
                                    onChange={(e) => setForm({ ...form, duracao_minutos: Number(e.target.value) * 60 + form.duracao_minutos % 60 })} /></label>
                                <label>Minutos<input aria-label="Minutos de duração" type="number" min={0} max={59} value={form.duracao_minutos % 60}
                                    onChange={(e) => setForm({ ...form, duracao_minutos: Math.floor(form.duracao_minutos / 60) * 60 + Number(e.target.value) })} /></label>
                                <output className="whitespace-nowrap rounded-lg px-2 py-2 font-semibold">{form.duracao_minutos} min</output>
                            </div>
                        </div>
                        <button className={css.primario + transicaoConfirmacao + ' w-full hover:brightness-110 hover:shadow-md'} type="submit" disabled={desabilitado}>{textoR4("Salvar alterações")}</button>
                    </form>}

                    {tela === 'observacoes' && <form className={css.form} onSubmit={(e) => {
                        e.preventDefault();
                        void salvar({ observacoes }, 'Observações salvas.', 'editar', 'Agendamento atualizado.');
                    }}>
                        <label>{textoR4("Assuntos e anotações")}<textarea value={observacoes} rows={6} maxLength={10000}
                            onChange={(e) => setObservacoes(e.target.value)} /></label>
                        <button className={css.primario} type="submit" disabled={desabilitado}>{textoR4("Salvar observações")}</button>
                    </form>}

                    {tela === 'anexos' && <>
                        {podeAnexar && <label className={css.upload}>
                            <Paperclip />{' ' + textoR4("Adicionar arquivo") + ' '}<small>{textoR4("Até 2 MB por arquivo")}</small>
                            <input type="file" disabled={desabilitado} aria-label={textoR4("Adicionar arquivo")}
                                onChange={(e) => { adicionarArquivo(e.target.files?.[0]); e.target.value = ''; }} />
                        </label>}
                        {!anexos.length && <p className={css.mudo}>{carregando ? textoR4("Carregando anexos…") : textoR4("Nenhum arquivo anexado.")}</p>}
                        {anexos.map((anexo) => <div className={css.arquivo} key={anexo.id}>
                            <a href={url + '&anexo=' + anexo.id}>{anexo.nome}</a>
                            <small>{Math.max(1, Math.round(anexo.tamanho / 1024))}{' ' + textoR4("KB")}</small>
                            {podeAnexar && <button type="button" aria-label={'Remover ' + anexo.nome} disabled={desabilitado}
                                onClick={() => {
                                    if (window.confirm('Remover este anexo da aula?')) {
                                        void alterar({ method: 'DELETE' }, 'Anexo removido.', undefined, url + '&anexo=' + anexo.id);
                                    }
                                }}><Trash2 /></button>}
                        </div>)}
                    </>}

                    {!professor && noHistorico && <>
                        <p className={css.filtroHistorico}><Calendar /> {aula.nome_aluno} · {formatarDataBR(aula.data)}</p>
                        {!historico.length && !erro && <p className={css.mudo}>{carregando ? textoR4("Carregando histórico…") : textoR4("Nenhuma ação registrada.")}</p>}
                        <ol className={css.historico}>
                            {historico.map((evento) => <li key={evento.id}>
                                <time dateTime={evento.criado_em}>{new Date(evento.criado_em).toLocaleString('pt-BR', {
                                    dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Bahia',
                                })}</time>
                                <strong>{evento.acao.startsWith('Status: ') ?
                                    'Status: ' + evento.acao.slice(8).split(' → ').map((valor) =>
                                        LISTA_STATUS_AULA_R4.find((statusAula) => statusAula.valor === valor)?.rotulo || valor).join(' → ')
                                    : evento.acao}</strong><p>{textoR4("Responsável:") + ' '}{evento.responsavel}</p>
                                {evento.campos.length > 0 && <small>{evento.campos.map((campo) => nomesCampos[campo] || campo).join(' · ')}</small>}
                            </li>)}
                        </ol>
                    </>}

                    {tela === 'excluir' && <div className={css.form}>
                        <p>{textoR4("Confirma a exclusão da aula de") + ' '}<strong>{aula.nome_aluno}</strong>{textoR4("? Ela será retirada da agenda e a exclusão ficará registrada no histórico.")}</p>
                        <button className={css.perigo} type="button" disabled={desabilitado}
                            onClick={() => void confirmarExclusaoAula()}>{textoR4("Confirmar exclusão")}</button>
                    </div>}
                </div>

                {(tela !== 'detalhes' || (!professor && (podeEditar || podeEditarFeedback))) && <footer className={css.rodape}>
                    {tela === 'detalhes' ? <><button type="button" className={css.primario} disabled={desabilitado} onClick={() => abrir('editar')}>
                        <Pencil />{' ' + textoR4("Editar agendamento")}</button>
                        {!origemControle && podeEditar && !professor && lembrete?.disponivel && status === 'agendado' && (
                            <button type="button" disabled={ocupado || !lembrete.destino}
                                className={css.secundario + ' transition-all duration-150 ease-out active:scale-[0.98] hover:brightness-110 hover:shadow-md'}
                                onClick={() => abrir('confirmacaoWhatsApp')}>
                                <Send /> {enviandoWhatsApp === 'enviarConfirmacao' ? 'Enviando…' : textoR4("Enviar confirmação")}
                            </button>
                        )}
                    </> : noHistorico ? <button type="button" className={css.secundario}
                        onClick={onFecharAction}><ArrowLeft /> {textoR4("Fechar")}</button>
                    : <button type="button" className={css.secundario} disabled={ocupado}
                        onClick={aula.excluido_em ? onFecharAction : volta}><ArrowLeft /> {aula.excluido_em ? textoR4("Fechar") : textoR4("Voltar")}</button>}
                </footer>}
            </div>
            {confirmacao && (
                <dialog ref={dialogoConfirmacao} className={css.dialogo + (gaveta && realizando ? ' ' + classeGavetaProfessor : '') + ' max-w-[400px] motion-safe:transition-[opacity,scale] duration-150 ease-out motion-safe:starting:open:scale-95 motion-safe:starting:open:opacity-0'}
                    data-tema={escuro ? 'escuro' : 'claro'} aria-labelledby="r4-confirmacao-aula-titulo"
                    aria-describedby="r4-confirmacao-aula-descricao"
                    onCancel={(e) => { e.preventDefault(); e.stopPropagation(); fecharConfirmacao(); }}>
                    {gaveta && realizando && <AlcaGavetaProfessor fechar={fecharConfirmacao} ocupado={ocupado} />}
                    <div className={css.interno}>
                        <header className={css.cabecalho}>
                            <span className={css.icone} aria-hidden="true">{realizando ? <Calendar /> : <MessageSquare />}</span>
                            <h2 id="r4-confirmacao-aula-titulo">
                                {realizando ? 'Marcar aula como realizada?' : vaiEnviarFeedback ? 'Salvar e enviar o feedback?' : 'Salvar o feedback?'}
                            </h2>
                        </header>
                        <div className={css.corpo}>
                            <p id="r4-confirmacao-aula-descricao">
                                {realizando
                                    ? 'Após confirmar, o Feedback da Aula será aberto. Você pode preencher agora ou voltar e fazer isso depois.'
                                    : vaiEnviarFeedback
                                        ? 'O feedback será salvo na aula e enviado ao WhatsApp do responsável.'
                                        : 'O feedback será salvo na aula. O envio por WhatsApp depende de um número válido no cadastro.'}
                                {!realizando && professor && <strong className="mt-2 block">Após confirmar, você não poderá alterar o feedback.</strong>}
                            </p>
                        </div>
                        <footer className={css.rodape}>
                            <button type="button" className={css.secundario + transicaoConfirmacao}
                                onClick={fecharConfirmacao}>Voltar</button>
                            <button type="button" className={css.primario + transicaoConfirmacao + ' hover:brightness-110 hover:shadow-md'}
                                disabled={desabilitado} onClick={confirmarAcao}>
                                {realizando ? 'Marcar como realizada' : vaiEnviarFeedback ? 'Salvar e enviar' : 'Salvar feedback'}
                            </button>
                        </footer>
                    </div>
                </dialog>
            )}
        </dialog>
    );
}

function Dado({ titulo, valor, cor, icone }: { titulo: string; valor: string; cor: string; icone: ReactNode }) {
    return <div className={css.dado}>
        <span className={css.icone} data-cor={cor}>{icone}</span>
        <span><small>{titulo}</small><strong>{valor || '—'}</strong></span>
    </div>;
}
