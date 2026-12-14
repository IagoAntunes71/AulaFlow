'use client';
import ModuleLoadingState, { InlineLoadingState, useModuleEntryLoading } from '@/components/ui/ModuleLoadingState';
import EditarAgendaLoteR4, { acoesAgendaLote, type AcaoAgendaLote } from './EditarAgendaLoteR4';
import { TextoLayoutR4 } from './ConteudoLayoutR4';
import { useLayoutR4 } from './EditorLayoutR4';

import { useCallback, useEffect, useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { NumeroInicio } from '../portal/InicioMotion';
import { Acordeao, MenuRecepcao, DialogoLote, mola } from './ControlesRecepcaoR4';
import { BookOpen, Calendar, Check, Clock, Download, Globe, MapPin, Plus, RotateCcw, SlidersHorizontal, UserRound, X } from 'lucide-react';
import { LISTA_STATUS_AULA_R4, obterMetaStatusR4, type StatusAulaR4 } from '@/lib/agenda-status-r4';
import { CORES_STATUS_R4, podeOperacao, type PerfilOperacao } from '@/lib/operacao-r4';
import { consolidarRecepcao, gerarCsvRecepcao } from '@/lib/recepcao-financeiro';
import { adicionarDiasISO, obterAgoraBahia } from '@/lib/horarios-reforco';
import { formatarDataBR, obterIniciais, type AgendamentoAdmin, type AlunoAdmin, type ProfessorAdmin, type TemaClasses, type UnidadeAdmin } from './types';
import { useOperacaoR4 } from './OperacaoPainelR4';
import ModalDetalhesAulaR4 from './ModalDetalhesAulaR4';
import ModalNovoAgendamentoR4 from './ModalNovoAgendamentoR4';
import FiltroPessoaRecepcaoR4 from './FiltroPessoaRecepcaoR4';
import ToastClinCareR4, { type NotificacaoClinCare } from './ToastClinCareR4';
import css from './RecepcaoR4.module.css';

type Aula = {
    excluidoEm?: string | null;
    criadoPor?: string | null;
    createdAt?: string | null;
    updatedAt?: string | null;
    id: number; aluno: string; aluno_id: number; aluno_cadastro?: string | null; professor: string; professor_id: number; unidade: string; unidade_id: number; materia: string; data: string; inicio: string; fim: string; serie: string; colegio: string; status: StatusAulaR4; modelo_cobranca?: string; cobrar: number; repasse: number; entrada: string; saida: string; categoria: string; convenio: string; evento: string; duracao: number; acompanhamento: boolean; previsao: boolean };
type Resposta = { resultados: Aula[]; total: number; temMais: boolean; resumo: Record<string, number>; erro?: string;
    bloqueios: { data: string; inicio: string; fim: string; professor: string; unidade: string; motivo: string }[] };
const financeiro = { pendente: 'Pendente', baixado: 'Baixado', isento: 'Isento' };
const coresRecepcao: Partial<Record<StatusAulaR4, string>> = {
    agendado: '#2563eb', confirmado: '#10b981', realizado: '#0d9488',
    desmarcado_com_cobranca: '#d97706', desmarcado_sem_cobranca: '#64748b', cancelado: '#71717a',
};
const rotulosPagamento: Record<string, string> = {
    baixado: 'Pago', pendente: 'Em aberto', isento: 'Isento',
};
const statusPagamento = (valor: string) => rotulosPagamento[valor] || 'Sem informação';
const opcoesFinanceiras = Object.entries(financeiro);
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const dinheiro = (valor: number) => brl.format(valor);
const transicaoAcao = 'transition-colors duration-150 ease-out motion-safe:active:scale-[0.98]';
const transicaoAba = 'transition-colors duration-150 ease-out motion-safe:active:scale-[0.98]';
const transicaoCampo = 'transition-all duration-150 ';
const ordenarOpcoes = (valores: (string | null | undefined)[]): [string, string][] =>
    [...new Set(valores.map(valor => valor?.trim() ?? '').filter(Boolean))]
        .sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }))
        .map(valor => [valor, valor]);
const dataCurta = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'short', day: '2-digit', month: 'short', year: '2-digit', timeZone: 'UTC',
});

const dataAuditoria = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Bahia', day: '2-digit', month: '2-digit', year: 'numeric',
});
const horaAuditoria = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Bahia', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

function formatarRegistro(timestamp: string) {
    const data = new Date(timestamp);
    return Number.isNaN(data.getTime()) ? null : `${horaAuditoria.format(data)} de ${dataAuditoria.format(data)}`;
}

function filtrosPadrao() {
    const de = obterAgoraBahia().dataISO;
    return { de, ate: adicionarDiasISO(de, 10), unidade: '', sala: '', modalidade: '', colegio: '', serie: '', status: '', professorAtivo: 'sim',
        alunoAtivo: 'sim', materia: '', categoria: '', professoresIds: '', alunosIds: '', convenio: '', evento: '',
        entrada: '', saida: '', acompanhamento: '', feedback: '', dia: '', periodo: '', bloqueios: '' };
}

export default function RecepcaoR4({ unidades, professores, alunos, perfil, escuro, classes, atualizarAgenda }: {
    unidades: UnidadeAdmin[]; professores: ProfessorAdmin[]; alunos: AlunoAdmin[];
    perfil: PerfilOperacao; escuro: boolean; classes: TemaClasses; atualizarAgenda: () => Promise<void>;
}) {
    const reduzir = useReducedMotion();
    const [mostrarResumo, setMostrarResumo] = useState(true);
    const [mostrarDetalhes, setMostrarDetalhes] = useState(false);
    const { cfg } = useOperacaoR4();
    const podeEditar = podeOperacao(cfg, perfil, 'agenda');
    const [filtros, setFiltros] = useState(filtrosPadrao);
    const [previa, setPrevia] = useState<{ chave: string; aulas: Aula[] } | null>(null);
    const [offset, setOffset] = useState(0);
    const [revisao, setRevisao] = useState(0);
    const [selecionadas, setSelecionadas] = useState<number[]>([]);
    const [showDeleted, setShowDeleted] = useState(false);
    const [editor, setEditor] = useState<AgendamentoAdmin | null>(null);
    const [novo, setNovo] = useState(false);
    const [acaoLote, setAcaoLote] = useState<AcaoAgendaLote | null>(null);
    const [campo, setCampo] = useState('');
    const [valor, setValor] = useState('');
    const [ocupado, setOcupado] = useState(false);
    const [mensagem, setMensagem] = useState('');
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

    const escopo = new URLSearchParams({ ...filtros, painel: 'recepcao', excluidas: showDeleted ? '1' : '0', revisao: String(revisao) }).toString();
    const consulta = escopo + '&offset=' + offset;
    const previaAtual = previa?.chave === escopo ? previa : null;
    const consolidado = useMemo(() => previaAtual ? consolidarRecepcao(previaAtual.aulas) : [], [previaAtual]);
    const [resposta, setResposta] = useState<{ chave: string; dados: Resposta } | null>(null);
    const dados = resposta?.chave === consulta ? resposta.dados : null;
    const entradaRecepcao = useModuleEntryLoading(!dados);
    const aulas = dados?.resultados || [];
    const filtrosAdicionais = filtros.categoria || filtros.convenio || filtros.evento ||
        filtros.professorAtivo !== 'sim' || filtros.alunoAtivo !== 'sim' || filtros.acompanhamento ||
        filtros.feedback || filtros.dia || filtros.periodo || filtros.bloqueios;
    const resumo = dados?.resumo;
    const hoje = obterAgoraBahia().dataISO;
    const inicioMes = hoje.slice(0, 7) + '-01';
    const proximoMes = new Date(inicioMes + 'T00:00:00Z');
    proximoMes.setUTCMonth(proximoMes.getUTCMonth() + 1);
    const periodos = [
        ['Hoje', hoje, hoje], ['7 dias', hoje, adicionarDiasISO(hoje, 6)],
        ['Este mês', inicioMes, adicionarDiasISO(proximoMes.toISOString().slice(0, 10), -1)],
    ];

    useEffect(() => {
        const pedido = new AbortController();
        let atualizando = false;
        async function consultar(silencioso = false) {
            if (atualizando || (silencioso && document.hidden)) return;
            atualizando = true;
            try {
                const res = await fetch('/api/admin/operacao?' + consulta, { cache: 'no-store', signal: pedido.signal });
                const corpo = await res.json();
                if (!res.ok) throw new Error(corpo.error || 'Falha ao consultar a recepção.');
                if (!pedido.signal.aborted) setResposta({ chave: consulta, dados: corpo });
            } catch (erro) {
                if (!silencioso && !pedido.signal.aborted) setResposta({ chave: consulta, dados: { resultados: [], total: 0, temMais: false, resumo: {}, bloqueios: [],
                    erro: erro instanceof Error ? erro.message : 'Falha ao consultar a recepção.' } });
            } finally { atualizando = false; }
        }
        const tempo = setTimeout(() => void consultar(), 180);
        const timer = setInterval(() => void consultar(true), 5000);
        const noFoco = () => void consultar(true);
        window.addEventListener('focus', noFoco);
        return () => { pedido.abort(); clearTimeout(tempo); clearInterval(timer); window.removeEventListener('focus', noFoco); };
    }, [consulta]);

    function limparSelecao() {
        setPrevia(null);
        setSelecionadas([]);
        setAcaoLote(null);
        setCampo('');
        setValor('');
    }

    function filtrar(chave: keyof typeof filtros, valor: string) {
        setFiltros((atual) => ({
            ...atual,
            ...(chave === 'unidade' || chave === 'modalidade' ? { sala: '' } : {}),
            [chave]: valor,
        }));
        limparSelecao();
        setOffset(0);
    }

    async function restaurarSelecionadas() {
        if (!showDeleted || ocupado || !selecionadas.length) return;
        setOcupado(true);
        const falhas: number[] = [];
        const motivos = new Set<string>();
        try {
            for (const id of selecionadas) {
                try {
                    const res = await fetch('/api/admin/agendamentos', {
                        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ id, acao: 'restaurar' }),
                    });
                    if (!res.ok) {
                        const json = await res.json().catch(() => null);
                        throw new Error(json?.error || 'Falha ao restaurar.');
                    }
                } catch (erro) {
                    falhas.push(id);
                    motivos.add(erro instanceof Error ? erro.message : 'Falha ao restaurar.');
                }
            }
            setSelecionadas(falhas);
            setOffset(0);
            setMensagem(`${selecionadas.length - falhas.length} aula(s) restaurada(s).` +
                (falhas.length ? ` ${falhas.length} pendente(s). ${[...motivos].join(' ')}` : ''));
            await atualizar();
        } catch {
            setMensagem('A restauração foi processada. Atualize o painel para conferir a agenda.');
        } finally {
            setOcupado(false);
        }
    }

    function selecionar(id: number) {
        setSelecionadas((ids) => ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]);
    }

    function editar(aula: Aula) {
        setEditor({
            id: aula.id, aluno_id: aula.aluno_id, nome_aluno: aula.aluno, professor_id: aula.professor_id, professor_nome: aula.professor,
            unidade_id: aula.unidade_id, unidade_nome: aula.unidade, materia: aula.materia, data: aula.data,
            hora_inicio: aula.inicio, hora_fim: aula.fim, horario: aula.inicio, duracao_minutos: aula.duracao,
            status: aula.status, serie_aluno: aula.serie, colegio_aluno: aula.colegio, nome_responsavel: '',
            whatsapp_responsavel: '', observacoes: null, criado_em_formatado: '',
            excluido_em: aula.excluidoEm ?? null,
        });
    }

    async function atualizar() {
        setRevisao((v) => v + 1);
        await atualizarAgenda();
    }

    async function mudarStatus(aula: Aula, status: string) {
        setOcupado(true);
        try {
            const res = await fetch('/api/admin/agendamentos', { method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: aula.id, status }) });
            const json = await res.json();
            if (!res.ok) throw new Error(json.error);
            setMensagem(json.aviso || 'Status atualizado.');
            await atualizar();
        } catch (e) {
            setMensagem(e instanceof Error ? e.message : 'Falha ao atualizar o status.');
        } finally { setOcupado(false); }
    }

    async function registrar(e: FormEvent) {
        e.preventDefault();
        setOcupado(true);
        try {
            const res = await fetch('/api/admin/operacao', { method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ids: selecionadas, campo, valor }) });
            const json = await res.json();
            if (!res.ok) throw new Error(json.error);
            setMensagem(`${json.total} aula(s) atualizada(s).`);
            setCampo('');
            setValor('');
            setSelecionadas([]);
            await atualizar();
        } catch (e) {
            setMensagem(e instanceof Error ? e.message : 'Falha ao salvar.');
        } finally { setOcupado(false); }
    }

    async function selecionarTudo() {
        setOcupado(true);
        try {
            const res = await fetch('/api/admin/operacao?' + consulta + '&exportar=1');
            const corpo = await res.json();
            if (!res.ok) throw new Error(corpo.error);
            setSelecionadas((corpo.resultados as Aula[]).map((aula) => aula.id));
        } catch (e) {
            setMensagem(e instanceof Error ? e.message : 'Falha ao selecionar as aulas.');
        } finally { setOcupado(false); }
    }

    async function consultarPrevia() {
        if (previaAtual) {
            setPrevia(null);
            return;
        }
        setOcupado(true);
        setMensagem('');
        try {
            const res = await fetch('/api/admin/operacao?' + escopo + '&exportar=1', { cache: 'no-store' });
            const corpo = await res.json();
            if (!res.ok) throw new Error(corpo.error);
            setPrevia({ chave: escopo, aulas: corpo.resultados });
        } catch (e) {
            setMensagem(e instanceof Error ? e.message : 'Falha ao carregar a prévia.');
        } finally { setOcupado(false); }
    }

    function baixarCsv(nome: string, matriz: Parameters<typeof gerarCsvRecepcao>[0]) {
        const url = URL.createObjectURL(new Blob([gerarCsvRecepcao(matriz)], { type: 'text/csv;charset=utf-8' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = nome;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function exportarConsolidado() {
        const matriz = [['ID do aluno', 'Aluno', 'Unidades / salas', 'Aulas', 'A receber', 'Recebido', 'Isento', 'Total a cobrar'],
            ...consolidado.map((grupo) => [grupo.alunoId, grupo.aluno, [...grupo.unidades].join(', '), grupo.aulas.length,
                grupo.aReceber, grupo.recebido, grupo.isento, grupo.aReceber + grupo.recebido])];
        baixarCsv('recepcao-r4-consolidado-por-aluno.csv', matriz);
    }

    async function exportar(apenasSelecionadas = false) {
        setOcupado(true);
        try {
            const res = await fetch('/api/admin/operacao?' + consulta + '&exportar=1');
            const corpo = await res.json();
            if (!res.ok) throw new Error(corpo.error);
            const registros = (corpo.resultados as Aula[]).filter((item) => !apenasSelecionadas || selecionadas.includes(item.id));
            const matriz = [['Data','Início','Fim','Aluno','Professor','Matéria','Unidade','Status','Família','Repasse','Entrada','Saída'],
                ...registros.map((a) => [a.data,a.inicio,a.fim,a.aluno,a.professor,a.materia,a.unidade,obterMetaStatusR4(a.status).rotulo,a.cobrar,a.repasse,a.entrada,a.saida])];
            baixarCsv('recepcao-r4.csv', matriz);
        } catch (e) { setMensagem(e instanceof Error ? e.message : 'Falha ao exportar.'); }
        finally { setOcupado(false); }
    }

    function seletor(chave: keyof typeof filtros, rotulo: string, opcoes: [string, string][], opcaoVazia?: string) {
        return <label key={chave}><span className="flex items-center gap-1.5">{chave === 'status' && <Check size={14} strokeWidth={1.5} />}{rotulo}</span><span className={css.campoFiltro}><select className={transicaoCampo} value={filtros[chave]} onChange={(e) => filtrar(chave, e.target.value)}>
            <option value="">{opcaoVazia ?? (chave === 'unidade' ? 'Todas as unidades' : chave === 'modalidade' ? 'Todas' : 'Todos')}</option>{opcoes.map(([valor, nome]) => <option key={valor} value={valor}>{nome}</option>)}
        </select>{chave === 'status' && filtros.status && <button type="button" aria-label="Limpar status da aula" onClick={() => filtrar('status', '')}><X size={14} /></button>}</span></label>;
    }

    const layout = useLayoutR4();
    const camposAula = [
        { id: 'hora', titulo: 'Horário', largura: 'minmax(94px,.7fr)' },
        { id: 'aluno', titulo: 'Aluno', largura: 'minmax(0,1.45fr)' },
        { id: 'professor', titulo: 'Professor e matéria', largura: 'minmax(0,1.15fr)' },
        { id: 'unidade', titulo: 'Unidade e status', largura: 'minmax(112px,1fr)' },
    ].sort((a, b) => (layout?.layout['campo_' + a.id]?.order ?? 1000) - (layout?.layout['campo_' + b.id]?.order ?? 1000));
    const camposVisiveis = camposAula.filter((campo) => !layout?.layout['campo_' + campo.id]?.oculto);
    const campoVisivel = (id: string) => camposVisiveis.some((campo) => campo.id === id);
    const larguraCampos = '16px ' + camposVisiveis.map((campo) => campo.largura).join(' ');

    const { onDragStart: iniciarArrasteResumo, ...propsResumo } =
        layout?.item("resumo", "colunas", "Resumo", 0) ?? {};

    return <div className={css.recepcao} data-sem-resumo={!mostrarResumo || undefined} data-r4-layout-grid="recepcao" data-tema={escuro ? 'escuro' : 'claro'}>
        <aside className={css.filtros} {...layout?.item("filtros", "colunas", "Filtros", 0)}>
            <div className={css.topoFiltros}><h2><SlidersHorizontal size={16} /> Filtros</h2><button type="button" onClick={() => { setFiltros(filtrosPadrao()); setOffset(0); limparSelecao(); }}>Limpar</button></div>
            <div className={css.atalhosData} role="group" aria-label="Período rápido">
                {periodos.map(([rotulo, de, ate]) => {
                    const ativo = filtros.de === de && filtros.ate === ate;
                    return <motion.button type="button" key={rotulo} aria-pressed={ativo}
                        whileTap={reduzir ? undefined : { scale: 0.97 }}
                        onClick={() => {
                            setFiltros((atual) => ({ ...atual, de, ate }));
                            setOffset(0);
                            limparSelecao();
                        }}>
                        {ativo && <motion.span layoutId={reduzir ? undefined : "filtroPeriodoRecepcao"} transition={mola} />}
                        <b>{rotulo}</b>
                    </motion.button>;
                })}
            </div>
            <div className={css.datas}>{(['de', 'ate'] as const).map((chave) => <label key={chave}>{chave === 'de' ? 'De' : 'Até'}
                <input type="date" className={transicaoCampo} value={filtros[chave]} onChange={(e) => filtrar(chave, e.target.value)} />
            </label>)}</div>
            {seletor('unidade', 'Unidade', unidades.filter((u) => !u.unidade_presencial_id).map((u) => [String(u.id), u.nome]))}
            {seletor('modalidade', 'Modalidade', [['presencial', 'Presencial'], ['online', 'Online']])}
            {seletor('status', 'Status da aula', LISTA_STATUS_AULA_R4.map((s) => [s.valor, s.rotulo]))}
            {seletor('materia', 'Matéria / serviço', ordenarOpcoes(professores.flatMap(p => p.materias ?? [])), 'Todas as matérias')}
            <FiltroPessoaRecepcaoR4 rotulo="Professor" selecionados={filtros.professoresIds.split(',').filter(Boolean).map(Number)} alterar={ids => filtrar('professoresIds', ids.join(','))}
                opcoes={professores.map(p => ({ id: p.id, nome: p.nome, detalhe: (p.materias ?? []).join(' · ') }))} />
            <FiltroPessoaRecepcaoR4 rotulo="Aluno" selecionados={filtros.alunosIds.split(',').filter(Boolean).map(Number)} alterar={ids => filtrar('alunosIds', ids.join(','))} mostrarDetalheNoChip
                opcoes={alunos.map(a => ({ id: a.id, nome: a.nome_aluno, detalhe: [a.serie, a.colegio_nome].filter(Boolean).join(' · ') }))} />
            {seletor('colegio', 'Escola', ordenarOpcoes(alunos.map(a => a.colegio_nome)), 'Todas as escolas')}
            {seletor('serie', 'Série', ordenarOpcoes(alunos.map(a => a.serie)), 'Todas as séries')}
            <Acordeao titulo="Financeiro" ativo={Boolean(filtros.entrada || filtros.saida)}>
                {seletor('entrada', 'Status de entrada', opcoesFinanceiras)}
                {seletor('saida', 'Status de saída', opcoesFinanceiras)}
            </Acordeao>
            <Acordeao titulo="Mais filtros" ativo={Boolean(filtrosAdicionais)}>
                {seletor('professorAtivo', 'Cadastro do professor', [['sim', 'Somente ativos']])}
                {seletor('alunoAtivo', 'Cadastro do aluno', [['sim', 'Somente ativos']])}
                {seletor('acompanhamento', 'Acompanhamento', [['sim', 'Somente acompanhamento'], ['nao', 'Somente aulas regulares']])}
                {seletor('feedback', 'Feedback', [['sim', 'Com feedback'], ['nao', 'Sem feedback']])}
                {seletor('dia', 'Dia da semana', ['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'].map((dia, i) => [String(i), dia]))}
                {seletor('periodo', 'Período do dia', [['manha', 'Manhã'], ['tarde', 'Tarde'], ['noite', 'Noite']])}
            <label className={css.check}><input type="checkbox" checked={filtros.bloqueios === '1'} onChange={(e) => filtrar('bloqueios', e.target.checked ? '1' : '')} /> Exibir bloqueios</label>
            </Acordeao>
        </aside>

            <div className={css.toolbar}>
                <div className={css.grupoToolbar}>
                <MenuRecepcao escuro={escuro} rotulo="Exibir">{() => <>
                    <label><input type="checkbox" checked={mostrarResumo} onChange={(e) => setMostrarResumo(e.target.checked)} /> Indicadores do período</label>
                    <label><input type="checkbox" checked={mostrarDetalhes} onChange={(e) => setMostrarDetalhes(e.target.checked)} /> Detalhes da aula</label>
                    {podeEditar && perfil !== 'professor' && <button type="button" className={css.verExcluidas}
                        aria-pressed={showDeleted} disabled={ocupado} onClick={() => {
                            setShowDeleted(atual => !atual);
                            setOffset(0);
                            limparSelecao();
                            setMensagem('');
                        }}>
                        Aulas excluídas{showDeleted && <Check size={16} aria-hidden="true" />}
                    </button>}
                </>}</MenuRecepcao>
                {podeEditar && <MenuRecepcao escuro={escuro} rotulo="Editar agenda" contador={selecionadas.length} discreto={!selecionadas.length}>{(fechar) => <>
                    <div className={css.menuAgendaLote}>
                        {!showDeleted && (['horario', 'status', 'professor', 'unidade'] as const).map(acao => {
                            const { titulo, Icone } = acoesAgendaLote[acao];
                            return <button key={acao} type="button" disabled={ocupado || !selecionadas.length}
                                onClick={() => { fechar(); setAcaoLote(acao); }}>
                                <Icone size={16} aria-hidden="true" />{titulo}
                            </button>;
                        })}
                        <button type="button" disabled={ocupado || perfil === 'professor' || (showDeleted && !selecionadas.length)}
                            onClick={() => {
                                fechar();
                                if (showDeleted) {
                                    void restaurarSelecionadas();
                                } else {
                                    setShowDeleted(true);
                                    setOffset(0);
                                    limparSelecao();
                                    setMensagem('');
                                }
                            }}>
                            <RotateCcw size={16} aria-hidden="true" />Restaurar aulas excluídas
                        </button>
                        {!showDeleted && perfil !== 'professor' && <button type="button" className={css.acaoDestrutiva}
                            disabled={ocupado || !selecionadas.length} onClick={() => { fechar(); setAcaoLote('excluir'); }}>
                            <acoesAgendaLote.excluir.Icone size={16} aria-hidden="true" />{acoesAgendaLote.excluir.titulo}
                        </button>}
                    </div>
                </>}</MenuRecepcao>}
                <MenuRecepcao escuro={escuro} rotulo="$ Financeiro" disabled={showDeleted}>{(fechar) => <>
                    <button type="button" disabled={ocupado} onClick={() => { fechar(); void atualizar(); }}>Atualizar valores exibidos</button>
                    <Acordeao titulo="Alunos">
                        <button type="button" disabled={ocupado} onClick={() => { fechar(); void consultarPrevia(); }}>{previaAtual ? 'Fechar prévia' : 'Prévia de aulas por aluno'}</button>
                        {podeEditar && <button type="button" disabled={!selecionadas.length || ocupado} onClick={() => { fechar(); setCampo('entrada'); setValor(''); }}>Registrar entrada</button>}
                    </Acordeao>
                    <Acordeao titulo="Professores">
                        <button type="button" onClick={() => { fechar(); setMostrarResumo(true); setMostrarDetalhes(true); }}>Consultar repasses</button>
                        {podeEditar && <button type="button" disabled={!selecionadas.length || ocupado} onClick={() => { fechar(); setCampo('saida'); setValor(''); }}>Registrar saída</button>}
                    </Acordeao>
                </>}</MenuRecepcao>
                <label className={css.selecaoTotal}>
                    <input type="checkbox" disabled={ocupado || !dados?.total} checked={!!dados?.total && selecionadas.length === dados.total}
                        ref={(input) => { if (input) input.indeterminate = selecionadas.length > 0 && selecionadas.length !== dados?.total; }}
                        onChange={(e) => e.target.checked ? void selecionarTudo() : limparSelecao()} />
                    Selecionar todos {dados && !dados.erro && <strong>{selecionadas.length}/{dados.total}</strong>}
                </label>
                {selecionadas.length > 0 && <>
                    <button type="button" className={css.linkAcao} disabled={ocupado} onClick={limparSelecao}>Limpar seleção</button>
                    <button type="button" className={css.linkAcao} disabled={ocupado} onClick={() => void exportar(true)}>Exportar seleção</button>
                </>}
                </div>
                <div className={css.acoesPrincipais}>
                <button type="button" disabled={ocupado} className={transicaoAcao} onClick={() => void exportar()}><Download size={15} /> CSV detalhado</button>
                {podeEditar && <motion.button type="button" whileTap={reduzir ? undefined : { scale: 0.97 }} className="r4-acao" onClick={() => setNovo(true)}><Plus size={15} /> Nova aula</motion.button>}
                </div>
            </div>
        <section className={css.centro} {...layout?.item("agenda", "colunas", "Agenda da recepção", 0)} aria-label="Agenda da recepção">
            <div className={css.cabecalhoLista}>
                <h2>{showDeleted ? 'Aulas excluídas' : 'Lista de aulas'}</h2>
                {dados && !dados.erro && <span>{dados.total} {dados.total === 1 ? 'aula' : 'aulas'}</span>}
            </div>
            {podeEditar && acaoLote && selecionadas.length > 0 && <EditarAgendaLoteR4
                acao={acaoLote} ids={selecionadas} professores={professores} unidades={unidades} escuro={escuro}
                status={LISTA_STATUS_AULA_R4.filter(item => cfg.status[item.valor]?.ativo &&
                    (perfil !== 'professor' || item.valor === 'realizado')).map(item => ({
                    valor: item.valor, rotulo: item.rotulo,
                    cor: item.valor === 'desmarcado_sem_cobranca' ? '#fb7185' : coresRecepcao[item.valor] || CORES_STATUS_R4[item.valor],
                }))}
                fechar={() => setAcaoLote(null)}
                concluir={(sucessos, falhas) => {
                    setSelecionadas(falhas);
                    if (!falhas.length) setAcaoLote(null);
                    setMensagem(`${sucessos} aula(s) ${acaoLote === 'excluir' ? 'excluída(s)' : 'atualizada(s)'}.`);
                    if (sucessos) void atualizar().catch(() => setMensagem('As alterações foram salvas. Atualize o painel para conferir.'));
                }} />}
            {podeEditar && campo && selecionadas.length > 0 && <DialogoLote ocupado={ocupado} fechar={() => { setCampo(''); setValor(''); }}>
                <p>{selecionadas.length} aula(s) selecionada(s)</p>
                {mensagem && <p role="status">{mensagem}</p>}
                <form className={css.ferramentas} onSubmit={registrar}>
                    {['entrada', 'saida'].includes(campo)
                        ? <select required aria-label="Status do lançamento" value={valor} onChange={(e) => setValor(e.target.value)}>
                            <option value="">Escolha o status</option>{opcoesFinanceiras.map(([v, rotulo]) => <option key={v} value={v}>{rotulo}</option>)}
                        </select>
                        : <input aria-label="Classificação" value={valor} maxLength={100} placeholder="Deixe vazio para limpar" onChange={(e) => setValor(e.target.value)} />}
                    <button type="submit" disabled={ocupado} className="r4-acao">Aplicar</button>
                </form>
            </DialogoLote>}
            {mensagem && <p role="status" className={css.mensagem}>{mensagem}</p>}
            {!dados && (entradaRecepcao ? <ModuleLoadingState title="Carregando aulas..." dark={escuro} />
                : <InlineLoadingState title="Atualizando aulas…" />)}
            {dados?.erro && <p role="alert" className={css.mensagem}>{dados.erro} <button type="button" onClick={() => setRevisao((v) => v + 1)}>Tentar novamente</button></p>}
            {dados && !dados.erro && !aulas.length && <p className={css.mensagem}>{showDeleted ? 'Nenhuma aula excluída com esses filtros.' : 'Nenhuma aula com esses filtros.'}</p>}
            {previaAtual && <section id="recepcao-consolidado" aria-label="Prévia por aluno"
                className="my-3 origin-top opacity-100 scale-100 rounded-xl border border-sky-500/20 p-3 transition-all duration-150 ease-out starting:scale-95 starting:opacity-0 motion-reduce:transition-none">
                <div className={css.ferramentas}>
                    <strong>{consolidado.length} registros no consolidado</strong>
                    <button type="button" className={`r4-acao ${transicaoAcao} hover:brightness-110 hover:shadow-md`}
                        disabled={!consolidado.length} onClick={exportarConsolidado}><Download size={15} /> CSV consolidado</button>
                </div>
                {consolidado.length === 0 && <p className={css.mensagem}>Nenhuma aula para consolidar.</p>}
                <div className="max-h-[420px] overflow-auto">
                    {consolidado.map((grupo) => <details key={grupo.chave} className="border-b border-sky-500/20">
                        <summary className={`cursor-pointer rounded-md px-2 py-2 hover:bg-sky-500/10 ${transicaoAba}`}>
                            <strong>{grupo.aluno}</strong>{!grupo.alunoId && ' (sem vínculo)'} · {grupo.aulas.length} aula(s)
                            {' · '}{dinheiro(grupo.aReceber + grupo.recebido)} total
                            {' · '}{dinheiro(grupo.aReceber)} a receber · {dinheiro(grupo.recebido)} recebido
                        </summary>
                        <ul className="space-y-2 px-4 py-2 text-sm">
                            {grupo.aulas.map((aula) => <li key={aula.id}>
                                {formatarDataBR(aula.data)} · {aula.inicio || 'Sem horário'} · {aula.unidade || 'Sem unidade'} · {aula.materia}
                                {' · '}{obterMetaStatusR4(aula.status).rotulo} · {dinheiro(aula.cobrar)}
                                {' · '}{financeiro[aula.entrada as keyof typeof financeiro]}
                            </li>)}
                        </ul>
                    </details>)}
                </div>
            </section>}
            {aulas.length > 0 && <div className={css.lista} style={{ "--colunas": larguraCampos } as CSSProperties}>
                {layout?.ativo && <div className={css.colunas}>
                    <span />
                    {camposVisiveis.map(({ id, titulo }) => {
                        const props = layout?.item('campo_' + id, 'campos_aula', titulo);
                        return <span key={id} {...props} style={{ ...props?.style, order: undefined }}>
                            <TextoLayoutR4 id={'campo_' + id} campo="titulo" texto={titulo} />
                        </span>;
                    })}
                </div>}
                <motion.div className={css.cartoes} initial={reduzir ? false : 'oculto'} animate="visivel"
                    variants={{ visivel: { transition: { staggerChildren: reduzir ? 0 : 0.02 } } }}>
                {aulas.map((aula) => {
                    const status = obterMetaStatusR4(aula.status);
                    const cor = showDeleted ? '#94a3b8' : coresRecepcao[status.valor] || cfg.status[status.valor]?.cor || CORES_STATUS_R4[status.valor];
                    const selecionada = selecionadas.includes(aula.id);
                    const online = Boolean(unidades.find(u => u.id === aula.unidade_id)?.unidade_presencial_id) || /^online\b/i.test(aula.unidade || '');
                    const IconeUnidade = online ? Globe : MapPin;
                    const criacao = mostrarDetalhes && aula.createdAt ? formatarRegistro(aula.createdAt) : null;
                    const modificacao = criacao && aula.updatedAt && aula.createdAt
                        && Date.parse(aula.updatedAt) > Date.parse(aula.createdAt)
                        ? formatarRegistro(aula.updatedAt) : null;
                    return <motion.article key={aula.id} className={css.aula} data-selecionada={selecionada}
                        variants={reduzir ? undefined : { oculto: { opacity: 0, y: 5 }, visivel: { opacity: 1, y: 0 } }}
                        transition={mola} style={{ '--cor-aula': cor } as CSSProperties}>
                        <div className={css.identificacao}>
                            <div className={css.dataAula}>
                                <input type="checkbox" disabled={ocupado} aria-label={`Selecionar aula de ${aula.aluno}`} checked={selecionada} onChange={() => selecionar(aula.id)} />
                                {campoVisivel('hora') && <>
                                    <span><Calendar size={14} strokeWidth={1.5} />{aula.data ? dataCurta.format(new Date(aula.data.slice(0, 10) + 'T00:00:00Z')) : 'Sem data'}</span>
                                    <strong><Clock size={14} strokeWidth={1.5} />{(aula.inicio || '').slice(0, 5)}{aula.fim ? ' ~ ' + aula.fim.slice(0, 5) : ''}</strong>
                                </>}
                            </div>
                            {campoVisivel('aluno') && <button type="button" className={css.aluno} onClick={() => editar(aula)}>
                                <span className={css.avatar} aria-hidden="true">{obterIniciais(aula.aluno)}</span>
                                <span><strong>{aula.aluno}</strong><small>{[aula.serie, aula.colegio].filter(Boolean).join(' · ')}</small></span>
                            </button>}
                        </div>
                        <div className={css.dadosAula}>
                            {showDeleted ? <div className={css.faixaExcluida}>EXCLUÍDO</div> : campoVisivel('unidade') && (podeEditar ?
                                <MenuRecepcao escuro={escuro} rotulo={status.rotulo} classe={css.faixaStatus} disabled={ocupado}
                                    descricao={`Status de ${aula.aluno}: ${status.rotulo}`}>{(fechar) => <>
                                    {LISTA_STATUS_AULA_R4.filter(item => cfg.status[item.valor]?.ativo || item.valor === status.valor).map(item =>
                                        <button type="button" key={item.valor} aria-pressed={item.valor === status.valor} onClick={() => {
                                            fechar();
                                            if (item.valor !== status.valor) void mudarStatus(aula, item.valor);
                                        }}>
                                            <span className={css.ponto} style={{ '--cor-aula': coresRecepcao[item.valor] || cfg.status[item.valor]?.cor || CORES_STATUS_R4[item.valor] } as CSSProperties} />
                                            {item.rotulo}{item.valor === status.valor && <Check size={15} className="ml-auto" />}
                                        </button>)}
                                </>}</MenuRecepcao> : <div className={css.faixaStatus}>{status.rotulo}</div>)}
                            <div className={css.detalhesAula}>
                                {campoVisivel('professor') && <>
                                    <strong><UserRound size={15} strokeWidth={1.5} />{aula.professor || 'Sem professor'}</strong>
                                    <span><BookOpen size={15} strokeWidth={1.5} />{aula.materia}{aula.duracao && !new RegExp('\\b' + aula.duracao + '\\b').test(aula.materia) ? ` · ${aula.duracao} min` : ''}</span>
                                </>}
                                {campoVisivel('unidade') && <span><IconeUnidade size={15} strokeWidth={1.5} />{aula.unidade || 'Sem unidade'}{aula.unidade && !online && ' · Presencial'}</span>}
                            </div>
                        </div>
                        <AnimatePresence initial={false}>
                            {mostrarDetalhes && <motion.div className={css.expansaoAula}
                                initial={reduzir ? false : { height: 0, opacity: 0 }}
                                animate={{ height: 'auto', opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={reduzir ? { duration: 0 } : mola}>
                                <div className={css.linhaExpandida}>
                                    <h3>Financeiro</h3>
                                    <dl>
                                        <div><dt><span data-fluxo="entrada" />A receber</dt>
                                            <dd>{dinheiro(aula.cobrar)} <small>{aula.modelo_cobranca === 'pre_pago' ? 'Pacote pré-pago' : statusPagamento(aula.entrada)}</small></dd></div>
                                        <div><dt><span data-fluxo="saida" />A pagar (repasse)</dt>
                                            <dd>{dinheiro(aula.repasse)} <small>{statusPagamento(aula.saida)}</small></dd></div>
                                    </dl>
                                </div>
                                <div className={css.linhaExpandida}>
                                    <h3>Dados da aula</h3>
                                    <div className={css.metadadosAula}>
                                        <p>Criado por: {aula.criadoPor || 'Responsável não registrado'}</p>
                                        {criacao && <p>Criado às <time dateTime={aula.createdAt ?? undefined}>{criacao}</time></p>}
                                        {modificacao && <p>Modificado em: <time dateTime={aula.updatedAt ?? undefined}>{modificacao}</time></p>}
                                    </div>
                                </div>
                            </motion.div>}
                        </AnimatePresence>
                    </motion.article>;
                })}
                </motion.div>
            </div>}
            {dados?.bloqueios?.map((b, i) => <article key={i} className={css.bloqueio}>
                <strong>{b.motivo}</strong> · {formatarDataBR(b.data)} · {b.inicio.slice(0, 5)}–{b.fim.slice(0, 5)} · {b.professor} · {b.unidade}
            </article>)}
            {!!dados && (offset > 0 || dados.temMais) && <div className={css.ferramentas}>
                <button type="button" disabled={!offset} onClick={() => setOffset(offset - 50)}>Anterior</button>
                <span>Página {1 + offset / 50}</span>
                <button type="button" disabled={!dados.temMais} onClick={() => setOffset(offset + 50)}>Próxima</button>
            </div>}
        </section>

        <AnimatePresence initial={false}>{mostrarResumo && <motion.aside
            initial={reduzir ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={reduzir ? { duration: 0 } : mola} className={css.resumo} {...propsResumo} onDragStartCapture={iniciarArrasteResumo}>
            <h2>Resumo do período</h2>
            <p className={css.periodoResumo}>{filtros.de && filtros.ate ? `${formatarDataBR(filtros.de)} a ${formatarDataBR(filtros.ate)}` : 'Conforme os filtros aplicados'}</p>
            <dl className={css.valores}>
                <div><dt>A receber:</dt><dd>{dados && !dados.erro ? <NumeroInicio valor={resumo?.receber ?? 0} formatar={dinheiro} /> : '—'}</dd><dd className={css.descricaoValor}>Valores a receber no período</dd></div>
                <div><dt>A pagar:</dt><dd>{dados && !dados.erro ? <NumeroInicio valor={resumo?.pagar ?? 0} formatar={dinheiro} /> : '—'}</dd><dd className={css.descricaoValor}>Repasses a pagar no período</dd></div>
            </dl>
            <div className={css.gruposResumo}>{[[
                ['Recebido', dinheiro(resumo?.recebido ?? 0)],
                ['Repasse previsto', dinheiro(resumo?.repassePrevisto ?? 0)],
                ['Repasse apurado', dinheiro(resumo?.repasseApurado ?? 0)],
                ['Margem estimada', dinheiro(resumo?.margem ?? 0)],
            ], [
                ['Agendamentos', dados?.total ?? 0], ['Tempo total', `${Math.floor((resumo?.minutos ?? 0) / 60)} h ${(resumo?.minutos ?? 0) % 60} min`],
            ], [
                ['Professores', resumo?.professores ?? 0], ['Matérias', resumo?.materias ?? 0],
                ['Alunos', resumo?.alunos ?? 0],
            ]].map((grupo, indice) => <dl className={css.indicadores} key={indice}>
                {grupo.map(([rotulo, valor]) => <div key={rotulo}><dt>{rotulo}</dt><dd>{dados && !dados.erro ? valor : '—'}</dd></div>)}
            </dl>)}</div>
        </motion.aside>}</AnimatePresence>

        <ModalDetalhesAulaR4
            aula={editor}
            roleUsuario={perfil}
            unidades={unidades}
            professores={professores}
            alunos={alunos}
            escuro={escuro}
            onFecharAction={() => setEditor(null)}
            onAtualizadoAction={atualizar}
            onNotificarAlteracaoAction={dispararNotificacaoClinCare}
        />
        {novo && <ModalNovoAgendamentoR4 naRecepcao aberto escuro={escuro} modoInicial="aula" roleUsuario={perfil} professorTravadoId={null}
            unidadeInicialId={Number(filtros.unidade) || unidades[0]?.id || 0} professorInicialId={0}
            dataInicial={filtros.de || obterAgoraBahia().dataISO} horaInicial="08:00" professores={professores} alunos={alunos}
            unidades={unidades} classes={classes} onFecharAction={() => setNovo(false)} onSucessoAction={atualizar} />}
        <ToastClinCareR4 notificacao={notificacaoToast} onFechar={fecharNotificacaoClinCare} />
    </div>;
}
