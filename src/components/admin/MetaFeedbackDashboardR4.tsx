'use client';

import ModuleLoadingState, { InlineLoadingState } from '@/components/ui/ModuleLoadingState';
import { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, ArrowRight, CalendarDays, ChevronDown, LayoutGrid, List, Search, X } from 'lucide-react';
import { RegistroFeedback } from '../portal/RegistroFeedback';
import { useLayoutR4 } from './EditorLayoutR4';
import { marcosFeedback, obterProgressoFeedback } from './MetaFeedbackR4';
import { formatarDataBR, obterIniciais, type ProfessorAdmin, type UnidadeAdmin } from './types';
import css from './MetaFeedbackDashboardR4.module.css';

export type Meta = { chave: string; professor: string; total: number; feitos: number; vencidos: number };
type Aula = { id: number; data: string; aluno: string; materia: string; feedback: string | null; vencido: boolean;
    inicio: string | null; fim: string | null; duracao: number };
type Visualizacao = 'grade' | 'lista';

const ordemNome = new Intl.Collator('pt-BR', { sensitivity: 'base' });
const escala = marcosFeedback.map(([marca, nome]) => marca + '% · ' + nome).join('\n');
const normalizar = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const faltantes = (meta: Meta) => Math.max(0, meta.total - meta.feitos);
const campo = 'r4-painel min-w-0 w-full rounded-lg border px-2 py-1.5 text-sm';
const rotuloCampo = 'grid min-w-0 gap-1 text-xs font-medium';
const formatoMes = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });

function Busca({ rotulo, valor, aoAlterar }: { rotulo: string; valor: string; aoAlterar: (valor: string) => void }) {
    const input = useRef<HTMLInputElement>(null);
    return <div className={css.buscaCampo}>
        <Search size={15} aria-hidden="true" />
        <input ref={input} className={campo} aria-label={rotulo} placeholder={rotulo + '...'} value={valor}
            onChange={(e) => aoAlterar(e.target.value)} />
        {valor && <button type="button" aria-label={'Limpar busca: ' + rotulo.toLowerCase()}
            onClick={() => { aoAlterar(''); input.current?.focus(); }}><X size={15} aria-hidden="true" /></button>}
    </div>;
}

function FiltroMultiplo({ rotulo, todos, contagem, opcoes, selecionados, aoSelecionar, busca }: {
    rotulo: string; todos: string; contagem: string;
    opcoes: { valor: string; nome: string }[]; selecionados: string[];
    aoSelecionar: (valores: string[]) => void; busca?: string;
}) {
    const id = useId();
    const filtro = useRef<HTMLDivElement>(null);
    const botao = useRef<HTMLButtonElement>(null);
    const [aberto, setAberto] = useState(false);
    const [termo, setTermo] = useState('');
    const reduzir = useReducedMotion();
    const resumo = selecionados.length === 1
        ? opcoes.find(({ valor }) => valor === selecionados[0])?.nome ?? '1 selecionado'
        : selecionados.length ? contagem : todos;
    const filtradas = opcoes.filter(({ nome }) => normalizar(nome).includes(normalizar(termo.trim())));
    useEffect(() => {
        if (!aberto) return;
        function fecharFora(e: PointerEvent) {
            if (e.target instanceof Node && !filtro.current?.contains(e.target)) setAberto(false);
        }
        document.addEventListener('pointerdown', fecharFora);
        return () => document.removeEventListener('pointerdown', fecharFora);
    }, [aberto]);
    return <div ref={filtro} className={rotuloCampo + ' ' + css.filtroMultiplo}
        onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setAberto(false); }}
        onKeyDown={(e) => {
            if (e.key === 'Escape' && aberto) { e.stopPropagation(); setAberto(false); botao.current?.focus(); }
        }}>
        <span id={id + '-rotulo'}>{rotulo}</span>
        <div className={css.controleMultiplo}>
            <button type="button" ref={botao} className={campo} aria-expanded={aberto} aria-controls={aberto ? id : undefined}
                aria-labelledby={id + '-rotulo ' + id + '-resumo'} onClick={() => setAberto(!aberto)}>
                <span id={id + '-resumo'} className="truncate" title={resumo}>{resumo}</span><ChevronDown size={14} aria-hidden="true" />
            </button>
            {!!selecionados.length && <button type="button" className={css.limparFiltro} aria-label={'Limpar seleção de ' + rotulo.toLowerCase()}
                onClick={() => { botao.current?.focus(); aoSelecionar([]); }}><X size={14} aria-hidden="true" /></button>}
        </div>
        {aberto && <motion.div id={id} className={css.opcoesFiltro} role="group" aria-labelledby={id + '-rotulo'}
            initial={reduzir ? false : { opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduzir ? 0 : 0.15 }}>
            {busca && <Busca rotulo={busca} valor={termo} aoAlterar={setTermo} />}
            <div className={css.listaOpcoes}>
                {filtradas.map(({ valor, nome }) => <label key={valor}>
                    <input type="checkbox" checked={selecionados.includes(valor)} onChange={(e) => aoSelecionar(e.target.checked
                        ? [...selecionados, valor] : selecionados.filter((item) => item !== valor))} />
                    {nome}
                </label>)}
                {!filtradas.length && <p className="px-1 py-2">Nenhuma opção encontrada.</p>}
            </div>
            <button type="button" className={css.limparSelecao} disabled={!selecionados.length}
                onClick={() => { botao.current?.focus(); aoSelecionar([]); }}>Limpar seleção</button>
        </motion.div>}
    </div>;
}

export default function MetaFeedbackDashboardR4({
    mes, aoAlterarMes, unidades, professores, metas, podeDetalhar, erro, aoTentarNovamente,
}: {
    mes: string; aoAlterarMes: (mes: string) => void; unidades: UnidadeAdmin[]; professores: ProfessorAdmin[];
    metas?: Meta[]; podeDetalhar: boolean; erro?: string; aoTentarNovamente: () => void;
}) {
    const layout = useLayoutR4();
    const reduzir = useReducedMotion();
    const indicador = useId();
    const [unidadesSelecionadas, setUnidadesSelecionadas] = useState<string[]>([]);
    const [professoresSelecionados, setProfessoresSelecionados] = useState<string[]>([]);
    const [situacao, setSituacao] = useState('');
    const [ordem, setOrdem] = useState('');
    const [visualizacao, setVisualizacao] = useState<Visualizacao>('grade');
    const [selecionada, setSelecionada] = useState<Meta | null>(null);
    const botaoDetalhes = useRef<HTMLButtonElement>(null);

    const idsSelecionados = new Set(unidadesSelecionadas.map(Number));
    const unidadesRelacionadas = new Set(unidades
        .filter((item) => idsSelecionados.has(item.id) || (item.unidade_presencial_id != null && idsSelecionados.has(item.unidade_presencial_id)))
        .map((item) => item.id));
    const chavesDaUnidade = unidadesSelecionadas.length ? new Set(professores
        .filter((professor) => unidadesRelacionadas.has(professor.unidade_id))
        .map((professor) => professor.grupo_professor || 'r4-' + professor.id)) : null;
    const opcoesProfessores = new Map(professores.map((professor) => [professor.grupo_professor || 'r4-' + professor.id, professor.nome]));
    metas?.forEach((meta) => opcoesProfessores.set(meta.chave, meta.professor));
    const rotuloMes = formatoMes.format(new Date(mes + '-01T00:00:00Z')).replace(/^./u, (letra) => letra.toLocaleUpperCase('pt-BR'));
    const visiveis = (metas ?? [])
        .map((meta) => ({ ...meta, ...obterProgressoFeedback(meta.feitos, meta.total) }))
        .filter((meta) => {
            if (professoresSelecionados.length && !professoresSelecionados.includes(meta.chave)) return false;
            if (chavesDaUnidade && !chavesDaUnidade.has(meta.chave)) return false;
            switch (situacao) {
                case 'faltantes': return faltantes(meta) > 0;
                case 'vencidos': return meta.vencidos > 0;
                case 'batida': return meta.percentual >= 85;
                case 'abaixo': return meta.percentual < 40;
                default: return true;
            }
        }).sort((a, b) => {
            const diferenca = ordem === 'menor' ? a.percentual - b.percentual
                : ordem === 'maior' ? b.percentual - a.percentual
                : ordem === 'faltantes' ? faltantes(b) - faltantes(a) : 0;
            return diferenca || ordemNome.compare(a.professor, b.professor);
        });
    const resumo = visiveis.reduce((soma, meta) => ({
        total: soma.total + meta.total, feitos: soma.feitos + meta.feitos,
        faltam: soma.faltam + faltantes(meta), vencidos: soma.vencidos + meta.vencidos,
    }), { total: 0, feitos: 0, faltam: 0, vencidos: 0 });
    const media = obterProgressoFeedback(resumo.feitos, resumo.total).exibicao;

    return <div className="grid min-w-0 gap-3">
        <div><div {...layout?.item('relatorio_filtros', 'relatorio', 'Filtros')} className={css.barra}>
            <label className={rotuloCampo}>Mês
                <span className={campo + ' ' + css.mes}>
                    <span aria-hidden="true">{rotuloMes}</span><CalendarDays size={14} aria-hidden="true" />
                    <input type="month" value={mes} min="2000-01" max="2099-12"
                        onClick={(e) => e.currentTarget.showPicker?.()} onChange={(e) => {
                            if (e.target.validity.valid && e.target.value) { setSelecionada(null); aoAlterarMes(e.target.value); }
                        }} />
                </span>
            </label>
            <FiltroMultiplo rotulo="Unidade" todos="Todas as unidades" contagem={unidadesSelecionadas.length + ' unidades selecionadas'}
                opcoes={unidades.map((item) => ({ valor: String(item.id), nome: item.nome }))}
                selecionados={unidadesSelecionadas} aoSelecionar={setUnidadesSelecionadas} />
            <FiltroMultiplo rotulo="Professores" todos="Todos os professores" contagem={professoresSelecionados.length + ' professores selecionados'}
                opcoes={Array.from(opcoesProfessores, ([valor, nome]) => ({ valor, nome })).sort((a, b) => ordemNome.compare(a.nome, b.nome))}
                selecionados={professoresSelecionados} aoSelecionar={setProfessoresSelecionados} busca="Procurar professor" />
            <div className={rotuloCampo}>
                <label htmlFor={indicador + '-situacao'}>Situação / Desempenho</label>
                <select id={indicador + '-situacao'} className={campo} value={situacao} onChange={(e) => setSituacao(e.target.value)}>
                    <option value="">Todos</option>
                    <option value="faltantes">Com faltantes</option>
                    <option value="vencidos">Com vencidos</option>
                    <option value="batida">Meta batida ≥ 85%</option>
                    <option value="abaixo">Abaixo de 40%</option>
                </select>
            </div>
            <div className={rotuloCampo}>
                <label htmlFor={indicador + '-ordem'}>Ordenação</label>
                <select id={indicador + '-ordem'} className={campo} value={ordem} onChange={(e) => setOrdem(e.target.value)}>
                    <option value="">Nome (A → Z)</option>
                    <option value="menor">Menor percentual</option>
                    <option value="maior">Maior percentual</option>
                    <option value="faltantes">Mais faltantes</option>
                </select>
            </div>
            <div className={css.segmentado} role="group" aria-label="Visualização">
                {([{ valor: 'grade', nome: 'Grade compacta', Icone: LayoutGrid },
                    { valor: 'lista', nome: 'Lista densa', Icone: List }] as const).map(({ valor, nome, Icone }) =>
                    <motion.button key={valor} type="button" aria-pressed={visualizacao === valor}
                        onClick={() => setVisualizacao(valor)} whileTap={reduzir ? undefined : { scale: 0.97 }}>
                        {visualizacao === valor && <motion.span className={css.indicador} layoutId={reduzir ? undefined : indicador}
                            transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
                        <span><Icone size={14} aria-hidden="true" />{nome}</span>
                    </motion.button>)}
            </div>
        </div></div>
        {erro ? <p role="alert">{erro} <button type="button" className="underline" onClick={aoTentarNovamente}>Tentar novamente</button></p>
            : !metas ? <ModuleLoadingState title="Carregando metas de feedback…" />
            : <>
                <dl className={css.resumo} aria-label="Resumo consolidado do período">
                    <div><dt>Professores</dt><dd>{visiveis.length}</dd></div>
                    <div title="Percentual de feedbacks feitos sobre a meta total da equipe"><dt>Média da equipe</dt><dd>{media}%</dd></div>
                    <div><dt>Feitos / Meta</dt><dd>{resumo.feitos}/{resumo.total}</dd></div>
                    <div><dt>Faltam</dt><dd>{resumo.faltam}</dd></div>
                    <div><dt>Vencidos</dt><dd>{resumo.vencidos}</dd></div>
                </dl>
                {visiveis.length === 0 ? <p role="status" className="py-4 text-sm">
                    {metas.length === 0 ? 'Nenhuma aula realizada neste mês.' : 'Nenhum professor para os filtros selecionados.'}
                </p> : <div {...layout?.item('relatorio_metas', 'relatorio', 'Metas por professor')} className="min-w-0">
                    <motion.div key={visualizacao} initial={reduzir ? false : { opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }} transition={{ duration: reduzir ? 0 : 0.2 }}
                        className={visualizacao === 'grade' ? 'grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3' : css.lista}
                        tabIndex={visualizacao === 'lista' ? 0 : undefined} aria-label={visualizacao === 'lista' ? 'Lista densa de professores' : undefined}
                        role={visualizacao === 'lista' ? 'region' : undefined}>
                        {visiveis.map((meta, indice) => <ProfessorMeta key={meta.chave} meta={meta} visualizacao={visualizacao}
                            reduzir={Boolean(reduzir)} atraso={Math.min(indice, 5) * 0.035}
                            aoAbrir={podeDetalhar ? (botao) => {
                                botaoDetalhes.current = botao;
                                setSelecionada(meta);
                            } : undefined} />)}
                    </motion.div>
                </div>}
            </>}
        <AnimatePresence onExitComplete={() => botaoDetalhes.current?.focus()}>
            {selecionada && <ModalFeedback key={selecionada.chave} meta={selecionada} mes={mes} fechar={() => setSelecionada(null)} />}
        </AnimatePresence>
    </div>;
}

function ProfessorMeta({ meta, visualizacao, reduzir, atraso, aoAbrir }: {
    meta: Meta & ReturnType<typeof obterProgressoFeedback>; visualizacao: Visualizacao;
    reduzir: boolean; atraso: number; aoAbrir?: (botao: HTMLButtonElement) => void;
}) {
    const faltam = faltantes(meta);
    return <article className={css.professorMeta} data-visualizacao={visualizacao}>
        <header className={css.nomeProfessor}>
            <span className={css.avatar} aria-hidden="true">{obterIniciais(meta.professor)}</span>
            <h3 className="truncate font-semibold" title={meta.professor}>{meta.professor}</h3>
        </header>
        <div className={css.desempenho}>
            <span className={css.faixaAtual}>{meta.rotulo}</span>
            <strong className={css.percentual}>{meta.exibicao}%</strong>
            <div className={css.barraProgresso + ' h-2.5 rounded-full'} title={escala} role="progressbar"
                aria-label={'Feedbacks de ' + meta.professor} aria-valuemin={0} aria-valuemax={100}
                aria-valuenow={meta.exibicao} aria-valuetext={meta.exibicao + '% · ' + meta.rotulo}>
                <motion.span initial={reduzir ? false : { scaleX: 0 }} animate={{ scaleX: meta.percentual / 100 }}
                    transition={{ duration: reduzir ? 0 : 0.3, delay: reduzir ? 0 : atraso, ease: 'easeOut' }} />
                {marcosFeedback.slice(1, -1).map(([marco]) =>
                    <i key={marco} style={{ left: marco + '%' }} aria-hidden="true" />)}
            </div>
        </div>
        <dl className={css.metricas}>
            <div><dt>Feitos</dt><dd data-tom={meta.percentual === 100 ? 'completo' : 'feito'}>{meta.feitos}/{meta.total}</dd></div>
            <div><dt>Faltam</dt><dd data-tom={faltam ? 'pendente' : undefined}>{faltam}</dd></div>
            <div><dt>Vencidos</dt><dd data-tom={meta.vencidos ? 'vencido' : undefined}>{meta.vencidos}</dd></div>
        </dl>
        {aoAbrir && <motion.button type="button" className={css.abrirFeedback} onClick={(e) => aoAbrir(e.currentTarget)}
            aria-haspopup="dialog" aria-label={'Ver feedbacks de ' + meta.professor}
            whileTap={reduzir ? undefined : { scale: 0.97 }}>Ver feedbacks <ArrowRight size={13} aria-hidden="true" /></motion.button>}
    </article>;
}

function ModalFeedback({ meta, mes, fechar }: { meta: Meta; mes: string; fechar: () => void }) {
    const id = useId();
    const dialogo = useRef<HTMLDialogElement>(null);
    const reduzir = useReducedMotion();
    useEffect(() => {
        const elemento = dialogo.current;
        elemento?.showModal();
        return () => elemento?.close();
    }, []);

    return <dialog className={css.modal} ref={dialogo} aria-labelledby={id}
        onCancel={(e) => { e.preventDefault(); fechar(); }}>
        <motion.div className={css.fundoModal} aria-hidden="true" onClick={fechar}
            initial={reduzir ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: reduzir ? 0 : 0.2 }} />
        <motion.section className={css.painelModal} initial={reduzir ? false : { opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: reduzir ? 0 : 0.26, ease: 'easeOut' }}>
            <header>
                <div className="min-w-0"><h2 id={id} className="font-bold">Feedbacks</h2><p className="break-words text-sm">{meta.professor}</p></div>
                <button type="button" autoFocus aria-label="Fechar feedbacks" onClick={fechar}
                    className="r4-painel grid size-9 shrink-0 place-items-center rounded-lg border"><X size={18} aria-hidden="true" /></button>
            </header>
            <DetalhesFeedback chave={meta.chave} mes={mes} feitos={meta.feitos} total={meta.total} />
        </motion.section>
    </dialog>;
}

function DetalhesFeedback({ chave, mes, feitos, total }: { chave: string; mes: string; feitos: number; total: number }) {
    const [filtro, setFiltro] = useState<'faltantes' | 'feitos'>('faltantes');
    const [busca, setBusca] = useState('');
    const [selecionada, setSelecionada] = useState<Aula | null>(null);
    const abrirAula = useRef<number | null>(null);
    const lista = useRef<HTMLUListElement>(null);
    const voltar = useRef<HTMLButtonElement>(null);
    const [revisao, setRevisao] = useState(0);
    const [resultado, setResultado] = useState<{ consulta: string; aulas?: Aula[]; erro?: string }>();
    const consulta = mes + '/' + chave + '/' + revisao;
    const dados = resultado?.consulta === consulta ? resultado : undefined;

    useEffect(() => {
        if (dados) return;
        const pedido = new AbortController();
        const query = new URLSearchParams({ painel: 'metas', mes, chaveMeta: chave });
        fetch('/api/admin/operacao?' + query, { cache: 'no-store', signal: pedido.signal }).then(async (res) => {
            const json = await res.json();
            if (!res.ok) throw new Error(json.error || 'Não foi possível carregar os feedbacks.');
            if (!pedido.signal.aborted) setResultado({ consulta, aulas: json.aulas });
        }).catch((erro: Error) => {
            if (!pedido.signal.aborted) setResultado({ consulta, erro: erro.message });
        });
        return () => pedido.abort();
    }, [dados, chave, mes, consulta]);

    useEffect(() => {
        if (selecionada) voltar.current?.focus();
        else if (abrirAula.current !== null) lista.current?.querySelector<HTMLButtonElement>(
            '[data-aula="' + abrirAula.current + '"]',
        )?.focus();
    }, [selecionada]);

    const termo = normalizar(busca.trim());
    const aulas = dados?.aulas?.filter((aula) => Boolean(aula.feedback) === (filtro === 'feitos')
        && normalizar(aula.aluno).includes(termo));

    if (selecionada) return <div className={css.detalhes + ' ' + css.rolagemModal}>
        <button ref={voltar} type="button" className={css.voltar} onClick={() => setSelecionada(null)}>
            <ArrowLeft size={15} aria-hidden="true" /> Voltar para a lista de aulas
        </button>
        <div className={css.cabecalhoAula}><ResumoAula aula={selecionada} /></div>
        {selecionada.feedback ? <RegistroFeedback texto={selecionada.feedback.replace(/\*{1,3}([^*\r\n]+)\*{1,3}/g, '$1')} />
            : <p>O feedback desta aula ainda está pendente. {selecionada.vencido ? 'Prazo vencido.' : 'Dentro do prazo.'}</p>}
    </div>;

    return <div className={css.detalhes}>
        <div className={css.filtros} role="group" aria-label="Filtrar feedbacks">
            <button type="button" aria-pressed={filtro === 'faltantes'} onClick={() => setFiltro('faltantes')}>Faltantes ({Math.max(0, total - feitos)})</button>
            <button type="button" aria-pressed={filtro === 'feitos'} onClick={() => setFiltro('feitos')}>Feitos ({feitos})</button>
        </div>
        <Busca rotulo="Procurar aluno" valor={busca} aoAlterar={setBusca} />
        {!dados && <InlineLoadingState title="Carregando feedbacks…" />}
        {dados?.erro && <p role="alert">{dados.erro} <button type="button" className="underline" onClick={() => setRevisao(revisao + 1)}>Tentar de novo</button></p>}
        {aulas?.length === 0 && <p role="status">{termo ? 'Nenhuma aula para este aluno.' : 'Nenhum feedback nesta lista.'}</p>}
        {!!aulas?.length && <ul ref={lista} className={css.listaAulas + ' ' + css.rolagemModal}>{aulas.map((aula) => <li key={aula.id}>
            <button type="button" className={css.cardAula} data-aula={aula.id}
                onClick={() => { abrirAula.current = aula.id; setSelecionada(aula); }}>
                <ResumoAula aula={aula} />
                <ArrowRight size={15} className={css.setaAula} aria-hidden="true" />
            </button>
        </li>)}</ul>}
    </div>;
}

function ResumoAula({ aula }: { aula: Aula }) {
    const horario = [aula.inicio, aula.fim].filter(Boolean).join('–');
    return <span className={css.resumoAula}>
        <span className={css.dataAula}>{formatarDataBR(aula.data)}{horario && ' · ' + horario}</span>
        <strong>{aula.aluno}</strong>
        <span className={css.materiaAula}>{aula.materia}{aula.duracao > 0 && ' · ' + aula.duracao + ' min'}</span>
        <span className={css.statusAula} data-feito={Boolean(aula.feedback)}>{aula.feedback ? 'Feito' : 'Faltante'}</span>
    </span>;
}

