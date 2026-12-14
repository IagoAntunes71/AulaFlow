'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowDownLeft, ArrowUpRight, BookOpen, CalendarDays, GraduationCap, Paperclip, Plus, User, X } from 'lucide-react';
import { METODOS_CAIXA, reaisCaixa, servicoCaixa, totalCaixa, type AulaCaixa, type DadosCaixa, type LancamentoCaixa } from '@/lib/fluxo-caixa';
import { normalizarStatusAulaR4 } from '@/lib/agenda-status-r4';
import css from './FluxoCaixaR4.module.css';

const API = '/api/admin/fluxo-caixa';
const dataAula = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: '2-digit', month: 'short', year: '2-digit', timeZone: 'UTC' });
const statusAula: Record<string, string> = {
    realizado: 'Realizado', confirmado: 'Confirmado', agendado: 'Agendado', pendente: 'Pendente',
    reservado: 'Reservado', desmarcado_com_cobranca: 'Desmarcado com cobrança',
};
const abas = ['Dados', 'Serviços', 'Atendimentos'] as const;
type Aba = typeof abas[number];

function TabelaItens({ children }: { children: ReactNode }) {
    return <table className={css.tabela}><thead><tr><th>Descritivo do item</th><th>Qtd.</th><th>Valor</th><th aria-label="Ações" /></tr></thead>
        <tbody>{children}</tbody></table>;
}

export default function ModalFaturaCaixaR4({ inicial, escuro, mes, onFechar, onSalvar }: {
    inicial: LancamentoCaixa; escuro: boolean; mes: string; onFechar: () => void; onSalvar: () => void;
}) {
    const [l, setL] = useState(inicial);
    const [aba, setAba] = useState<Aba>('Dados');
    const [novos, setNovos] = useState<File[]>([]);
    const [alunos, setAlunos] = useState<{ id: number; nome: string }[]>([]);
    const [candidatas, setCandidatas] = useState<AulaCaixa[]>([]);
    const [carregandoAulas, setCarregandoAulas] = useState(false);
    const [buscando, setBuscando] = useState(false);
    const [buscaAula, setBuscaAula] = useState('');
    const [filtro, setFiltro] = useState('');
    const [editandoDesconto, setEditandoDesconto] = useState(inicial.desconto.valor > 0);
    const [salvando, setSalvando] = useState(false);
    const [erro, setErro] = useState('');
    const dialogo = useRef<HTMLDialogElement>(null);
    const botoesAba = useRef<(HTMLButtonElement | null)[]>([]);
    const reduzir = useReducedMotion();
    const saida = l.tipo === 'saida';

    useEffect(() => {
        const dialog = dialogo.current;
        const foco = document.activeElement;
        const anterior = document.body.style.overflow;
        dialog?.showModal();
        document.body.style.overflow = 'hidden';
        return () => {
            dialog?.close();
            document.body.style.overflow = anterior;
            if (foco instanceof HTMLElement) foco.focus();
        };
    }, []);
    useEffect(() => {
        if (saida) return;
        const pedido = new AbortController();
        fetch(API + '?alunos=1', { signal: pedido.signal }).then(async r => {
            if (!r.ok) throw new Error((await r.json()).error);
            setAlunos(await r.json());
        }).catch(e => { if (!pedido.signal.aborted) setErro(e.message); });
        return () => pedido.abort();
    }, [saida]);

    function atualizar<K extends keyof LancamentoCaixa>(campo: K, valor: LancamentoCaixa[K]) {
        setL(anterior => ({ ...anterior, [campo]: valor }));
    }

    function trocarAba(proxima: Aba) {
        setAba(proxima);
        setBuscando(false);
    }

    async function buscarAulas() {
        if (buscando) { setBuscando(false); return; }
        if (!l.alunoId) return;
        setBuscando(true);
        setCarregandoAulas(true);
        setBuscaAula('');
        try {
            const resposta = await fetch(API + '?aluno=' + l.alunoId, { cache: 'no-store' });
            const dados = await resposta.json();
            if (!resposta.ok) throw new Error(dados.error);
            setCandidatas(dados);
        } catch (e) {
            setErro((e as Error).message);
        } finally {
            setCarregandoAulas(false);
        }
    }

    async function salvar(e: FormEvent) {
        e.preventDefault();
        if (salvando) return;
        if (!l.descritivo.trim() || !l.data || l.fonte === 'Aluno' && !l.alunoId) {
            setErro('Preencha o descritivo, a data e o aluno quando a fonte for Aluno.');
            trocarAba('Dados');
            return;
        }
        if (l.itens.some(item => !item.descricao.trim() || item.quantidade < 1)) {
            setErro('Informe o descritivo e a quantidade de cada item.');
            trocarAba('Serviços');
            return;
        }
        setSalvando(true);
        setErro('');
        const { descritivo, status, metodo, fonte, alunoId, referencia, observacao, parcelas, itens, desconto } = l;
        const dados: DadosCaixa = { descritivo, status, metodo, fonte, alunoId, referencia, observacao, parcelas, itens, desconto };
        const form = new FormData();
        form.set('dados', JSON.stringify({ id: l.id, tipo: l.tipo, data: l.data, versao: l.versao, dados, mes,
            aulas: l.aulas.map(a => a.id), arquivos: l.arquivos.map(a => a.id) }));
        novos.forEach(arquivo => form.append('arquivo', arquivo));
        try {
            const resposta = await fetch(API, { method: 'PUT', body: form });
            if (!resposta.ok) throw new Error((await resposta.json()).error);
            onSalvar();
        } catch (e) {
            setErro((e as Error).message);
        } finally {
            setSalvando(false);
        }
    }

    const agrupadas = new Map<string, { qtd: number; valor: number }>();
    for (const aula of l.aulas) {
        const nome = servicoCaixa(aula);
        const grupo = agrupadas.get(nome) ?? { qtd: 0, valor: 0 };
        agrupadas.set(nome, { qtd: grupo.qtd + 1, valor: grupo.valor + aula.valor });
    }
    const disponiveis = candidatas.filter(aula => !l.aulas.some(a => a.id === aula.id) &&
        (servicoCaixa(aula) + ' ' + aula.professor + ' ' + aula.data).toLowerCase().includes(buscaAula.trim().toLowerCase()));
    const alunoNome = alunos.find(a => a.id === l.alunoId)?.nome || l.aulas[0]?.aluno || l.descritivo;
    const Icone = saida ? ArrowUpRight : ArrowDownLeft;
    const metodoLabel = saida ? 'Meio de pagamento da saída' : 'Meio de pagamento';
    const semItens = !l.itensOrigem.length && !l.itens.length;

    return createPortal(<dialog ref={dialogo} className={css.dialogo} aria-labelledby="fatura-titulo"
        onCancel={e => { e.preventDefault(); if (!salvando) onFechar(); }}
        onClick={e => { if (e.target === e.currentTarget && !salvando) onFechar(); }}>
        <motion.form className={css.modal} data-escuro={escuro} data-tipo={l.tipo} aria-busy={salvando}
            initial={reduzir ? false : { opacity: 0, y: 14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduzir ? undefined : { opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: reduzir ? 0 : 0.26, ease: 'easeOut' }} onSubmit={salvar}>
            <header className={css.cabecalhoModal} inert={salvando}>
                <span className={css.icone}><Icone size={25} /></span>
                <div className={css.nomeFatura}>
                    <small>{l.fonte}</small>
                    <h2 id="fatura-titulo">{l.descritivo || (saida ? 'Nova saída' : 'Nova entrada')}</h2>
                    <p>{alunoNome && alunoNome + ' · '}Ref. {l.competencia.slice(5)}/{l.competencia.slice(2, 4)}</p>
                </div>
                <div className={css.totalModal}><small>{saida ? 'Total dessa saída' : 'Total dessa fatura'}</small>
                    <strong>{reaisCaixa(totalCaixa(l))}</strong>
                    <motion.select aria-label="Status do pagamento" layout={reduzir ? false : 'position'}
                        className={css.badge} data-status={l.status} value={l.status}
                        onChange={e => atualizar('status', e.target.value as LancamentoCaixa['status'])}>
                        <option value="aberto">Em aberto</option><option value="pago">Pago</option>
                    </motion.select>
                </div>
                <button type="button" className={css.fechar} aria-label="Fechar fatura" onClick={onFechar} disabled={salvando}><X size={20} /></button>
            </header>
            <div inert={salvando} role="tablist" aria-label="Detalhes da fatura" className={css.abas}>
                {abas.map((item, i) => <button type="button" key={item} id={'fatura-aba-' + i}
                    ref={botao => { botoesAba.current[i] = botao; }} role="tab" aria-selected={aba === item}
                    aria-controls="fatura-conteudo" tabIndex={aba === item ? 0 : -1} onClick={() => trocarAba(item)}
                    onKeyDown={e => {
                        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
                        e.preventDefault();
                        const indice = e.key === 'Home' ? 0 : e.key === 'End' ? 2 : (i + (e.key === 'ArrowRight' ? 1 : 2)) % 3;
                        trocarAba(abas[indice]);
                        botoesAba.current[indice]?.focus();
                    }}>
                    {item}{aba === item && <motion.span className={css.indicador} layoutId={reduzir ? undefined : 'aba-fatura'}
                        transition={{ type: 'spring', stiffness: 430, damping: 36 }} />}
                </button>)}
            </div>
            <div inert={salvando} className={css.corpoModal} role="tabpanel" id="fatura-conteudo" aria-labelledby={'fatura-aba-' + abas.indexOf(aba)}>
                <AnimatePresence mode="wait" initial={false}>
                    <motion.div key={aba} className={css.campos}
                        initial={reduzir ? false : { opacity: 0, x: 7 }} animate={{ opacity: 1, x: 0 }}
                        exit={reduzir ? undefined : { opacity: 0, x: -7 }} transition={{ duration: reduzir ? 0 : 0.14 }}>
                    {aba === 'Dados' && <>
                        <label>Descritivo<input value={l.descritivo} maxLength={240} onChange={e => atualizar('descritivo', e.target.value)} /></label>
                        <div className={css.duas}>
                            <label>Data de referência<input type="date" value={l.data} onChange={e => atualizar('data', e.target.value)} /></label>
                            <label>{metodoLabel}<select value={l.metodo} onChange={e => atualizar('metodo', e.target.value as LancamentoCaixa['metodo'])}>
                                {Object.entries(METODOS_CAIXA).map(([valor, nome]) => <option key={valor} value={valor}>{nome}</option>)}
                            </select></label>
                        </div>
                        <div className={css.duas}>
                            <label>Referência<input placeholder="Documento / Ref" value={l.referencia} maxLength={160} onChange={e => atualizar('referencia', e.target.value)} /></label>
                            <label>Parcelas<input type="number" min={1} max={120} value={l.parcelas}
                                onChange={e => atualizar('parcelas', Number(e.target.value))} /></label>
                        </div>
                        <div className={css.duas}>
                            <label>Fonte<select value={l.fonte} onChange={e => setL(atual => ({ ...atual,
                                fonte: e.target.value as LancamentoCaixa['fonte'], alunoId: e.target.value === 'Aluno' ? atual.alunoId : null }))}>
                                {(saida ? ['Despesa'] : ['Aluno', 'Avulso']).map(f => <option key={f}>{f}</option>)}
                            </select></label>
                            <label>Aluno<select value={l.alunoId ?? ''} disabled={l.fonte !== 'Aluno'} onChange={e => atualizar('alunoId', Number(e.target.value) || null)}>
                                <option value="">Selecione um aluno</option>
                                {alunoNome && l.alunoId && !alunos.some(a => a.id === l.alunoId) && <option value={l.alunoId}>{alunoNome}</option>}
                                {alunos.map(a => <option key={a.id} value={a.id}>{a.nome}</option>)}
                            </select></label>
                        </div>
                        <label>Observação<textarea rows={3} maxLength={4000} value={l.observacao} onChange={e => atualizar('observacao', e.target.value)} /></label>
                        <div className={css.campos}><h3>Arquivos</h3>
                            <label className={css.anexar}><Paperclip size={18} />Enviar arquivo
                                <input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp" multiple onChange={e => {
                                    const anexos = [...novos, ...Array.from(e.target.files ?? [])];
                                    if (anexos.length + l.arquivos.length > 8 || anexos.some(a => a.size > 1024 * 1024) ||
                                        anexos.reduce((n, a) => n + a.size, 0) > 3 * 1024 * 1024) {
                                        setErro('Use até 8 arquivos, com até 1 MB por arquivo e 3 MB por envio.');
                                    } else { setNovos(anexos); setErro(''); }
                                    e.target.value = '';
                                }} />
                            </label>
                            {l.arquivos.map(a => <div key={a.id} className={css.arquivo}>
                                <a href={API + '?arquivo=' + a.id}>{a.nome}</a><button type="button" aria-label={'Remover ' + a.nome}
                                    onClick={() => atualizar('arquivos', l.arquivos.filter(arq => arq.id !== a.id))}><X size={15} /></button>
                            </div>)}
                            {novos.map((a, i) => <div key={a.name + ':' + i} className={css.arquivo}>
                                <span>{a.name}</span><button type="button" aria-label={'Remover ' + a.name}
                                    onClick={() => setNovos(lista => lista.filter((_, indice) => indice !== i))}><X size={15} /></button>
                            </div>)}
                        </div>
                    </>}
                    {aba === 'Serviços' && <>
                        <div className={css.listagemTopo}><h3>Lista de itens dessa fatura</h3><div className={css.acoes}>
                            <button type="button" aria-expanded={editandoDesconto} onClick={() => setEditandoDesconto(v => !v)}>Desconto</button>
                            <button type="button" className={css.primario} onClick={() => atualizar('itens', [...l.itens, { descricao: '', quantidade: 1, valor: 0 }])}>
                                <Plus size={15} />Inserir item</button>
                        </div></div>
                        {editandoDesconto && <div className={css.duas}>
                            <label>Tipo de desconto<select value={l.desconto.tipo} onChange={e => atualizar('desconto',
                                { tipo: e.target.value as 'reais' | 'percentual', valor: 0 })}>
                                <option value="reais">R$</option><option value="percentual">%</option>
                            </select></label>
                            <label>Desconto<input type="number" min={0} max={l.desconto.tipo === 'percentual' ? 100 : 1000000} step="0.01"
                                value={l.desconto.valor / 100} onChange={e => atualizar('desconto', { ...l.desconto, valor: Math.round(Number(e.target.value) * 100) })} /></label>
                        </div>}
                        <div className={css.tabelaScroll}><TabelaItens>
                            {l.itensOrigem.map((item, i) => <tr key={'origem-' + i}><td>{item.descricao}</td><td>{item.quantidade}</td><td>{reaisCaixa(item.valor)}</td><td /></tr>)}
                            {l.itens.map((item, i) => {
                                const editar = (mudanca: Partial<typeof item>) => atualizar('itens', l.itens.map((outro, k) => k === i ? { ...outro, ...mudanca } : outro));
                                return <tr key={i}><td><input aria-label={'Descritivo do item ' + (i + 1)} value={item.descricao}
                                    maxLength={240} onChange={e => editar({ descricao: e.target.value })} /></td>
                                    <td><input aria-label={'Quantidade do item ' + (i + 1)} type="number" min={1} max={1000}
                                        value={item.quantidade} onChange={e => editar({ quantidade: Number(e.target.value) })} /></td>
                                    <td><input aria-label={'Valor unitário em reais do item ' + (i + 1)} type="number" min={0} step="0.01"
                                        value={item.valor / 100} onChange={e => editar({ valor: Math.round(Number(e.target.value) * 100) })} /></td>
                                    <td><button type="button" className={css.fechar} aria-label={'Remover item ' + (i + 1)}
                                        onClick={() => atualizar('itens', l.itens.filter((_, k) => i !== k))}><X size={15} /></button></td>
                                </tr>;
                            })}
                            {semItens && <tr><td colSpan={4} className={css.vazio}>Nenhum item nessa fatura.</td></tr>}
                        </TabelaItens></div>
                        <h3>Total em atendimentos · {l.aulas.length}</h3>
                        <table className={css.tabela}><thead><tr><th>Serviço</th><th>Qtd.</th><th>Valor</th></tr></thead><tbody>
                            {[...agrupadas].map(([nome, item]) => <tr key={nome}><td>{nome}</td><td>{item.qtd}</td><td>{reaisCaixa(item.valor)}</td></tr>)}
                            {!agrupadas.size && <tr><td colSpan={3} className={css.vazio}>Nenhum atendimento vinculado.</td></tr>}
                        </tbody></table>
                    </>}
                    {aba === 'Atendimentos' && <>
                        <div className={css.listagemTopo}><h3>{l.aulas.length} atendimentos</h3><div className={css.acoes}>
                            <select aria-label="Filtrar por matéria" value={filtro} onChange={e => setFiltro(e.target.value)}>
                                <option value="">Todos os serviços</option>
                                {[...new Set(l.aulas.map(aula => aula.materia))].sort().map(m => <option key={m}>{m}</option>)}
                            </select>
                            {!saida && <button type="button" className={css.primario} disabled={!l.alunoId}
                                aria-expanded={buscando} onClick={() => void buscarAulas()}><Plus size={16} />Inserir</button>}
                        </div></div>
                        {buscando && <div className={css.painelBusca}>
                            <input type="search" aria-label="Buscar atendimentos" placeholder="Matéria, professor ou data"
                                value={buscaAula} onChange={e => setBuscaAula(e.target.value)} />
                            {carregandoAulas ? <p role="status">Buscando atendimentos…</p> : disponiveis.length ? disponiveis.map(a => <button type="button"
                                key={a.id} onClick={() => { atualizar('aulas', [...l.aulas, a]); setFiltro(''); }}>
                                <Plus size={15} />{a.data.split('-').reverse().join('/')} · {servicoCaixa(a)} · {a.professor}
                            </button>) : <p>Nenhum atendimento disponível.</p>}
                        </div>}
                        <div className={css.atendimentos}>
                            {l.aulas.filter(a => !filtro || a.materia === filtro).map(a => {
                                const financeiro = l.versao === 0 && l.status === inicial.status ? a.statusFinanceiro ?? l.status : l.status;
                                return <article key={a.id} className={css.atendimento}>
                                <div className={css.linhaAula}><strong><CalendarDays size={16} />{dataAula.format(new Date(a.data + 'T12:00:00Z'))}</strong>
                                    <span className={css.badge} data-status="pago">{statusAula[normalizarStatusAulaR4(a.status)] ?? a.status}</span>
                                    <button type="button" className={css.fechar} aria-label={'Desvincular atendimento de ' + a.data}
                                        onClick={() => { atualizar('aulas', l.aulas.filter(item => item.id !== a.id)); setFiltro(''); }}><X size={17} /></button>
                                </div>
                                <div className={css.linhaPessoas}><span><User size={15} />{a.aluno}</span><span><GraduationCap size={16} />{a.professor}</span></div>
                                <p><BookOpen size={15} />{servicoCaixa(a)}</p>
                                <footer><span>Valor <span className={css.badge} data-status={financeiro}>{financeiro === 'pago' ? 'Pago' : 'Em aberto'}</span></span>
                                    <strong>{reaisCaixa(a.valor)}</strong></footer>
                            </article>;
                            })}
                            {!l.aulas.length && <p className={css.vazio}>Nenhum atendimento vinculado.</p>}
                        </div>
                    </>}
                    </motion.div>
                </AnimatePresence>
            </div>
            <footer className={css.rodapeModal}>
                {erro && <p className={css.erro} role="alert">{erro}</p>}
                <motion.button type="submit" disabled={salvando} whileTap={reduzir ? undefined : { scale: 0.99 }}>
                    {salvando ? 'Salvando…' : saida ? 'Salvar saída' : 'Salvar entrada'}
                </motion.button>
            </footer>
        </motion.form>
    </dialog>, document.body);
}

