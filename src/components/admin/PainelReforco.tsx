'use client';

import { fundoStatusMapa, textoSobreCorMapa } from '@/lib/visual-mapa';
import type { OperacaoR4 } from '@/lib/operacao-r4';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { CalendarDays, ArrowLeft, ArrowUpRight, ChartNoAxesCombined, ChevronDown, CalendarCheck, CalendarX, UsersRound, GraduationCap, BookOpen, Building2 } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';

type Status = { valor: string; rotulo: string; total: number; minutos: number };
type Unidade = { nome: string; total: number };
type Mes = { mes: string; total: number; realizadas: number; comCobranca: number; semCobranca: number };
type DadosMensais = {
    status: Status[];
    indicadores: Record<'alunos' | 'professores' | 'materias' | 'unidades', number>;
    unidades: Unidade[];
    materias: Unidade[];
};
type Dados = DadosMensais | { historico: Mes[] };

const rota = '/admin/painel-reforco';
const statusExibidos = new Set(['agendado', 'confirmado', 'realizado', 'desmarcado_com_cobranca', 'desmarcado_sem_cobranca', 'cancelado']);
const numero = new Intl.NumberFormat('pt-BR');
const percentual = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 });
const nomeMes = new Intl.DateTimeFormat('pt-BR', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const metricas = [
    { chave: 'total', titulo: 'Agendamentos' },
    { chave: 'realizadas', titulo: 'Aulas realizadas' },
    { chave: 'comCobranca', titulo: 'Desmarcadas com cobrança' },
    { chave: 'semCobranca', titulo: 'Desmarcadas sem cobrança' },
] as const;

const mesesCurtos = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const mesCompleto = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' });
const iconesMetricas = { total: CalendarDays, realizadas: CalendarCheck, comCobranca: CalendarX, semCobranca: CalendarX };

function SeletorMes({ mes, atual, selecionar }: { mes: string; atual: string; selecionar: (mes: string) => void }) {
    const [aberto, setAberto] = useState(false);
    const [ano, setAno] = useState(mes.slice(0, 4));
    const area = useRef<HTMLDivElement>(null);
    const botao = useRef<HTMLButtonElement>(null);
    const reduzir = useReducedMotion();
    const rotulo = mesCompleto.format(new Date(mes + '-01T12:00:00Z'));

    useEffect(() => {
        if (!aberto) return;
        function fecharFora(event: PointerEvent) {
            if (event.target instanceof Node && !area.current?.contains(event.target)) setAberto(false);
        }
        document.addEventListener('pointerdown', fecharFora);
        return () => document.removeEventListener('pointerdown', fecharFora);
    }, [aberto]);

    function escolher(valor: string) {
        selecionar(valor);
        setAberto(false);
        botao.current?.focus();
    }

    return <div ref={area} className="relative" onKeyDown={event => {
        if (!aberto || event.key !== 'Escape') return;
        event.stopPropagation();
        setAberto(false);
        botao.current?.focus();
    }}>
        <button ref={botao} type="button" aria-expanded={aberto} aria-controls="r4-seletor-mes"
            aria-label={'Mês de referência: ' + rotulo + ' de ' + mes.slice(0, 4)}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg px-2 text-lg font-semibold capitalize hover:bg-sky-500/10 motion-safe:transition-colors"
            onClick={() => { setAno(mes.slice(0, 4)); setAberto(!aberto); }}>
            <CalendarDays size={20} className="text-[var(--pr-link)]" aria-hidden="true" />
            {rotulo} de {mes.slice(0, 4)}
            <ChevronDown size={15} aria-hidden="true" className={`text-[var(--pr-sec)] motion-safe:transition-transform ${aberto ? 'rotate-180' : ''}`} />
        </button>
        <AnimatePresence>
            {aberto && <motion.div id="r4-seletor-mes" role="group" aria-label="Escolher mês e ano"
                initial={reduzir ? false : { opacity: 0, y: -5 }} animate={{ opacity: 1, y: 0 }}
                exit={reduzir ? undefined : { opacity: 0, y: -5 }} transition={{ duration: reduzir ? 0 : 0.16 }}
                className="absolute left-0 top-full z-30 mt-1 w-60 rounded-xl border border-[var(--pr-borda)] bg-[var(--pr-card)] p-3 shadow-xl">
                <select aria-label="Ano de referência" value={ano} onChange={event => setAno(event.target.value)}
                    className="mb-2 w-full rounded-lg border border-[var(--pr-borda)] bg-[var(--pr-card)] px-2 py-1.5 text-sm">
                    {Array.from({ length: 100 }, (_, i) => 2000 + i).map(valor => <option key={valor}>{valor}</option>)}
                </select>
                <div className="grid grid-cols-4 gap-1">
                    {mesesCurtos.map((nome, i) => {
                        const valor = ano + '-' + String(i + 1).padStart(2, '0');
                        return <button key={nome} type="button" aria-pressed={valor === mes} onClick={() => escolher(valor)}
                            className="rounded-lg py-2 text-sm hover:bg-sky-500/10 aria-pressed:bg-sky-700 aria-pressed:text-white motion-safe:transition-colors">
                            {nome}
                        </button>;
                    })}
                </div>
                <button type="button" onClick={() => escolher(atual)}
                    className="mt-2 rounded-lg px-2 py-1 text-sm font-semibold text-[var(--pr-link)] hover:bg-sky-500/10 motion-safe:transition-colors">
                    Este mês
                </button>
            </motion.div>}
        </AnimatePresence>
    </div>;
}

function horas(minutos: number) {
    return `${Math.floor(minutos / 60)} h ${minutos % 60} min`;
}

function rotuloMes(mes: string) {
    return nomeMes.format(new Date(mes + '-01T12:00:00Z')).replace('.', '');
}

function DicaGrafico({ rotulo, valor }: { rotulo: string; valor: string }) {
    return <div aria-hidden="true" className="pointer-events-none absolute bottom-1 left-1/2 z-10 w-max max-w-full -translate-x-1/2 rounded-lg bg-slate-900 px-3 py-2 text-center text-xs text-white shadow-md ring-1 ring-white/15">
        <strong className="block">{rotulo}</strong>
        <span className="tabular-nums text-sky-200">{valor}</span>
    </div>;
}

function Radar({ unidades }: { unidades: Unidade[] }) {
    const reduzir = useReducedMotion();
    const [ativo, setAtivo] = useState<number>();
    const eixos = Math.max(3, unidades.length);
    const maximo = Math.max(1, ...unidades.map(u => u.total));
    const ponto = (i: number, escala: number) => {
        const angulo = i * 2 * Math.PI / eixos - Math.PI / 2;
        return [100 + Math.cos(angulo) * 68 * escala, 100 + Math.sin(angulo) * 68 * escala];
    };
    const poligono = (escala: (i: number) => number) =>
        Array.from({ length: eixos }, (_, i) => ponto(i, escala(i)).join(',')).join(' ');
    const selecionada = ativo === undefined ? undefined : unidades[ativo];

    return <div className="relative mx-auto w-full max-w-80">
        <svg viewBox="-52 -8 304 216" className="w-full" role="group" aria-label="Radar de aulas realizadas por unidade"
            onPointerLeave={() => setAtivo(undefined)}>
            {[0.25, 0.5, 0.75, 1].map(escala => <polygon key={escala} points={poligono(() => escala)} fill="none" stroke="currentColor" strokeOpacity=".22" />)}
            {Array.from({ length: eixos }, (_, i) => {
                const [x, y] = ponto(i, 1);
                return <line key={i} x1="100" y1="100" x2={x} y2={y} stroke="currentColor" strokeOpacity=".22" />;
            })}
            <motion.g initial={reduzir ? false : { scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: reduzir ? 0 : 0.45 }} style={{ transformOrigin: '100px 100px' }}>
                <polygon points={poligono(i => (unidades[i]?.total ?? 0) / maximo)} fill="#38bdf8" fillOpacity=".35" stroke="#0284c7" strokeWidth="2" />
                {unidades.map((u, i) => {
                    const [x, y] = ponto(i, u.total / maximo);
                    return <circle key={i} cx={x} cy={y} r={ativo === i ? 6 : 4} fill="#0284c7" />;
                })}
            </motion.g>
            {unidades.map((u, i) => {
                const [x, y] = ponto(i, u.total / maximo);
                const [lx, ly] = ponto(i, 1.28);
                return <g key={i} role="button" tabIndex={0} aria-label={u.nome + ': ' + numero.format(u.total) + ' aulas realizadas'}
                    className="cursor-pointer focus-visible:outline-none focus-visible:fill-sky-500"
                    onPointerEnter={() => setAtivo(i)} onPointerLeave={e => { if (e.pointerType === 'mouse') setAtivo(undefined); }}
                    onFocus={() => setAtivo(i)} onBlur={() => setAtivo(undefined)}
                    onClick={() => setAtivo(i)} onKeyDown={e => {
                        if (e.key === 'Escape') setAtivo(undefined);
                        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setAtivo(i); }
                    }}>
                    <circle cx={x} cy={y} r="10" fill="transparent" />
                    <text x={lx} y={ly} dominantBaseline="middle" textAnchor={lx < 90 ? 'end' : lx > 110 ? 'start' : 'middle'}
                        fill={ativo === i ? '#0284c7' : 'currentColor'} fontSize="10">{u.nome}</text>
                </g>;
            })}
        </svg>
        {selecionada && <DicaGrafico rotulo={selecionada.nome} valor={numero.format(selecionada.total) + ' aulas realizadas'} />}
    </div>;
}

function Rosca({ status, total, corStatus }: { status: Status[]; total: number; corStatus: (status: string) => string }) {
    const reduzir = useReducedMotion();
    const [ativo, setAtivo] = useState<number>();
    const raio = 42;
    const ponto = (angulo: number) => [50 + raio * Math.cos(angulo), 50 + raio * Math.sin(angulo)].join(' ');
    const selecionado = ativo === undefined ? undefined : status[ativo];

    return <div className="relative mx-auto w-36 shrink-0" onPointerLeave={() => setAtivo(undefined)}>
        <svg viewBox="0 0 100 100" className="w-full" role="group" aria-label="Distribuição das aulas por status">
            <circle cx="50" cy="50" r={raio} stroke="var(--pr-borda)" strokeWidth="13" fill="none" />
            {status.map((item, i) => {
                if (!item.total || !total) return null;
                const anteriores = status.slice(0, i).reduce((soma, anterior) => soma + anterior.total, 0);
                const inicio = 2 * Math.PI * anteriores / total - Math.PI / 2;
                const amplitude = 2 * Math.PI * item.total / total;
                const fim = inicio + amplitude;
                const caminho = 'M ' + ponto(inicio) + ' A 42 42 0 ' + Number(amplitude > Math.PI) + ' 1 ' + ponto(Math.min(fim, inicio + 2 * Math.PI - 0.0001));
                return <motion.path key={item.valor} d={caminho} fill="none" stroke={corStatus(item.valor)}
                    strokeWidth={ativo === i ? 15 : 13} initial={reduzir ? false : { pathLength: 0, opacity: 0 }}
                    animate={{ pathLength: 1, opacity: ativo === undefined || ativo === i ? 1 : 0.55 }}
                    transition={{ pathLength: { duration: reduzir ? 0 : 0.45 }, opacity: { duration: reduzir ? 0 : 0.15 } }}
                    tabIndex={0} role="button" aria-label={item.rotulo + ': ' + numero.format(item.total)}
                    className="cursor-pointer focus-visible:outline-none"
                    onPointerEnter={() => setAtivo(i)} onPointerLeave={e => { if (e.pointerType === 'mouse') setAtivo(undefined); }}
                    onFocus={() => setAtivo(i)} onBlur={() => setAtivo(undefined)}
                    onClick={() => setAtivo(i)} onKeyDown={e => {
                        if (e.key === 'Escape') setAtivo(undefined);
                        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setAtivo(i); }
                    }} />;
            })}
            <text x="50" y="51" dominantBaseline="middle" textAnchor="middle" fill="currentColor" fontSize="15" fontWeight="700">{numero.format(total)}</text>
        </svg>
        {selecionado && <DicaGrafico rotulo={selecionado.rotulo} valor={numero.format(selecionado.total) + ' aulas'} />}
    </div>;
}

function Card({ titulo, children, className = '' }: { titulo: string; children: ReactNode; className?: string }) {
    return <section className={`rounded-2xl border border-[var(--pr-borda)] bg-[var(--pr-card)] p-5 shadow-sm sm:p-6 ${className}`}>
        <h2 className="mb-4 text-base font-semibold tracking-tight">{titulo}</h2>
        {children}
    </section>;
}

function Serie({ meses, metrica, cor }: { meses: Mes[]; metrica: typeof metricas[number]; cor: string }) {
    const reduzir = useReducedMotion();
    const [ativo, setAtivo] = useState<Mes>();
    const pico = Math.max(1, ...meses.map(m => m[metrica.chave]));
    const passo = Math.max(1, Math.ceil(pico / 4));
    return <Card titulo={metrica.titulo}>
        <div className="relative" onPointerLeave={() => setAtivo(undefined)}><div className="overflow-x-auto pb-2">
            <div className="grid grid-cols-[3rem_1fr]" style={{ minWidth: 48 + meses.length * 58 }}>
                <div className="flex h-40 flex-col justify-between pr-2 text-right text-xs tabular-nums text-[var(--pr-sec)]">
                    {[4, 3, 2, 1, 0].map(i => <span key={i}>{numero.format(i * passo)}</span>)}
                </div>
                <div className="relative flex gap-2 px-1">
                    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 flex h-40 flex-col justify-between">
                        {[0, 1, 2, 3, 4].map(i => <div key={i} className="border-t border-[var(--pr-borda)]" />)}
                    </div>
                    {meses.map(m => <div key={m.mes} className="relative min-w-0 flex-1 text-center">
                        <div className="flex h-40 items-end justify-center">
                            <button type="button" aria-label={rotuloMes(m.mes) + ': ' + numero.format(m[metrica.chave])}
                                className="flex h-full w-full items-end justify-center rounded-md hover:bg-sky-500/10 focus-visible:outline-2 focus-visible:outline-sky-500"
                                onPointerEnter={() => setAtivo(m)} onFocus={() => setAtivo(m)} onBlur={() => setAtivo(undefined)}
                                onClick={() => setAtivo(m)} onKeyDown={e => { if (e.key === 'Escape') setAtivo(undefined); }}>
                                <motion.span className="block w-full max-w-20 origin-bottom rounded-t-md"
                                    initial={reduzir ? false : { scaleY: 0 }} animate={{ scaleY: 1 }}
                                    transition={{ duration: reduzir ? 0 : 0.45 }}
                                    style={{ height: (100 * m[metrica.chave] / (passo * 4)) + '%', backgroundColor: cor }} />
                            </button>
                        </div>
                        <div className="mt-2 text-xs capitalize text-[var(--pr-sec)]">{rotuloMes(m.mes)}</div>
                    </div>)}
                </div>
            </div>
        </div>
        {ativo && <DicaGrafico rotulo={rotuloMes(ativo.mes)} valor={numero.format(ativo[metrica.chave])} />}
        </div>
    </Card>;
}

export default function PainelReforco({ escuro, nome, operacao }: { escuro: boolean; nome: string; operacao: OperacaoR4 }) {
    const router = useRouter();
    const params = useSearchParams();
    const reduzirMovimento = useReducedMotion();
    const atual = new Intl.DateTimeFormat('sv-SE', { year: 'numeric', month: '2-digit', timeZone: 'America/Sao_Paulo' }).format(new Date());
    const mesParam = params.get('mes') ?? '';
    const mes = /^20[0-9]{2}-(0[1-9]|1[0-2])$/.test(mesParam) ? mesParam : atual;
    const historico = params.get('visao') === 'historico';
    const consulta = historico ? 'visao=historico' : `mes=${mes}`;
    const [resposta, setResposta] = useState<{ consulta: string; dados?: Dados; erro?: boolean }>();
    const [tentativa, setTentativa] = useState(0);
    const dados = resposta?.consulta === consulta ? resposta.dados : undefined;
    const erro = resposta?.consulta === consulta && resposta.erro;

    useEffect(() => {
        const controller = new AbortController();
        async function carregar() {
            try {
                const res = await fetch(`/api/admin/painel-reforco?${consulta}`, { signal: controller.signal });
                if (!res.ok) throw new Error('Falha na consulta');
                const dados: Dados = await res.json();
                if (!controller.signal.aborted) setResposta({ consulta, dados });
            } catch {
                if (!controller.signal.aborted) setResposta({ consulta, erro: true });
            }
        }
        void carregar();
        return () => controller.abort();
    }, [consulta, tentativa]);

    const mensal = dados && 'status' in dados ? dados : undefined;
    const agregados = dados && 'historico' in dados ? dados.historico : undefined;
    const total = mensal?.status.reduce((s, item) => s + item.total, 0) ?? 0;
    const realizado = mensal?.status.find(item => item.valor === 'realizado');
    const statusVisiveis = mensal?.status.filter(item => statusExibidos.has(item.valor)) ?? [];
    const totalVisivel = statusVisiveis.reduce((soma, item) => soma + item.total, 0);
    const corStatus = (status: string) => fundoStatusMapa(status, operacao.status[status]?.cor);
    const corMetrica = {
        total: corStatus('agendado'), realizadas: corStatus('realizado'),
        comCobranca: corStatus('desmarcado_com_cobranca'), semCobranca: corStatus('desmarcado_sem_cobranca'),
    };
    const acao = 'inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--pr-borda)] bg-[var(--pr-card)] px-4 py-2.5 text-sm font-semibold text-[var(--pr-link)] motion-safe:transition-colors hover:border-sky-500 focus-visible:outline-2 focus-visible:outline-sky-500';

    return (
        <div className={`mx-auto max-w-[1440px] space-y-5 text-[var(--pr-txt)] ${escuro
            ? '[--pr-card:#151E32] [--pr-borda:#334155] [--pr-txt:#f1f5f9] [--pr-sec:#cbd5e1] [--pr-link:#7dd3fc]'
            : '[--pr-card:#ffffff] [--pr-borda:#e2e8f0] [--pr-txt:#0f172a] [--pr-sec:#475569] [--pr-link:#0369a1]'}`}>
            <header className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
                        <ChartNoAxesCombined size={23} className="text-[var(--pr-link)]" aria-hidden="true" />
                        {historico ? 'Série Histórica' : 'Painel do Reforço'}
                    </h1>
                    {!historico && <div className="mt-1 -ml-2">
                        <SeletorMes mes={mes} atual={atual} selecionar={valor => router.push(rota + '?mes=' + valor)} />
                    </div>}
                </div>
                <Link className={acao} href={historico ? `${rota}?mes=${mes}` : `${rota}?mes=${mes}&visao=historico`}>
                    {historico ? <><ArrowLeft size={16} /> Visão mensal</> : <>Série Histórica <ArrowUpRight size={16} /></>}
                </Link>
            </header>
            {!dados && <Card titulo={erro ? 'Erro ao carregar indicadores' : 'Carregando indicadores…'}>
                {erro ? <button type="button" className={acao} onClick={() => {
                    setResposta(undefined);
                    setTentativa(valor => valor + 1);
                }}>Tentar novamente</button> : <div role="status" aria-label="Carregando dados do painel" className="h-14 rounded-xl bg-[var(--pr-borda)] motion-safe:animate-pulse" />}
            </Card>}
            {dados && <motion.div key={consulta} initial={reduzirMovimento ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                transition={{ duration: reduzirMovimento ? 0 : 0.25 }} className="space-y-5">
                <div className={`grid gap-5 ${mensal ? 'lg:grid-cols-2' : ''}`}>
                    <Card titulo={`Olá, ${nome}`} className={`relative min-h-40 ${historico ? 'lg:pr-72 xl:pr-96' : 'lg:pr-44 xl:pr-56'}`}>
                        <div className="relative z-10 grid grid-cols-2 gap-x-4 gap-y-5">
                            {(mensal ? metricas.slice(0, 2) : metricas).map(m => {
                                const Icone = iconesMetricas[m.chave];
                                const cor = corMetrica[m.chave];
                                return <div key={m.chave} className="flex items-start gap-2.5">
                                <span className="grid size-9 shrink-0 place-items-center rounded-xl shadow-sm" style={{ backgroundColor: cor, color: textoSobreCorMapa(cor) }}>
                                    <Icone size={18} aria-hidden="true" />
                                </span>
                                <div className="min-w-0">
                                <div className="text-sm text-[var(--pr-sec)]">{m.titulo}</div>
                                <div className="text-2xl font-bold tabular-nums">{numero.format(mensal
                                    ? m.chave === 'total' ? total : realizado?.total ?? 0
                                    : agregados?.reduce((s, item) => s + item[m.chave], 0) ?? 0)}</div>
                                {mensal && <div className="text-xs text-[var(--pr-sec)]">{m.chave === 'total'
                                    ? horas(mensal.status.reduce((s, item) => s + item.minutos, 0))
                                    : `${horas(realizado?.minutos ?? 0)} · ${percentual.format(total ? (realizado?.total ?? 0) / total : 0)}`}</div>}
                                </div>
                            </div>;
                            })}
                        </div>
                        <Image src="/painel-reforco.webp" alt="" width={320} height={240}
                            className={`pointer-events-none absolute hidden h-auto object-contain lg:block ${historico
                                ? 'right-12 top-1/2 w-56 -translate-y-1/2 xl:right-16 xl:w-72'
                                : '-top-8 right-1 w-44 xl:w-56'}`} />
                    </Card>
                    {mensal && <Card titulo="Indicadores do mês">
                        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
                            {([
                                ['alunos', 'Alunos', UsersRound], ['professores', 'Professores', GraduationCap],
                                ['materias', 'Matérias', BookOpen], ['unidades', 'Unidades', Building2],
                            ] as const).map(([chave, rotulo, Icone]) =>
                                <div key={chave} className="flex items-center gap-2.5 rounded-xl py-2">
                                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-sky-500/10 text-[var(--pr-link)]">
                                        <Icone size={18} aria-hidden="true" />
                                    </span>
                                    <div className="min-w-0">
                                        <dt className="text-xs text-[var(--pr-sec)]">{rotulo}</dt>
                                        <dd className="text-xl font-bold tabular-nums">{numero.format(mensal.indicadores[chave])}</dd>
                                    </div>
                                </div>)}
                        </dl>
                    </Card>}
                </div>
                {mensal && <>
                    <div className="grid gap-5 xl:grid-cols-[1fr_1.2fr]">
                        <Card titulo="Status das aulas">
                            <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
                                <Rosca status={statusVisiveis} total={totalVisivel} corStatus={corStatus} />
                                <dl className="grid flex-1 grid-cols-2 gap-x-4">
                                    {statusVisiveis.map((s) => <div className="flex items-start justify-between gap-2 border-b border-[var(--pr-borda)] py-2 text-xs" key={s.valor}>
                                        <dt className="flex items-baseline gap-1.5 text-[var(--pr-sec)]"><span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: corStatus(s.valor) }} />{s.rotulo}</dt>
                                        <dd className="font-semibold tabular-nums">{numero.format(s.total)}</dd>
                                    </div>)}
                                </dl>
                            </div>
                        </Card>
                        <Card titulo="Aulas realizadas por unidade">
                            {mensal.unidades.length ? <div className="grid items-center gap-4 sm:grid-cols-[1fr_1fr]">
                                <Radar unidades={mensal.unidades} />
                                <ol className="space-y-1.5">
                                    {mensal.unidades.map((u, i) => <li key={i} className="flex justify-between gap-3 rounded-lg border border-[var(--pr-borda)] px-3 py-1.5 text-sm">
                                        <span>{u.nome}</span>
                                        <strong className="tabular-nums">{numero.format(u.total)}</strong>
                                    </li>)}
                                </ol>
                            </div> : <p className="text-sm text-[var(--pr-sec)]">Nenhuma unidade no período.</p>}
                        </Card>
                    </div>
                    <Card titulo="Aulas por matéria">
                        {mensal.materias.length ? <dl className="space-y-3">
                            {mensal.materias.map(({ nome, total }) => <div key={nome}
                                className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)_4ch] items-center gap-3 rounded-lg p-1 text-sm motion-safe:transition-colors hover:bg-sky-500/10">
                                <dt className="break-words">{nome}</dt>
                                <dd className="contents">
                                    <div aria-hidden="true" className="h-3 overflow-hidden rounded-full bg-[var(--pr-borda)]">
                                        <motion.div className="h-full origin-left rounded-full bg-sky-500"
                                            initial={reduzirMovimento ? false : { scaleX: 0 }} animate={{ scaleX: 1 }}
                                            transition={{ duration: reduzirMovimento ? 0 : 0.45 }}
                                            style={{ width: (100 * total / mensal.materias[0].total) + '%' }} />
                                    </div>
                                    <span className="text-right font-semibold tabular-nums">{numero.format(total)}</span>
                                </dd>
                            </div>)}
                        </dl> : <p className="text-sm text-[var(--pr-sec)]">Nenhuma matéria no período.</p>}
                    </Card>
                </>}
                {agregados && (agregados.length ? <>
                    {metricas.slice(0, 2).map(m => <Serie key={m.chave} meses={agregados} metrica={m} cor={corMetrica[m.chave]} />)}
                    <div className="grid gap-5 xl:grid-cols-2">
                        {metricas.slice(2).map(m => <Serie key={m.chave} meses={agregados} metrica={m} cor={corMetrica[m.chave]} />)}
                    </div>
                    <Card titulo="Relatórios mensais">
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[620px] text-sm">
                                <thead><tr><th scope="col" className="pb-3 text-left">Período</th>
                                    {metricas.map(m => <th scope="col" key={m.chave} className="px-2 pb-3 text-right">{m.titulo}</th>)}
                                </tr></thead>
                                <tbody>{agregados.map(item => <tr key={item.mes} className="border-t border-[var(--pr-borda)]">
                                    <th scope="row" className="py-3 text-left font-medium"><Link href={`${rota}?mes=${item.mes}`} className="capitalize text-[var(--pr-link)] hover:underline">{rotuloMes(item.mes)}</Link></th>
                                    {metricas.map(m => <td key={m.chave} className="px-2 text-right tabular-nums">{numero.format(item[m.chave])}</td>)}
                                </tr>)}</tbody>
                            </table>
                        </div>
                    </Card>
                </> : <Card titulo="Nenhum agendamento no histórico"><p className="text-sm text-[var(--pr-sec)]">Os indicadores serão exibidos quando houver aulas cadastradas.</p></Card>)}
            </motion.div>}
        </div>
    );
}
