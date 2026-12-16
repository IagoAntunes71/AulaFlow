'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { CalendarDays, ArrowLeft, ArrowUpRight, ChartNoAxesCombined } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useState, type ReactNode } from 'react';

type Status = { valor: string; rotulo: string; total: number; minutos: number };
type Unidade = { nome: string; total: number };
type Mes = { mes: string; total: number; realizadas: number; comCobranca: number; semCobranca: number };
type DadosMensais = {
    status: Status[];
    indicadores: Record<'alunos' | 'professores' | 'materias' | 'unidades', number>;
    unidades: Unidade[];
    professores: { id: number; nome: string; total: number; realizadas: number }[];
};
type Dados = DadosMensais | { historico: Mes[] };

const rota = '/admin/painel-reforco';
const cores = ['#0ea5e9', '#6366f1', '#0d9488', '#eab308', '#f97372', '#64748b', '#0284c7', '#818cf8', '#0891b2'];
const numero = new Intl.NumberFormat('pt-BR');
const percentual = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 });
const nomeMes = new Intl.DateTimeFormat('pt-BR', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const metricas = [
    { chave: 'total', titulo: 'Agendamentos', cor: '#0284c7' },
    { chave: 'realizadas', titulo: 'Aulas realizadas', cor: '#0d9488' },
    { chave: 'comCobranca', titulo: 'Desmarcadas com cobrança', cor: '#ca8a04' },
    { chave: 'semCobranca', titulo: 'Desmarcadas sem cobrança', cor: '#e26d78' },
] as const;

function horas(minutos: number) {
    return `${Math.floor(minutos / 60)} h ${minutos % 60} min`;
}

function rotuloMes(mes: string) {
    return nomeMes.format(new Date(mes + '-01T12:00:00Z')).replace('.', '');
}

function Radar({ unidades }: { unidades: Unidade[] }) {
    const eixos = Math.max(3, unidades.length);
    const maximo = Math.max(1, ...unidades.map(u => u.total));
    const ponto = (i: number, escala: number) => {
        const angulo = i * 2 * Math.PI / eixos - Math.PI / 2;
        return [100 + Math.cos(angulo) * 76 * escala, 100 + Math.sin(angulo) * 76 * escala];
    };
    const poligono = (escala: (i: number) => number) =>
        Array.from({ length: eixos }, (_, i) => ponto(i, escala(i)).join(',')).join(' ');

    return (
        <svg viewBox="0 0 200 200" className="mx-auto w-full max-w-64" role="img" aria-label="Radar de aulas realizadas por unidade">
            {[0.25, 0.5, 0.75, 1].map(escala => <polygon key={escala} points={poligono(() => escala)} fill="none" stroke="currentColor" strokeOpacity=".22" />)}
            {Array.from({ length: eixos }, (_, i) => {
                const [x, y] = ponto(i, 1);
                return <line key={i} x1="100" y1="100" x2={x} y2={y} stroke="currentColor" strokeOpacity=".22" />;
            })}
            <polygon points={poligono(i => (unidades[i]?.total ?? 0) / maximo)} fill="#38bdf8" fillOpacity=".35" stroke="#0284c7" strokeWidth="2" />
            {unidades.map((u, i) => {
                const [x, y] = ponto(i, u.total / maximo);
                const [rotuloX, rotuloY] = ponto(i, 1.17);
                return <g key={i}>
                    <circle cx={x} cy={y} r="4" fill="#0284c7" />
                    <text x={rotuloX} y={rotuloY} dominantBaseline="middle" textAnchor="middle" fill="currentColor" fontSize="10">{i + 1}</text>
                    <title>{u.nome} · {numero.format(u.total)}</title>
                </g>;
            })}
        </svg>
    );
}

function Card({ titulo, children, className = '' }: { titulo: string; children: ReactNode; className?: string }) {
    return <section className={`rounded-2xl border border-[var(--pr-borda)] bg-[var(--pr-card)] p-5 shadow-sm sm:p-6 ${className}`}>
        <h2 className="mb-4 text-base font-semibold tracking-tight">{titulo}</h2>
        {children}
    </section>;
}

function Serie({ meses, metrica }: { meses: Mes[]; metrica: typeof metricas[number] }) {
    const pico = Math.max(1, ...meses.map(m => m[metrica.chave]));
    const passo = Math.max(1, Math.ceil(pico / 4));
    return <Card titulo={metrica.titulo}>
        <div className="overflow-x-auto pb-2">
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
                            <div role="img" aria-label={`${rotuloMes(m.mes)} · ${numero.format(m[metrica.chave])}`}
                                title={`${rotuloMes(m.mes)} · ${numero.format(m[metrica.chave])}`}
                                className="w-full max-w-20 rounded-t-md motion-safe:transition-opacity hover:opacity-75"
                                style={{ height: `${100 * m[metrica.chave] / (passo * 4)}%`, backgroundColor: metrica.cor }} />
                        </div>
                        <div className="mt-2 text-xs capitalize text-[var(--pr-sec)]">{rotuloMes(m.mes)}</div>
                    </div>)}
                </div>
            </div>
        </div>
    </Card>;
}

export default function PainelReforco({ escuro, nome }: { escuro: boolean; nome: string }) {
    const router = useRouter();
    const params = useSearchParams();
    const reduzirMovimento = useReducedMotion();
    const atual = new Intl.DateTimeFormat('sv-SE', { year: 'numeric', month: '2-digit', timeZone: 'America/Sao_Paulo' }).format(new Date());
    const mesParam = params.get('mes') ?? '';
    const mes = /^20d{2}-(0[1-9]|1[0-2])$/.test(mesParam) ? mesParam : atual;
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
    const desmarcadas = mensal?.status.filter(item => item.valor.startsWith('desmarcado_')).reduce((s, item) => s + item.total, 0) ?? 0;
    let acumulado = 0;
    const segmentos = mensal?.status.flatMap((s, i) => {
        if (!s.total) return [];
        const inicio = acumulado;
        acumulado += 100 * s.total / total;
        return [`${cores[i % cores.length]} ${inicio}% ${acumulado}%`];
    });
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
                    {!historico && <label className="mt-3 inline-flex items-center gap-2 text-sm font-medium">
                        <CalendarDays size={16} aria-hidden="true" /> Mês de referência
                        <input type="month" value={mes} min="2000-01" max="2099-12"
                            className={`rounded-lg border border-[var(--pr-borda)] bg-[var(--pr-card)] px-2 py-1.5 ${escuro ? '[color-scheme:dark]' : ''}`}
                            onChange={event => {
                                if (event.target.validity.valid && event.target.value) router.push(`${rota}?mes=${event.target.value}`);
                            }} />
                    </label>}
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
                    <Card titulo={`Olá, ${nome}`} className="relative overflow-hidden">
                        <div className="relative z-10 grid grid-cols-2 gap-4 sm:pr-40">
                            {(mensal ? metricas.slice(0, 2) : metricas).map(m => <div key={m.chave} className="border-l-2 pl-3" style={{ borderColor: m.cor }}>
                                <div className="text-sm text-[var(--pr-sec)]">{m.titulo}</div>
                                <div className="text-2xl font-bold tabular-nums">{numero.format(mensal
                                    ? m.chave === 'total' ? total : realizado?.total ?? 0
                                    : agregados?.reduce((s, item) => s + item[m.chave], 0) ?? 0)}</div>
                                {mensal && <div className="text-xs text-[var(--pr-sec)]">{m.chave === 'total'
                                    ? horas(mensal.status.reduce((s, item) => s + item.minutos, 0))
                                    : `${horas(realizado?.minutos ?? 0)} · ${percentual.format(total ? (realizado?.total ?? 0) / total : 0)}`}</div>}
                            </div>)}
                        </div>
                        <Image src="/painel-reforco.webp" alt="" width={160} height={145} className="absolute bottom-0 right-3 hidden max-h-full w-40 object-contain object-bottom sm:block" />
                    </Card>
                    {mensal && <Card titulo="Indicadores do mês">
                        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                            {([['alunos', 'Alunos'], ['professores', 'Professores'], ['materias', 'Matérias'], ['unidades', 'Unidades']] as const).map(([chave, rotulo]) =>
                                <div key={chave} className="rounded-xl border border-[var(--pr-borda)] p-3">
                                    <dt className="text-xs text-[var(--pr-sec)]">{rotulo}</dt>
                                    <dd className="mt-1 text-xl font-bold tabular-nums">{numero.format(mensal.indicadores[chave])}</dd>
                                </div>)}
                        </dl>
                    </Card>}
                </div>
                {mensal && <>
                    <div className="grid gap-5 xl:grid-cols-[1fr_1.2fr]">
                        <Card titulo="Status das aulas">
                            <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
                                <div className="mx-auto grid size-32 shrink-0 place-items-center rounded-full" aria-hidden="true"
                                    style={{ background: total ? `conic-gradient(${segmentos?.join(',')})` : 'var(--pr-borda)' }}>
                                    <span className="grid size-24 place-items-center rounded-full bg-[var(--pr-card)] text-xl font-bold tabular-nums">{numero.format(total)}</span>
                                </div>
                                <dl className="grid flex-1 grid-cols-2 gap-x-4">
                                    {mensal.status.map((s, i) => <div className="flex items-start justify-between gap-2 border-b border-[var(--pr-borda)] py-2 text-xs" key={s.valor}>
                                        <dt className="flex items-baseline gap-1.5 text-[var(--pr-sec)]"><span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: cores[i % cores.length] }} />{s.rotulo}</dt>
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
                                        <span><span className="mr-2 text-xs text-[var(--pr-sec)]">{i + 1}.</span>{u.nome}</span>
                                        <strong className="tabular-nums">{numero.format(u.total)}</strong>
                                    </li>)}
                                </ol>
                            </div> : <p className="text-sm text-[var(--pr-sec)]">Nenhuma unidade no período.</p>}
                        </Card>
                    </div>
                    <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
                        <Card titulo="Ocupação por professor">
                            {mensal.professores.length ? <div className="overflow-x-auto">
                                <table className="w-full text-sm">
                                    <thead><tr><th scope="col" className="text-left">Professor</th><th scope="col" className="px-3 text-right">Agendamentos</th><th scope="col" className="text-right">Realizadas</th></tr></thead>
                                    <tbody>{mensal.professores.map(p => <tr key={p.id} className="border-t border-[var(--pr-borda)]">
                                        <th scope="row" className="py-2 text-left font-medium">{p.nome}</th>
                                        <td className="px-3 text-right tabular-nums">{numero.format(p.total)}</td>
                                        <td className="text-right tabular-nums">{numero.format(p.realizadas)}</td>
                                    </tr>)}</tbody>
                                </table>
                            </div> : <p className="text-sm text-[var(--pr-sec)]">Nenhum agendamento no período.</p>}
                        </Card>
                        <Card titulo="Aulas desmarcadas">
                            <div className="text-3xl font-bold tabular-nums">{percentual.format(total ? desmarcadas / total : 0)}</div>
                            <p className="mt-2 text-sm text-[var(--pr-sec)]">{numero.format(desmarcadas)} de {numero.format(total)} agendamentos, com ou sem cobrança.</p>
                        </Card>
                    </div>
                </>}
                {agregados && (agregados.length ? <>
                    {metricas.slice(0, 2).map(m => <Serie key={m.chave} meses={agregados} metrica={m} />)}
                    <div className="grid gap-5 xl:grid-cols-2">
                        {metricas.slice(2).map(m => <Serie key={m.chave} meses={agregados} metrica={m} />)}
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
