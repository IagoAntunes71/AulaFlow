'use client';

import { eventoPacotesR4, type SaldoPacote } from '@/lib/pacotesSaldo';
import { ProgressoSaldoPacote } from './admin/SaldoPacoteR4';

import ModuleLoadingState, { InlineLoadingState, useModuleEntryLoading } from '@/components/ui/ModuleLoadingState';
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useRef, useEffect, useState, type FormEvent } from 'react';
import { BookOpen, ChevronDown, ReceiptText, Clock3, RotateCcw, ChevronLeft, ChevronRight, Plus, QrCode, Wallet, X } from 'lucide-react';
import { AtividadePixR4, DistribuicaoPixR4, IndicadoresPixR4, type DadosPixR4, type FiltroPix } from './admin/VisaoPixR4';
import { NumeroInicio } from './portal/InicioMotion';
import ModalFinanceiroAdminR4 from './admin/ModalFinanceiroAdminR4';
import SeletorCompetenciaR4, { competenciaAtualR4, formatarMesCompetencia } from './admin/SeletorCompetenciaR4';
import HistoricoPix from './portal/HistoricoPix';
import LaunchPackageModal from './LaunchPackageModal';
import ConferenciaPixR4 from './ConferenciaPixR4';
import { descontoPosPago } from '@/utils/descontoPosPago';
import ResumoCarteira from './portal/ResumoCarteira';
import { DetalhesCarteira, PendenciasCarteira } from './portal/ModalCarteira';
import PacotesPixPortal from './portal/PacotesPixPortal';

type Aluno = { id: number; nome_aluno: string; serie?: string; colegio_nome?: string; saldoPacote?: SaldoPacote };
type Aula = { quitada?: boolean; inicio?: string; fim?: string; pendente_centavos?: number | null; id: number; aluno_id: number; aluno_nome?: string; data: string; materia: string; status: string; modelo_cobranca: string;
    cobertura: 'reservado' | 'consumido' | 'revisao' | null; valor: number | null; avulso: number; em_cobranca: boolean };
type Cobranca = { id: string; modelo: string; estado: string; vencimento: string; total: number; valor_atual: number };
type Movimento = { id: string; tipo: string; valor: number; aula_id: number | null; criado_em: string; operador?: string; nota?: string };
type Aviso = { id: string; aula_id: number; mensagem: string; aluno_id?: number; nome_aluno?: string };
type Painel = { cadastro?: Omit<Aluno, 'id'>; saldoPacote?: SaldoPacote; pacoteAvulso: number; carteira: { modelo_cobranca: string; saldo: number; comprometido: number; consumido: number };
    aulas: Aula[]; cobrancas: Cobranca[]; movimentos: Movimento[]; avisos: Aviso[]; reposicoes: { id: string; valor: number; aula_id: number }[]; admin: boolean; chavePix?: string };

const reais = (centavos: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(centavos / 100);
const dataBR = (data: string) => data.slice(0, 10).split('-').reverse().join('/');
const hoje = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Bahia' }).format(new Date());
const foco = 'transition-all duration-150 focus:ring-2 focus:ring-sky-500/30';
const campo = 'min-w-0 rounded-lg border border-[var(--r4-borda,#b8c7d3)] bg-[var(--r4-painel,#fff)] p-2 ' + foco;
const acao = 'rounded-lg border border-[var(--r4-borda,#b8c7d3)] px-3 py-2 text-sm font-semibold transition-all duration-150 ease-out active:scale-[0.98] hover:shadow-md disabled:opacity-50';
const rotulos: Record<string, string> = {
    reservado: 'Coberta', consumido: 'Consumida', revisao: 'Em revisão',
    pendente: 'Pendente', pago: 'Pago', cancelado: 'Cancelado', pre_pago: 'Pré-pago', pos_pago: 'Pós-pago',
    recarga: 'Recarga', compromisso: 'Crédito comprometido', consumo: 'Consumo', liberacao: 'Liberação',
    estorno: 'Estorno ao saldo', reembolso: 'Reembolso em dinheiro', correcao: 'Correção',
};
const ativa = ['agendado', 'confirmado', 'reservado', 'pendente', 'realizado', 'concluido', 'desmarcado_com_cobranca'];
type AcaoFinanceira = { acao: string; titulo: string; id?: string | number; modelo?: string; valor?: number; aulas?: number[] };

export default function FinanceiroR4({ familia = false, alunoInicial = 0, escuro = false, embutido = false, destinoCarteira, onFechar, naRecepcao = false, pagina = false }: {
    naRecepcao?: boolean; familia?: boolean; alunoInicial?: number; escuro?: boolean; embutido?: boolean; destinoCarteira?: string; onFechar?: () => void; pagina?: boolean;
}) {
    const [abaFinanceira, setAbaFinanceira] = useState<'pix' | 'fechamento'>(alunoInicial ? 'fechamento' : 'pix');
    const [filtroPix, setFiltroPix] = useState<FiltroPix>('Pendentes');
    const [revisaoFila, setRevisaoFila] = useState(0);
    const [visaoPix, setVisaoPix] = useState<DadosPixR4 | null>(null);
    const [erroPix, setErroPix] = useState('');
    const buscandoPix = pagina && abaFinanceira === 'pix' && !visaoPix && !erroPix;
    const entradaPix = useModuleEntryLoading(buscandoPix);
    const [resumoFila, setResumoFila] = useState<{ quantidade: number; total: number } | null>(null);
    const [aluno, setAluno] = useState(alunoInicial);
    const [lancar, setLancar] = useState<number | null>(null);
    const reduzido = useReducedMotion();
    const direcaoMes = useRef(1);
    const toqueCarteira = reduzido ? undefined : { scale: 0.97 };
    const [extratoAberto, mostrarExtrato] = useState(false);
    const [mes, setMes] = useState(() => pagina ? competenciaAtualR4() : hoje().slice(0, 7));
    const [busca, setBusca] = useState('');
    const [alunos, setAlunos] = useState<Aluno[]>([]);
    const [recentes, setRecentes] = useState<Aviso[]>([]);
    const [selecao, setSelecao] = useState<number[]>([]);
    const [dados, setDados] = useState<Painel | null>(null);
    const [revisao, setRevisao] = useState(0);
    const [erro, setErro] = useState('');
    const [aviso, setAviso] = useState('');
    const [operacao, setOperacao] = useState<AcaoFinanceira | null>(null);
    const [salvando, setSalvando] = useState(false);

    useEffect(() => {
        if (!pagina) return;
        const atualizarSaldo = () => setRevisao(valor => valor + 1);
        window.addEventListener(eventoPacotesR4, atualizarSaldo);
        return () => window.removeEventListener(eventoPacotesR4, atualizarSaldo);
    }, [pagina]);

    useEffect(() => {
        const controle = new AbortController();
        const query = new URLSearchParams({ aluno: String(aluno), mes, familia: familia ? '1' : '0', busca });
        if (pagina && abaFinanceira === 'fechamento') query.set('pacotes', '1');
        const timer = setTimeout(async () => {
            try {
                const res = await fetch('/api/financeiro-r4?' + query, { cache: 'no-store', signal: controle.signal });
                const json = await res.json();
                if (!res.ok) throw new Error(json.error);
                if (controle.signal.aborted) return;
                if (familia || aluno) setDados(json);
                else { setAlunos(json.alunos); setRecentes(json.recentes); }
                setErro('');
            } catch (falha) {
                if (!controle.signal.aborted) setErro(falha instanceof Error ? falha.message : 'Falha de conexão.');
            }
        }, familia || aluno ? 0 : 200);
        return () => { clearTimeout(timer); controle.abort(); };
    }, [aluno, mes, familia, busca, revisao, pagina, abaFinanceira]);

    useEffect(() => {
        if (!pagina) return;
        const controle = new AbortController();
        setVisaoPix(null);
        setErroPix('');
        fetch('/api/financeiro-r4/painel?mes=' + encodeURIComponent(mes), { signal: controle.signal, cache: 'no-store' })
            .then(async res => {
                const resultado = await res.json();
                if (!res.ok) throw new Error(resultado.error);
                if (!controle.signal.aborted) setVisaoPix(resultado);
            }).catch((falha: Error) => {
                if (!controle.signal.aborted) setErroPix(falha.message || 'Falha ao carregar a visão financeira.');
            });
        return () => controle.abort();
    }, [pagina, mes, revisaoFila, revisao]);

    function selecionarAluno(id: number) {
        setAluno(id);
        setDados(null);
        setSelecao([]);
        setOperacao(null);
        setAviso('');
    }

    async function executar(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        if (!operacao || salvando) return;
        const campos = new FormData(e.currentTarget);
        const quantia = String(campos.get('valor') ?? '').replace(',', '.');
        if (campos.has('valor') && !/^-?\d+(?:\.\d{1,2})?$/.test(quantia)) {
            setErro('Informe o valor em reais com até duas casas decimais.');
            return;
        }
        setSalvando(true);
        setErro('');
        try {
            const res = await fetch('/api/financeiro-r4', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    ...operacao, aluno: familia ? selecionadas[0]?.aluno_id : aluno, familia, mes, vencimento: campos.get('vencimento'),
                    valor: campos.has('valor') ? Math.round(Number(quantia) * 100) : undefined,
                    reposicao: campos.get('reposicao'), nota: campos.get('nota'), referencia: campos.get('referencia'), dataPagamento: campos.get('dataPagamento'),
                }),
            });
            const json = await res.json();
            if (!res.ok) throw new Error(json.error);
            setOperacao(null);
            setSelecao([]);
            setAviso(operacao.acao === 'solicitarPix' ? 'Solicitação criada. O saldo muda após a conferência do pagamento.' : 'Operação registrada.');
            setRevisao((v) => v + 1);
        } catch (falha) {
            setErro(falha instanceof Error ? falha.message : 'Falha de conexão.');
        } finally { setSalvando(false); }
    }

    const selecionadas = dados?.aulas.filter((aula) => selecao.includes(aula.id)) || [];
    const percentual = selecionadas.length >= 8 ? 85 : selecionadas.length >= 4 ? 90 : 100;
    const total = selecionadas.reduce((soma, aula) => soma + aula.avulso * percentual / 100, 0);
    const pedeValor = operacao && ['baixar', 'reembolso', 'correcao'].includes(operacao.acao);
    const pedeMotivo = operacao && ['estornar', 'reembolso', 'correcao'].includes(operacao.acao);
    const pedeVencimento = !familia && operacao && ['solicitarPix', 'fecharMes'].includes(operacao.acao);
    const [oculto, setOculto] = useState(false);
    const [modalCarteira, setModalCarteira] = useState<'pacotes' | 'pendencias' | 'historico' | null>(null);
    const [creditosTeste, setCreditosTeste] = useState(0);
    const valorVisivel = (valor: number) => oculto ? 'R$ •••••' : reais(valor);
    const [aulaDetalhes, setAulaDetalhes] = useState<Aula | null>(null);
    const pendencias = dados?.aulas.filter((aula) => Number(aula.pendente_centavos) > 0) ?? [];
    const quantidadePendente = pendencias.length;
    const subtotalPendente = pendencias.reduce((soma, aula) => soma + Number(aula.pendente_centavos), 0);
    const descontoPendente = descontoPosPago(subtotalPendente, quantidadePendente);
    function mudarCompetencia(valor: string) {
        if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(valor) || valor === mes || salvando) return;
        setMes(valor); setDados(null); setOperacao(null); setSelecao([]);
    }
    function avancarMes(delta: number) {
        const data = new Date(mes + '-01T12:00:00Z');
        data.setUTCMonth(data.getUTCMonth() + delta);
        mudarCompetencia(data.toISOString().slice(0, 7));
    }
    const superficie = escuro ? 'bg-[#151E32]' : 'bg-white';
    const formularioOperacao = operacao && <form key={operacao.acao + ':' + (operacao.id ?? '')} onSubmit={(e) => void executar(e)}
                    className={pagina ? "grid gap-3" : "sticky bottom-0 grid gap-2 rounded-xl border border-slate-500/35 bg-[var(--r4-painel,#fff)] p-3 shadow-lg"}>
                    {!pagina && <h3 className="font-semibold">{operacao.titulo}</h3>}
                    {pagina && erro && <p role="alert" className="rounded-lg bg-rose-500/15 p-2 text-sm">{erro}</p>}
                    {operacao.modelo && <p className="text-sm">{operacao.modelo === 'pos_pago' ? 'As novas aulas serão cobradas por boleto no fechamento do mês.' : 'As novas aulas seguirão o fluxo pré-pago.'}</p>}
                    {operacao.valor !== undefined && !pedeValor && operacao.acao !== 'cobrir' && <p className="text-sm">Valor {valorVisivel(operacao.valor)}</p>}
                    {pedeVencimento && <label className="grid gap-1 text-sm">Vencimento<input className={campo} name="vencimento" type="date" min={hoje()} defaultValue={hoje()} required /></label>}
                    {familia && operacao.acao === 'solicitarPix' && <p className="text-sm">O desconto fica válido até o fim de hoje.</p>}
                    {pedeValor && <>
                        <label className="grid gap-1 text-sm">Valor em reais<input className={campo} name="valor" inputMode="decimal"
                            defaultValue={operacao.valor === undefined ? undefined : (operacao.valor / 100).toFixed(2)} required /></label>
                        <label className="grid gap-1 text-sm">{operacao.acao === 'correcao' ? 'Referência do ajuste' : 'Referência do comprovante'}
                            <input className={campo} name="referencia" maxLength={120} required /></label>
                    </>}
                    {operacao.acao === 'baixar' && <label className="grid gap-1 text-sm">Data efetiva de pagamento
                        <input className={campo} name="dataPagamento" type="date" max={hoje()} defaultValue={hoje()} required /></label>}
                    {operacao.acao === 'cobrir' && !!dados?.reposicoes.length && (
                        <label className="grid gap-1 text-sm">Crédito para reposição de aula da mesma duração
                            <select name="reposicao" className={campo} defaultValue="">
                                <option value="">Usar saldo pelo preço avulso</option>
                                {dados.reposicoes.map((r) => <option key={r.id} value={r.id}>Aula #{r.aula_id} · {reais(r.valor)}</option>)}
                            </select>
                        </label>
                    )}
                    {pedeMotivo && <label className="grid gap-1 text-sm">Motivo<input className={campo} name="nota" maxLength={250} required /></label>}
                    <div className="flex justify-end gap-2">
                        <button className={acao} type="button" disabled={salvando} onClick={() => setOperacao(null)}>Voltar</button>
                        <button className={acao + ' bg-sky-700 text-white hover:brightness-110'} disabled={salvando}>{salvando ? 'Registrando…' : 'Confirmar'}</button>
                    </div>
                </form>;
    const conteudo = (
            <div className="space-y-4 p-4">
                {erro && (!pagina || !operacao) && <p role="alert" className="rounded-lg bg-rose-500/15 p-2 text-sm">{erro}</p>}
                {aviso && <p role="status" className="rounded-lg bg-emerald-500/15 p-2 text-sm">{aviso}</p>}
                {!familia && !pagina && <>
                    <button type="button" className={acao} onClick={() => setLancar(0)}>Lançar Pacote de Aulas</button>
                    <ConferenciaPixR4 />
                    {lancar !== null && <LaunchPackageModal mes={hoje().slice(0, 7)} escuro={escuro} fechar={() => setLancar(null)}
                        atualizar={() => setRevisao((v) => v + 1)} />}
                </>}
                {!aluno && !familia && <>
                    <label className="grid gap-1 text-sm font-semibold">Buscar aluno
                        <input className={campo} value={busca} onChange={(e) => setBusca(e.target.value)} />
                    </label>
                    {!pagina && recentes.length > 0 && <section className="space-y-2 rounded-xl bg-sky-500/10 p-3">
                        <h3 className="font-semibold">Avisos do atendimento</h3>
                        {recentes.map((item) => <button key={item.id} className={acao + ' block text-left'} type="button"
                            onClick={() => selecionarAluno(Number(item.aluno_id))}>{item.nome_aluno} · {item.mensagem}</button>)}
                    </section>}
                    <ul className="grid gap-2 sm:grid-cols-2">{alunos.map((item) => <li key={item.id}>
                        <motion.button type="button" whileTap={pagina ? toqueCarteira : undefined}
                            className={acao + ' w-full text-left motion-safe:hover:-translate-y-0.5 hover:border-sky-500/60 duration-200' + (pagina ? ' flex items-center gap-3 p-3' : '')}
                            onClick={() => selecionarAluno(item.id)}>
                            {pagina && <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-sky-500/15">{item.nome_aluno.trim().split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase()}</span>}
                            <span className="min-w-0 break-words">{item.nome_aluno}{pagina && <small className="block font-normal opacity-75">{[item.serie, item.colegio_nome].filter(Boolean).join(' · ')}</small>}</span>
                        </motion.button>
                        {pagina && item.saldoPacote && item.saldoPacote.totalPacote > 0 && <div className="px-3 pb-2 pt-1.5">
                            <ProgressoSaldoPacote saldo={item.saldoPacote} renovar={() => setLancar(item.id)} />
                        </div>}
                    </li>)}</ul>
                </>}
                {(familia || aluno > 0) && <>
                    {embutido ? <>
                        {dados && <ResumoCarteira mes={mes} saldo={dados.carteira.saldo} comprometido={dados.carteira.comprometido}
                            aulasDisponiveis={dados.pacoteAvulso > 0 ? Math.max(0, Math.floor(Number(dados.carteira.saldo) / dados.pacoteAvulso)) : 0}
                            quantidade={quantidadePendente} aberto={descontoPendente.total} subtotal={subtotalPendente} desconto={descontoPendente.percentual} onPendencias={() => setModalCarteira('pendencias')}
                            formatar={valorVisivel} oculto={oculto} alternar={() => setOculto((v) => !v)} escuro={escuro} />}
                        <div className={`grid grid-cols-2 gap-2 rounded-2xl border border-slate-500/25 p-2 sm:grid-cols-3 ${superficie}`}>
                            <motion.button whileTap={toqueCarteira} type="button" className={acao + ' r4-acao flex items-center justify-center gap-1 hover:brightness-110'}
                                onClick={() => setModalCarteira('pacotes')}><Plus size={15} />Comprar Pacote</motion.button>
                            <motion.button whileTap={toqueCarteira} type="button" className={acao} onClick={() => setModalCarteira('pendencias')}>Pagar Pendências</motion.button>
                            <div className="col-span-2 flex items-center justify-center gap-1 sm:col-span-1">
                                <motion.button whileTap={toqueCarteira} type="button" aria-label="Competência anterior" className={acao} disabled={salvando} onClick={() => { direcaoMes.current = -1; avancarMes(-1); }}><ChevronLeft size={16} /></motion.button>
                                <label className="relative grid min-h-10 min-w-24 place-items-center text-sm font-semibold capitalize focus-within:ring-2 focus-within:ring-sky-500/30">
                                    <AnimatePresence initial={false} mode="popLayout">
                                    <motion.span key={mes} initial={reduzido ? false : { x: 8 * direcaoMes.current, opacity: 0 }}
                                        animate={{ x: 0, opacity: 1 }} exit={{ x: -8 * direcaoMes.current, opacity: 0 }}
                                        transition={{ duration: reduzido ? 0 : 0.16 }}>
                                    {new Intl.DateTimeFormat('pt-BR', { month: 'short', year: 'numeric', timeZone: 'UTC' })
                                        .format(new Date(mes + '-01T12:00:00Z')).replace('. de ', '/').replace(' de ', '/')}
                                    </motion.span></AnimatePresence>
                                    <input aria-label="Competência" type="month" value={mes} disabled={salvando}
                                        onChange={(e) => mudarCompetencia(e.target.value)}
                                        className="absolute inset-0 w-full cursor-pointer opacity-0 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:w-full" />
                                </label>
                                <motion.button whileTap={toqueCarteira} type="button" aria-label="Próxima competência" className={acao} disabled={salvando} onClick={() => { direcaoMes.current = 1; avancarMes(1); }}><ChevronRight size={16} /></motion.button>
                            </div>
                        </div>
                        {process.env.NODE_ENV === 'development' && creditosTeste > 0 && <p role="status" className="text-sm">Créditos de teste da família: {reais(creditosTeste)}</p>}
                    </> : <div className="flex flex-wrap items-end gap-2">
                        {pagina && dados?.cadastro && <div className="mr-auto flex items-center gap-3">
                            <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-sky-500/15 font-bold">{dados.cadastro.nome_aluno.trim().split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase()}</span>
                            <div className="grid gap-1"><strong>{dados.cadastro.nome_aluno}</strong>
                                <small className="opacity-75">{[dados.cadastro.serie, dados.cadastro.colegio_nome].filter(Boolean).join(' · ')}</small>
                                <ProgressoSaldoPacote saldo={dados.saldoPacote} renovar={() => setLancar(aluno)} />
                            </div>
                        </div>}
                        {!familia && <button type="button" className={acao} disabled={salvando} onClick={() => selecionarAluno(0)}>Trocar aluno</button>}
                        {pagina ? <SeletorCompetenciaR4 valor={mes} alterar={mudarCompetencia} escuro={escuro} disabled={salvando} /> :
                            <label className="grid gap-1 text-sm">Competência
                            <input type="month" required className={campo} value={mes} disabled={salvando}
                                onChange={(e) => { if (e.target.value) { setMes(e.target.value); setDados(null); setOperacao(null); setSelecao([]); } }} />
                        </label>}
                    </div>}
                    {dados ? <>
                        {!embutido && (pagina ? <section className="grid gap-3 sm:grid-cols-3" aria-label="Resumo de crédito">
                            {([
                                ['Disponível', dados.carteira.saldo, Wallet],
                                ['Comprometido', dados.carteira.comprometido, Clock3],
                                ['Consumido', dados.carteira.consumido, ReceiptText],
                            ] as const).map(([titulo, valor, Icone]) => <div key={titulo} className="rounded-2xl border border-current/10 p-4">
                                <Icone size={18} aria-hidden="true" className="mb-2 text-sky-500" />
                                <p className="text-sm">{titulo}</p><strong className="text-xl tabular-nums"><NumeroInicio valor={Number(valor)} formatar={reais} /></strong>
                            </div>)}
                        </section> : <section className="grid gap-2 rounded-xl bg-sky-500/10 p-3 text-sm sm:grid-cols-3" aria-label="Resumo de crédito">
                            <p>Disponível <strong className="block text-lg">{reais(dados.carteira.saldo)}</strong></p>
                            <p>Comprometido <strong className="block text-lg">{reais(dados.carteira.comprometido)}</strong></p>
                            <p>Consumido <strong className="block text-lg">{reais(dados.carteira.consumido)}</strong></p>
                        </section>)}
                        {dados.carteira.modelo_cobranca === 'pre_pago' && Number(dados.carteira.saldo) < 10000 &&
                            <p className="text-sm">Saldo disponível abaixo de {reais(10000)}.</p>}
                        {!familia && <div className={"flex flex-wrap gap-2 " + (pagina ? "[&_button]:rounded-full" : "")}>
                            <span className="self-center text-sm font-medium">Novas aulas · {rotulos[dados.carteira.modelo_cobranca]}</span>
                            {!pagina && <button className={acao} type="button" onClick={() => setOperacao({ acao: 'modelo', titulo: 'Alterar modelo para novas aulas',
                                modelo: dados.carteira.modelo_cobranca === 'pre_pago' ? 'pos_pago' : 'pre_pago' })}>Alterar modelo</button>}
                            <button className={acao} type="button" disabled={mes >= hoje().slice(0, 7)}
                                onClick={() => setOperacao({ acao: 'fecharMes', titulo: 'Gerar fechamento pós-pago' })}>Fechar mês</button>
                            {dados.admin && <>
                                <button className={acao} type="button" onClick={() => setOperacao({ acao: 'reembolso', titulo: 'Registrar devolução já feita' })}>Registrar reembolso</button>
                                <button className={acao} type="button" onClick={() => setOperacao({ acao: 'correcao', titulo: 'Corrigir saldo' })}>Corrigir saldo</button>
                            </>}
                        </div>}
                        {!pagina && dados.avisos.length > 0 && <ul className="space-y-2 rounded-xl bg-amber-500/10 p-3 text-sm">
                            {dados.avisos.map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2">
                                <span>Aula #{item.aula_id} · {item.mensagem}</span>
                                <button className={acao} type="button" onClick={() => setOperacao({ acao: 'lerAviso', id: item.id, titulo: 'Marcar aviso como lido' })}>Marcar como lido</button>
                            </li>)}
                        </ul>}
                        <section className={pagina ? "space-y-3 rounded-xl border border-current/10 p-4" : "space-y-2"}><h3 className="font-semibold">{familia ? "Aulas e pendências de pagamento" : "Aulas do mês"}</h3>
                            {!dados.aulas.length && <p className="text-sm">Nenhuma aula nesta competência.</p>}
                            <ul className={embutido ? "grid gap-2" : "divide-y divide-slate-500/20"}>{dados.aulas.map((aula, indice) => {
                                const pre = aula.modelo_cobranca === 'pre_pago';
                                const elegivel = pre && !aula.cobertura && !aula.em_cobranca && ativa.includes(aula.status || 'confirmado');
                                if (embutido) {
                                    const status = aula.quitada || aula.cobertura === 'consumido' ? 'Pago' : aula.em_cobranca ? 'Pendente'
                                        : aula.cobertura ? rotulos[aula.cobertura] : elegivel ? 'Sem cobertura'
                                        : ({ agendado: 'Agendada', confirmado: 'Confirmada', realizado: 'Realizada', concluido: 'Realizada', desmarcado_com_cobranca: 'Desmarcada c/ cobrança', desmarcado_sem_cobranca: 'Desmarcada s/ cobrança' } as Record<string,string>)[aula.status] || rotulos[aula.status] || aula.status.replaceAll('_', ' ');
                                    return <motion.li key={mes + ':' + aula.id} className="relative"
                                        initial={reduzido ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                                        transition={{ duration: reduzido ? 0 : 0.22, delay: reduzido ? 0 : Math.min(indice, 10) * 0.035 }}>
                                        <motion.button whileTap={toqueCarteira} type="button" aria-label={`Detalhes da aula de ${aula.materia}`} onClick={() => setAulaDetalhes(aula)} className={`grid w-full cursor-pointer text-left active:scale-[0.98] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 rounded-2xl border border-slate-500/25 p-3 transition-colors duration-200 ${superficie}`}>
                                        <span className="grid size-9 place-items-center rounded-xl bg-sky-500/15 text-sky-500"><BookOpen size={17} aria-hidden="true" /></span>
                                        <div className="min-w-0">
                                            <p className="break-words text-sm font-bold">{aula.materia}</p>
                                            <p className="text-xs opacity-80">{dataBR(aula.data)} · {rotulos[aula.modelo_cobranca]}</p>
                                            {familia && aula.aluno_nome && <span className="mt-1 inline-block max-w-full truncate whitespace-nowrap rounded-full bg-sky-500/10 px-2 py-0.5 text-[11px]">{aula.aluno_nome}</span>}
                                        </div>
                                        <div className="grid justify-items-end gap-1 text-right">
                                            <strong className="whitespace-nowrap text-sm">{valorVisivel(aula.pendente_centavos ?? aula.valor ?? aula.avulso)}</strong>
                                            <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${(aula.em_cobranca || status === "Em revisão")
                                                ? escuro ? 'bg-amber-400/15 text-amber-300' : 'bg-amber-100 text-amber-800'
                                                : ['Pago', 'Realizada'].includes(status) ? escuro ? 'bg-emerald-400/15 text-emerald-300' : 'bg-emerald-100 text-emerald-800'  : status === 'Agendada' ? 'bg-sky-500/15' : status === 'Desmarcada c/ cobrança' ? 'bg-rose-500/10' : 'bg-slate-500/15'}`}>• {status}</span>
                                        </div>
                                    </motion.button>
                                            {elegivel && <label className="mt-1 flex items-center gap-1 text-xs">
                                                <input type="checkbox" className={foco} checked={selecao.includes(aula.id)} disabled={familia && selecionadas.some((item) => item.aluno_id !== aula.aluno_id)}
                                                    onChange={(e) => setSelecao((ids) => e.target.checked ? [...ids, aula.id] : ids.filter((id) => id !== aula.id))} />
                                                Selecionar para Pix
                                            </label>}
                                    </motion.li>;
                                }
                                return <li key={aula.id} className={pagina ? "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-lg px-2 py-2.5 text-sm motion-safe:transition-colors hover:bg-sky-500/5" : "flex flex-wrap items-center justify-between gap-2 py-2 text-sm"}>
                                    <label className="flex items-center gap-2">
                                        {elegivel && <input className={foco} type="checkbox" checked={selecao.includes(aula.id)}
                                            onChange={(e) => setSelecao((ids) => e.target.checked ? [...ids, aula.id] : ids.filter((id) => id !== aula.id))} />}
                                        {pagina ? <span className="min-w-0"><strong className="block break-words">{aula.materia}</strong>
                                            <span className="text-xs opacity-75">{dataBR(aula.data)}</span></span> : <>{dataBR(aula.data)} · {aula.materia}</>}
                                    </label>
                                    <span className={pagina ? "text-right text-xs tabular-nums" : undefined}>{aula.cobertura ? rotulos[aula.cobertura] : aula.em_cobranca ? 'Pagamento pendente'
                                        : pre && ativa.includes(aula.status || 'confirmado') ? 'Sem cobertura' : rotulos[aula.status] || rotulos[aula.modelo_cobranca]} · {reais(aula.valor ?? aula.avulso)}</span>
                                    {!familia && elegivel && <button type="button" className={acao + (pagina ? ' col-start-2 justify-self-end' : '')} disabled={Number(dados.carteira.saldo) < aula.avulso && !dados.reposicoes.some((r) => r.valor <= Number(dados.carteira.saldo))}
                                        onClick={() => setOperacao({ acao: 'cobrir', id: aula.id, titulo: 'Vincular saldo à aula', valor: aula.avulso })}>Usar saldo</button>}
                                    {!familia && aula.cobertura === 'revisao' && <button type="button" className={acao + (pagina ? ' col-start-2 justify-self-end' : '')}
                                        onClick={() => setOperacao({ acao: 'estornar', id: aula.id, titulo: 'Autorizar reposição e devolver crédito ao saldo' })}>Autorizar reposição</button>}
                                </li>;
                            })}</ul>
                            {selecionadas.length > 0 && <button type="button" className={acao + ' bg-sky-700 text-white hover:brightness-110'}
                                onClick={() => setOperacao({ acao: 'solicitarPix', titulo: 'Solicitar pagamento Pix', aulas: selecao, valor: total })}>
                                Regularizar com Pix · {valorVisivel(total)}{percentual < 100 ? ' · ' + (100 - percentual) + '% de desconto' : ''}
                            </button>}
                        </section>
                        <section className={pagina ? "space-y-3 rounded-xl border border-current/10 p-4" : "space-y-2"}><h3 className="font-semibold">Cobranças e solicitações Pix</h3>
                            {!dados.cobrancas.length && <p className="flex items-center gap-3 rounded-xl border border-dashed border-slate-500/25 bg-sky-500/5 p-4 text-sm"><ReceiptText size={19} strokeWidth={1.5} aria-hidden="true" />Nenhuma cobrança nesta competência.</p>}
                            {dados.chavePix && <p className="break-all rounded-lg bg-sky-500/10 p-2 text-sm"><strong>Chave Pix</strong> {dados.chavePix}</p>}
                            {dados.cobrancas.map((c) => <div key={c.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-500/25 p-3 text-sm">
                                <strong>{rotulos[c.modelo]} #{c.id}</strong>
                                <span>{rotulos[c.estado]} · {valorVisivel(c.valor_atual)} · Vence em {dataBR(c.vencimento)}</span>
                                {Number(c.valor_atual) !== Number(c.total) && <span>Preço avulso após o vencimento</span>}
                                {!familia && c.estado === 'pendente' && <>
                                    <button type="button" className={acao} onClick={() => setOperacao({ acao: 'baixar', titulo: 'Confirmar pagamento conferido', id: c.id, valor: c.valor_atual })}>Dar baixa</button>
                                    <button type="button" className={acao} onClick={() => setOperacao({ acao: 'cancelarCobranca', titulo: 'Cancelar cobrança pendente', id: c.id })}>Cancelar cobrança</button>
                                </>}
                            </div>)}
                        </section>
                        {embutido ? <section className="rounded-xl border border-slate-500/25">
                            <button type="button" aria-expanded={extratoAberto} onClick={() => mostrarExtrato(!extratoAberto)}
                                className="flex min-h-12 w-full items-center gap-2 px-3 text-left text-sm font-semibold">
                                <ReceiptText size={18} aria-hidden="true" /><span className="flex-1">Histórico de créditos</span>
                                <span className="rounded-full bg-sky-500/10 px-2 tabular-nums">{dados.movimentos.length}</span>
                                <motion.span animate={{ rotate: extratoAberto ? 180 : 0 }} transition={{ duration: reduzido ? 0 : 0.2 }}><ChevronDown size={16} /></motion.span>
                            </button>
                            <AnimatePresence initial={false}>{extratoAberto && <motion.div initial={{ height: 0, opacity: 0 }}
                                animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                                transition={{ duration: reduzido ? 0 : 0.22 }} className="overflow-hidden">
                                <motion.ul initial={reduzido ? false : 'oculto'} animate="visivel"
                                    variants={{ visivel: { transition: { staggerChildren: 0.03 } } }} className="divide-y divide-slate-500/15 px-3 pb-2">
                                    {!dados.movimentos.length && <li className="py-3 text-sm">Nenhum movimento registrado.</li>}
                                    {dados.movimentos.map(m => {
                                        const rotulo = rotulos[m.tipo] || m.tipo;
                                        const recarga = rotulo === 'Recarga';
                                        const liberacao = rotulo === 'Liberação';
                                        const Icone = recarga ? Plus : liberacao ? RotateCcw : Clock3;
                                        return <motion.li key={m.id} variants={{ oculto: { opacity: 0, y: 5 }, visivel: { opacity: 1, y: 0 } }}
                                            className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2 py-3 text-sm">
                                            <span className={`rounded-lg p-2 ${recarga ? 'bg-emerald-500/15' : liberacao ? 'bg-blue-500/15' : 'bg-amber-500/15'}`}><Icone size={16} aria-hidden="true" /></span>
                                            <div className="min-w-0"><strong>{rotulo}</strong>
                                                <p className="text-xs tabular-nums opacity-80">{dataBR(m.criado_em)}</p>
                                                {m.aula_id && <span className="rounded-full bg-sky-500/10 px-2 text-xs">Aula #{m.aula_id}</span>}
                                                {(m.operador || m.nota) && <p className="mt-1 break-words text-xs opacity-80">{[m.operador, m.nota].filter(Boolean).join(' · ')}</p>}
                                            </div>
                                            <strong className="whitespace-nowrap tabular-nums">{recarga && !oculto && m.valor > 0 ? '+ ' : ''}{valorVisivel(m.valor)}</strong>
                                        </motion.li>;
                                    })}
                                </motion.ul>
                            </motion.div>}</AnimatePresence>
                        </section> :                         <details className="rounded-xl border border-slate-500/25 p-3">
                            <summary className="cursor-pointer text-sm font-semibold transition-colors duration-200 ease-in-out hover:text-sky-600">{embutido ? "Histórico de créditos" : "Extrato recente"}</summary>
                            {!dados.movimentos.length && <p className="pt-2 text-sm">Nenhum movimento registrado.</p>}
                            {pagina ? <ul className="mt-2 divide-y divide-current/10">{dados.movimentos.map(m =>
                                <li key={m.id} className="flex items-start justify-between gap-3 rounded-lg px-2 py-2.5 text-sm motion-safe:transition-colors hover:bg-sky-500/5">
                                    <div className="min-w-0"><strong>{rotulos[m.tipo]}</strong>
                                        <p className="break-words text-xs opacity-75">{[dataBR(m.criado_em), m.aula_id && 'Aula #' + m.aula_id, m.operador, m.nota].filter(Boolean).join(' · ')}</p>
                                    </div>
                                    <strong className="shrink-0 tabular-nums">{valorVisivel(m.valor)}</strong>
                                </li>)}</ul> : dados.movimentos.map((m) => <p key={m.id} className="py-1 text-sm">
                                {dataBR(m.criado_em)} · {rotulos[m.tipo]} · {valorVisivel(m.valor)}{m.aula_id ? ' · Aula #' + m.aula_id : ''}{m.operador && ' · ' + m.operador}{m.nota && ' · ' + m.nota}
                            </p>)}
                        </details>}
                    </> : !erro && <InlineLoadingState title="Carregando dados financeiros…" />}
                </>}
                {!pagina && formularioOperacao}
            </div>
    );
    const pixPendente = dados?.cobrancas.some((cobranca) => cobranca.estado === 'pendente');
    if (pagina) {
        const card = superficie + ' min-w-0 rounded-2xl border border-[var(--r4-borda)] p-5';
        const periodo = formatarMesCompetencia(mes);
        const abrirPacote = <motion.button type="button" whileTap={toqueCarteira}
            className={acao + ' inline-flex items-center gap-2 rounded-full! bg-sky-700 text-white'} onClick={() => setLancar(abaFinanceira === 'fechamento' ? aluno : 0)}>
            <Plus size={16} aria-hidden="true" /> Lançar Pacote de Aulas
        </motion.button>;
        return <motion.section initial={reduzido ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduzido ? 0 : 0.2 }} className="space-y-5">
            <header className="flex flex-wrap items-center justify-between gap-4">
                <div><h1 className="text-2xl font-bold">Pix &amp; Fechamento</h1>
                    <p className="mt-1 text-sm opacity-80">Confira recebimentos, lance pacotes e acompanhe o fechamento por aluno.</p></div>
                <div className="flex flex-wrap items-center gap-2">
                    <SeletorCompetenciaR4 valor={mes} alterar={mudarCompetencia} escuro={escuro} disabled={salvando} />
                    {abaFinanceira === 'pix' && <><motion.button type="button" whileTap={toqueCarteira} className={acao + ' rounded-full!'}
                        onClick={() => setRevisaoFila(v => v + 1)}>Atualizar fila</motion.button>
                    {abrirPacote}</>}
                </div>
            </header>
            <div role="group" aria-label="Área financeira" className="flex flex-wrap gap-2 border-b border-[var(--r4-borda)]">
                {(['pix', 'fechamento'] as const).map(aba => <button key={aba} type="button" aria-pressed={abaFinanceira === aba}
                    onClick={() => setAbaFinanceira(aba)} className="relative px-3 py-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-sky-500">
                    {abaFinanceira === aba && <motion.span aria-hidden="true" layoutId={reduzido ? undefined : 'pix-fechamento-aba'}
                        className="absolute inset-x-1 bottom-0 h-0.5 rounded-full bg-sky-500" transition={reduzido ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 30 }} />}
                    {aba === 'pix' ? 'Créditos Pix & Visão Geral' : 'Fechamento por Aluno'}
                </button>)}
            </div>
            {abaFinanceira === 'pix' && visaoPix && <IndicadoresPixR4 dados={visaoPix} fila={resumoFila} periodo={periodo} card={card} filtro={filtroPix} onFiltrar={filtro => { setAbaFinanceira('pix'); setFiltroPix(filtro); }} />}
            {buscandoPix && (entradaPix ? <ModuleLoadingState title="Carregando visão financeira..." dark={escuro} />
                : <InlineLoadingState title="Atualizando visão financeira…" />)}
            {abaFinanceira === 'pix' && erroPix && <p role="alert" className={card}>{erroPix}</p>}
            <div hidden={abaFinanceira !== 'pix' || (!visaoPix && !erroPix)}>
                <div className="space-y-4">
                    <div className="grid items-start gap-4 lg:grid-cols-12">
                        <div className="min-w-0 lg:col-span-8">
                            <ConferenciaPixR4 pagina filtro={filtroPix} onFiltrar={setFiltroPix} escuro={escuro} mes={mes} revisaoExterna={revisaoFila} onResumo={setResumoFila}
                                onConfirmado={() => setRevisao(v => v + 1)} />
                        </div>
                        <div className="min-w-0 space-y-4 lg:col-span-4">
                            {visaoPix && <DistribuicaoPixR4 dados={visaoPix} card={card} />}
                            <AtividadePixR4 dados={visaoPix} card={card} />
                        </div>
                    </div>
                </div>
            </div>
            <section hidden={abaFinanceira !== 'fechamento'} className={superficie + ' rounded-2xl border border-[var(--r4-borda)]'}>
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-4 sm:px-6 sm:pt-5"><h2 className="text-lg font-bold">Fechamento por Aluno</h2>
                    <div className="flex flex-wrap items-center gap-2">
                        {aluno > 0 && dados && <motion.button type="button" whileTap={toqueCarteira}
                            className={acao + ' rounded-full! motion-safe:transition-colors hover:bg-sky-500/10'}
                            onClick={() => setOperacao({ acao: 'modelo', titulo: 'Alterar modelo para novas aulas',
                                modelo: dados.carteira.modelo_cobranca === 'pos_pago' ? 'pre_pago' : 'pos_pago' })}>
                            {dados.carteira.modelo_cobranca === 'pos_pago' ? 'Pós-pago · Boleto' : 'Ativar pós-pago'}
                        </motion.button>}
                        {abrirPacote}
                    </div></div>
                {conteudo}
            </section>
            <AnimatePresence>
                {operacao && <ModalFinanceiroAdminR4 key={operacao.acao + ':' + (operacao.id ?? '')}
                    titulo={operacao.titulo} escuro={escuro} ocupado={salvando} fechar={() => setOperacao(null)}>
                    {formularioOperacao}
                </ModalFinanceiroAdminR4>}
            </AnimatePresence>
            <AnimatePresence>{lancar !== null && <LaunchPackageModal alunoInicial={lancar} mes={mes} escuro={escuro} fechar={() => setLancar(null)}
                onFechamento={(id, competencia) => {
                    selecionarAluno(id);
                    mudarCompetencia(competencia);
                    setAbaFinanceira('fechamento');
                    setLancar(null);
                }} />}</AnimatePresence>
        </motion.section>;
    }
    if (embutido) return <section className="grid min-w-0 gap-2">
        <h2 className="px-4 pt-2 text-lg font-bold">Carteira</h2>
        <motion.button type="button" whileTap={toqueCarteira} className={acao + ' mx-4 inline-flex items-center gap-2 rounded-full! justify-self-start'} onClick={() => setModalCarteira('historico')}>
            <QrCode size={16} aria-hidden="true" /> Acompanhar Pix
            {pixPendente && <span role="status" className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs">Pendente</span>}
        </motion.button>
        {conteudo}
        {modalCarteira === 'historico' && <HistoricoPix escuro={escuro} responsavel={destinoCarteira} fechar={() => {
            setModalCarteira(null);
            setRevisao((v) => v + 1);
        }} />}
        {modalCarteira === 'pacotes' && dados && <PacotesPixPortal mes={mes} destino={destinoCarteira || 'Responsável'} formatar={reais}
            avulso={dados.pacoteAvulso} fechar={() => setModalCarteira(null)}
            onCredito={() => setRevisao((v) => v + 1)}
            onCreditoTeste={(valor) => setCreditosTeste((saldo) => saldo + valor)} />}
        {modalCarteira === 'pendencias' && <PendenciasCarteira aulas={pendencias} mes={mes} escuro={escuro} fechar={() => setModalCarteira(null)} />}
        {aulaDetalhes && <DetalhesCarteira aula={aulaDetalhes} escuro={escuro} formatar={valorVisivel} fechar={() => setAulaDetalhes(null)} />}
    </section>;
    return (
        <motion.dialog initial={naRecepcao && !reduzido ? { opacity: 0, scale: 0.95, y: 8 } : false}
            animate={naRecepcao ? { opacity: 1, scale: 1, y: 0 } : undefined}
            transition={reduzido ? { duration: 0 } : { type: 'spring', stiffness: naRecepcao ? 400 : 380, damping: 30 }}
            ref={(el) => { if (el && !el.open) el.showModal(); }} aria-labelledby="financeiro-r4-titulo"
            onCancel={(e) => { e.preventDefault(); if (salvando) return; if (operacao) setOperacao(null); else onFechar?.(); }}
            className={`fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%_-_1.5rem)] max-w-3xl overflow-y-auto rounded-2xl border p-0 shadow-xl backdrop:bg-slate-950/65 ${naRecepcao ? 'backdrop:backdrop-blur-[10px]' : 'transition-all duration-150 ease-out motion-safe:starting:open:scale-95 motion-safe:starting:open:opacity-0'} ${escuro ? 'bg-slate-900 text-slate-100 [--r4-painel:#0f172a]' : 'bg-white text-slate-800'}`}>
            <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-slate-500/25 bg-[var(--r4-painel,#fff)] p-4">
                <h2 id="financeiro-r4-titulo" className="flex items-center gap-2 text-lg font-bold"><Wallet size={20} />{familia ? 'Pagamentos e créditos' : 'Pix, créditos e fechamento'}</h2>
                <button type="button" aria-label="Fechar" className={acao} disabled={salvando} onClick={onFechar}><X size={16} /></button>
            </header>
            {conteudo}
        </motion.dialog>
    );
}
