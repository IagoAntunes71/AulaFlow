'use client';

import ModuleLoadingState, { InlineLoadingState, useModuleEntryLoading } from '@/components/ui/ModuleLoadingState';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Award, CalendarX, MessageCircle, Moon, TriangleAlert, UserPlus, UserRoundMinus, Users } from 'lucide-react';

type Aluno = {
    id: number; nome: string; serie: string | null; escola: string | null; ativo: boolean;
    responsavel: string | null; telefone: string | null; primeira: string | null; ultima: string | null;
    em_aula: boolean | null; retorno: boolean | null; marcadas: number; realizadas: number; faltas: number;
    perdidas: number; professores: string[]; materias: string[];
};
type Dados = { materias: string[]; alunos: Aluno[]; meses: { mes: string; total: number; recorte: number }[]; inativados: number };
const card = 'min-w-0 rounded-2xl border border-[var(--r4-borda)] bg-white p-4 shadow-sm [.r4-admin[data-tema=escuro]_&]:bg-[#151E32]';
const acao = 'rounded-lg border border-[var(--r4-borda)] px-3 py-2 text-sm font-semibold transition-all duration-200 ease-out hover:border-sky-500/40 hover:shadow-md active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-sky-500/50';
const campo = acao + ' bg-transparent focus:ring-2 focus:ring-sky-500/30';
const bahiadata = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Bahia' }).format(new Date());

const br = (data: string | null) => data ? data.split('-').reverse().join('/') : 'Sem aulas';
const dia = 86400000;
const taxa = (a: Aluno) => a.marcadas ? Math.round(100 * a.realizadas / a.marcadas) : 0;
const detalhe = (a: Aluno) => [a.serie, a.escola].filter(Boolean).join(' · ');
const normalizar = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

const segmentos = [
    { nome: 'Em aula', descricao: 'Veio ou tem horário marcado dentro do período.', icone: Users, cor: 'text-sky-500', inclui: (a: Aluno) => a.ativo && a.em_aula },
    { nome: 'Dormentes', descricao: 'Já teve aula antes, mas não aparece no período.', icone: Moon, cor: 'text-amber-500', inclui: (a: Aluno, de: string) => a.ativo && !a.em_aula && !!a.primeira && a.primeira < de },
    { nome: 'Em risco de saída', descricao: 'Sumiu no período e não tem retorno marcado.', icone: TriangleAlert, cor: 'text-rose-500', inclui: (a: Aluno, de: string) => a.ativo && !a.em_aula && !a.retorno && !!a.primeira && a.primeira < de },
    { nome: 'Faltas', descricao: 'Faltou sem avisar ao menos uma vez no período.', icone: CalendarX, cor: 'text-rose-500', inclui: (a: Aluno) => a.faltas > 0 },
    { nome: 'Novos no período', descricao: 'Teve aula pela primeira vez dentro do período.', icone: UserPlus, cor: 'text-indigo-500', inclui: (a: Aluno, de: string, ate: string) => !!a.primeira && a.primeira >= de && a.primeira <= ate },
    { nome: 'Inativos', descricao: 'Está desligado no cadastro, em qualquer data.', icone: UserRoundMinus, cor: 'text-slate-500', inclui: (a: Aluno) => !a.ativo },
];
type Opcao = { nome: string; descricao: string; valor: (a: Aluno) => number; inclui: (a: Aluno) => boolean; percentual?: boolean; crescente?: boolean; vazio?: string };
const destaques: Opcao[] = [
    { nome: 'Mais aulas', descricao: 'Quem mais compareceu no período.', valor: a => a.realizadas, inclui: a => a.realizadas > 0 },
    { nome: 'Melhor comparecimento', descricao: 'Realizados sobre o total marcado. Entram só alunos com 5 marcados ou mais — abaixo disso a proporção não diz nada.', valor: taxa, inclui: a => a.marcadas >= 5, percentual: true },
];
const atencao: Opcao[] = [
    { nome: 'Mais faltas', descricao: 'Faltou sem avisar — o horário ficou vazio na hora.', valor: a => a.faltas, inclui: a => a.faltas > 0, vazio: 'Nenhuma falta no período.' },
    { nome: 'Horários perdidos', descricao: 'Desmarcações em cima da hora no período.', valor: a => a.perdidas, inclui: a => a.perdidas > 0, vazio: 'Nenhum horário perdido no período.' },
    { nome: 'Pior comparecimento', descricao: 'Menor percentual de comparecimento no período.', valor: taxa, inclui: a => a.marcadas > 0 && a.realizadas < a.marcadas, percentual: true, crescente: true },
];

function Identidade({ aluno, ranking = false, foto }: { aluno: Aluno; ranking?: boolean; foto?: string }) {
    const cores = ['bg-sky-600 text-white [.r4-admin[data-tema=escuro]_&]:bg-[#38BDF8] [.r4-admin[data-tema=escuro]_&]:text-[#0B0F19]', 'bg-indigo-500/15 text-indigo-500', 'bg-teal-500/15 text-teal-600'];
    const iniciais = aluno.nome.trim().split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase();
    const normalizarIdentidade = (texto: string) => normalizar(texto)
        .replace(/(\d)[ºª°]/gu, '$1').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    const sufixo = aluno.nome.split(/\s+[-–—]\s+|\s*[·|]\s*/u).slice(1).join(' ');
    const sufixoNormalizado = ' ' + normalizarIdentidade(sufixo) + ' ';
    const complemento = [aluno.serie, aluno.escola].filter(campo => {
        if (!ranking) return Boolean(campo);
        const valor = campo ? normalizarIdentidade(campo) : '';
        return valor && !sufixoNormalizado.includes(' ' + valor + ' ');
    });
    const textoCompleto = [aluno.nome, ...complemento].join(' - ');
    return <div className="flex min-w-0 items-center gap-2.5">
        <span aria-hidden="true" className={'grid size-9 shrink-0 place-items-center rounded-full text-xs font-bold ' + cores[aluno.id % cores.length]}>{foto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={foto} alt="" className="size-9 rounded-full object-cover" />
        ) : iniciais}</span>
        <div className={ranking ? 'min-w-0 flex-1' : 'min-w-0'}><Link href={'/admin/alunos?aluno=' + aluno.id} className="block truncate font-semibold text-sky-700 hover:underline [.r4-admin[data-tema=escuro]_&]:text-[#38BDF8]" title={textoCompleto}>{ranking ? textoCompleto : aluno.nome}</Link>
            {!ranking && <p className="text-xs opacity-75">{detalhe(aluno)}</p>}</div>
    </div>;
}

function Ranking({ alunos, alerta = false }: { alunos: Aluno[]; alerta?: boolean }) {
    const [aba, selecionar] = useState(0);
    const reduzirMovimento = useReducedMotion();
    const opcoes = alerta ? atencao : destaques;
    const atual = opcoes[aba];
    const topo = alunos.filter(atual.inclui).sort((a, b) => (atual.crescente ? 1 : -1) *
        (atual.valor(a) - atual.valor(b)) || b.marcadas - a.marcadas || a.nome.localeCompare(b.nome)).slice(0, 5);

    const ids = topo.map(a => a.id).join(',');
    const [fotos, definirFotos] = useState<Record<number, string>>({});
    useEffect(() => {
        if (!ids) return;
        const controle = new AbortController();
        void fetch('/api/admin/ficha-aluno?fotos=' + encodeURIComponent(ids), { signal: controle.signal, cache: 'no-store' })
            .then(async res => {
                if (res.ok) {
                    const dados = await res.json();
                    if (!controle.signal.aborted) definirFotos(dados.fotos ?? {});
                }
            }).catch(() => {});
        return () => controle.abort();
    }, [ids]);
    const Icone = alerta ? TriangleAlert : Award;
    return <section className={card + ' overflow-hidden'}>
        <h2 className="flex items-center gap-2 font-bold"><Icone size={18} className={alerta ? 'text-rose-500' : 'text-sky-500'} />{alerta ? 'Pontos de atenção' : 'Destaques do período'}</h2>
        <p className="text-xs opacity-75">{alerta ? 'Quem custa horário à equipe' : 'Quem sustenta a agenda'}</p>
        <div className="my-3 flex flex-wrap gap-2">{opcoes.map((opcao, i) =>
            <button key={opcao.nome} type="button" aria-pressed={aba === i} onClick={() => selecionar(i)}
                className={acao + ' rounded-full ' + (aba === i ? alerta ? 'bg-rose-500/15 text-rose-500' : 'bg-sky-600 text-white [.r4-admin[data-tema=escuro]_&]:bg-[#38BDF8] [.r4-admin[data-tema=escuro]_&]:text-[#0B0F19]' : '')}>{opcao.nome}</button>)}</div>
        <p className="mb-3 text-xs opacity-75">{atual.descricao}</p>
        {!topo.length && <p className="py-8 text-center text-sm opacity-75">{atual.vazio ?? 'Nenhum resultado no período.'}</p>}
        <motion.ol key={aba} className="grid min-w-0 grid-cols-1 gap-2"
            initial={reduzirMovimento ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, ease: 'easeOut' }}>
            {topo.map((a, i) => <li key={a.id}
            className={'flex items-center justify-between gap-3 w-full min-w-0 overflow-hidden rounded-xl px-3.5 py-2.5 transition-colors duration-200 motion-reduce:transition-none ' + (alerta ? 'bg-rose-500/10 hover:bg-rose-500/15' : 'bg-sky-500/10 hover:bg-sky-400/15')}>
            <span className={'shrink-0 text-xs font-bold ' + (alerta ? 'text-rose-500' : 'text-sky-600 [.r4-admin[data-tema=escuro]_&]:text-[#38BDF8]')}>{i + 1}</span>
            <div className="min-w-0 flex-1"><Identidade aluno={a} ranking foto={fotos[a.id]} />
                <p className="ml-12 text-xs opacity-75">{alerta ? a.marcadas + ' marcadas no período' : aba === 1
                    ? a.realizadas + ' de ' + a.marcadas + ' marcados'
                    : a.realizadas + ' aulas no período (' + a.marcadas + ' marcadas)'}</p></div>
            <strong className="shrink-0 tabular-nums">{atual.valor(a)}{atual.percentual ? '%' : ''}</strong>
        </li>)}</motion.ol>
    </section>;
}

function Lista({ nomes, singular, plural }: { nomes: string[]; singular: string; plural: string }) {
    if (!nomes.length) return <span>—</span>;
    return <span className="group relative inline-block" tabIndex={0}>
        <span className="underline decoration-dotted underline-offset-4">{nomes.length} {nomes.length === 1 ? singular : plural}</span>
        <span role="tooltip" className="pointer-events-none absolute bottom-full left-0 z-20 mb-1 w-max max-w-56 rounded-md bg-[#151E32] p-2 text-xs text-white opacity-0 shadow-lg transition-opacity duration-200 group-hover:opacity-100 group-focus:opacity-100">{nomes.join(', ')}</span>
    </span>;
}

function csv(alunos: Aluno[], hoje: string) {
    const celula = (v: unknown) => {
        const texto = String(v ?? '');
        return '"' + (/^[\s]*[=+\-@]|^[\t\r\n]/.test(texto) ? "'" : '') + texto.replace(/"/g, '""') + '"';
    };
    const linhas = [['Aluno','Série','Escola','Responsável','Professores','Matérias','Última aula','Dias sem aula','Faltas','Telefone'],
        ...alunos.map(a => [a.nome,a.serie,a.escola,a.responsavel,a.professores.join(', '),a.materias.join(', '),
            br(a.ultima),a.ultima ? Math.max(0, (Date.parse(hoje)-Date.parse(a.ultima))/dia) : '',a.faltas,a.telefone])];
    const url = URL.createObjectURL(new Blob(['\uFEFF', linhas.map(l => l.map(celula).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'r4-retencao-alunos.csv';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function telefone(valor: string | null) {
    const digitos = valor?.replace(/\D/g, '') ?? '';
    const local = /^55\d{10,11}$/.test(digitos) ? digitos.slice(2) : digitos;
    const partes = /^(\d{2})(\d{4,5})(\d{4})$/.exec(local);
    return partes ? { texto: '(' + partes[1] + ') ' + partes[2] + '-' + partes[3], link: '55' + local } : { texto: valor || '—', link: null };
}

export default function RetencaoAlunosR4() {
    const hoje = bahiadata();
    const mesAtual = hoje.slice(0, 7);
    const [unidade, selecionarUnidade] = useState('');
    const [materia, selecionarMateria] = useState('');
    const [inicio, definirInicio] = useState(mesAtual + '-01');
    const [fim, definirFim] = useState(hoje);
    const [segmento, escolherSegmento] = useState(2);
    const [busca, buscar] = useState('');
    const [tudo, expandir] = useState(false);
    const [resposta, responder] = useState<{ chave: string; dados?: Dados; erro?: string }>();
    const de = inicio;
    const ate = fim;
    const chave = de && ate && de <= ate ? new URLSearchParams({ de, ate, unidade, materia }).toString() : '';
    useEffect(() => {
        if (!chave) return;
        const controle = new AbortController();
        void (async () => {
            try {
                const res = await fetch('/api/admin/retencao?' + chave, { cache: 'no-store', signal: controle.signal });
                const dados = await res.json();
                if (!res.ok) throw new Error(dados.erro ?? 'Não foi possível carregar os dados.');
                if (!controle.signal.aborted) responder({ chave, dados });
            } catch (erro) {
                if (!controle.signal.aborted) responder({ chave, erro: erro instanceof Error ? erro.message : 'Falha ao consultar.' });
            }
        })();
        return () => controle.abort();
    }, [chave]);
    const atual = resposta?.chave === chave ? resposta : undefined;
    const dados = atual?.dados;
    const consultando = Boolean(chave && !atual);
    const entradaRetencao = useModuleEntryLoading(consultando);
    const alunos = dados?.alunos ?? [];
    const marcadas = alunos.reduce((soma, a) => soma + a.marcadas, 0);
    const realizadas = alunos.reduce((soma, a) => soma + a.realizadas, 0);
    const pico = dados?.meses.reduce((maior, item) => item.total > maior.total ? item : maior);
    const seg = segmentos[segmento];
    const grupo = alunos.filter(a => seg.inclui(a, de, ate));
    const filtrados = grupo.filter(a => normalizar([a.nome,a.serie,a.escola,a.responsavel,a.telefone].join(' ')).includes(normalizar(busca.trim())))
        .sort((a,b) => segmento === 3 ? b.faltas - a.faltas || a.nome.localeCompare(b.nome) :
            segmento === 2 || segmento === 1 ? (a.ultima ?? '').localeCompare(b.ultima ?? '') || a.nome.localeCompare(b.nome) : a.nome.localeCompare(b.nome));
    const rotuloMes = (v: string) => new Intl.DateTimeFormat('pt-BR', { month: 'short', year: '2-digit', timeZone: 'UTC' })
        .format(new Date(v + '-01T00:00:00Z')).replace('.', '').replace(' de ', '/');

    return <div className="grid gap-4">
        <h2 className="text-xl font-bold">Frequência e retenção</h2>
        <div className={card + ' flex flex-wrap items-center gap-2 p-3 transition-all duration-300'}>
            <span className="text-sm font-semibold">Período</span>
            <input aria-label="Data inicial" type="date" value={inicio} onChange={e => { definirInicio(e.target.value); expandir(false); }} className={campo} />
            <span className="text-sm">até</span>
            <input aria-label="Data final" type="date" value={fim} onChange={e => { definirFim(e.target.value); expandir(false); }} className={campo} />
            <select aria-label="Unidade" value={unidade} onChange={e => { selecionarUnidade(e.target.value); expandir(false); }} className={campo}>
                <option value="">Todas as unidades</option>
                {['Itaigara','Graça','Horto','Alphaville','Online','Imbuí'].map(nome => <option key={nome}>{nome}</option>)}
            </select>
            <select aria-label="Matéria" value={materia} onChange={e => { selecionarMateria(e.target.value); expandir(false); }} className={campo}>
                <option value="">Todas as matérias</option>
                {resposta?.dados?.materias.map(nome => <option key={nome}>{nome}</option>)}
            </select>
        </div>
        {entradaRetencao ? <ModuleLoadingState title="Carregando indicadores..." />
            : consultando ? <InlineLoadingState title="Atualizando indicadores…" />
            : !dados ? <p role={atual?.erro ? 'alert' : 'status'} className={card}>{atual?.erro ?? 'Selecione um intervalo válido.'}</p> : <>
            <div className="grid gap-3 lg:grid-cols-[minmax(13rem,1fr)_minmax(0,4fr)]">
                <div className="grid gap-2">{[
                    ['Total de alunos ativos', alunos.filter(a => a.ativo).length, 'Tamanho da carteira hoje, sem recorte de período.'],
                    ['Taxa de comparecimento', marcadas ? Math.round(100 * realizadas / marcadas) + '%' : '—', 'Quanto do que foi marcado no período virou aula.'],
                    ['Inativados no período', dados.inativados, 'Alunos desligados do cadastro dentro do período.'],
                ].map(([titulo, valor, descricao]) => <section key={titulo} className={card + ' transition-all duration-200 hover:-translate-y-0.5 hover:border-sky-500/40 hover:shadow-md'}>
                    <h3 className="text-sm font-semibold">{titulo}</h3><p className="text-3xl font-bold tabular-nums">{valor}</p>
                    <p className="text-xs opacity-75">{descricao}</p></section>)}</div>
                <section className={card}>
                    <div className="flex flex-wrap justify-between gap-2"><h3 className="font-bold">Alunos em aula por mês</h3>
                        {pico && <p className="text-xs">Pico <strong>{pico.total}</strong> em {rotuloMes(pico.mes)}</p>}</div>
                    <p className="text-xs opacity-75">Últimos 12 meses • alunos distintos com aula agendada, confirmada, realizada ou desmarcada com cobrança</p>
                    <div className="overflow-x-auto"><div className="grid min-w-[540px] grid-cols-12 items-end gap-2 pt-6">
                        {dados.meses.map(m => {
                            const dentro = m.mes >= de.slice(0,7) && m.mes <= ate.slice(0,7);
                            const total = dentro ? m.recorte : m.total;
                            return <div key={m.mes} className="group relative grid justify-items-center" tabIndex={0}>
                                <div className="flex h-40 w-full flex-col justify-end text-center"><span className="text-xs tabular-nums">{total}</span>
                                    <div style={{ height: Math.max(1, 83 * total / Math.max(1, pico?.total ?? 1)) + '%' }} className={'w-full rounded-t-md transition-all duration-500 motion-reduce:transition-none ' + (m.mes === mesAtual ? 'bg-sky-400/45' : dentro ? 'bg-sky-400' : 'bg-slate-400/40')} /></div>
                                <span className="py-1 text-xs">{rotuloMes(m.mes)}</span>
                                <span role="tooltip" className="pointer-events-none absolute top-0 z-10 w-max rounded bg-[#151E32] p-1.5 text-xs text-white opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus:opacity-100">{rotuloMes(m.mes)} · {total} alunos</span>
                            </div>;
                        })}
                    </div></div>
                    <ul className="mt-4 flex flex-wrap gap-3 text-xs">{[['bg-sky-400','No período'],['bg-slate-400/40','Fora do período'],['bg-sky-400/45','Mês em curso — já inclui o que está agendado']].map(([cor,nome]) =>
                        <li key={nome} className="flex items-center gap-1.5"><span className={'size-2 rounded-sm ' + cor} />{nome}</li>)}</ul>
                </section>
            </div>
            <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
                {segmentos.map((item, i) => <button key={item.nome} type="button" aria-pressed={segmento === i} onClick={() => { escolherSegmento(i); buscar(''); expandir(false); }}
                    className={card + ' grid content-start gap-2 text-left transition-all duration-300 hover:border-sky-500/40 hover:shadow-md active:scale-[0.98] aria-pressed:border-sky-400 aria-pressed:ring-1 aria-pressed:ring-sky-400/40'}>
                    <item.icone size={20} className={item.cor} /><span className="text-sm font-semibold">{item.nome}</span>
                    <strong className="text-2xl tabular-nums">{alunos.filter(a => item.inclui(a, de, ate)).length}</strong><small className="opacity-75">{item.descricao}</small>
                </button>)}
            </div>
            <section className={card}>
                <header className="mb-3 flex flex-wrap items-end justify-between gap-3">
                    <div><h3 className="font-bold">{seg.nome}</h3><p className="text-xs opacity-75">{filtrados.length} alunos • {seg.descricao}</p></div>
                    <div className="flex flex-wrap gap-2"><input className={campo} type="search" aria-label="Buscar aluno no segmento" placeholder="Buscar aluno" value={busca} onChange={e => { buscar(e.target.value); expandir(false); }} />
                        <button type="button" className={acao} disabled={!filtrados.length} onClick={() => csv(filtrados, hoje)}>Exportar CSV</button></div>
                </header>
                <div className="overflow-auto pb-2"><table className="w-full min-w-[780px] border-collapse text-left text-sm">
                    <thead className="text-xs uppercase opacity-75"><tr>{['Aluno','Professores','Matérias','Última aula','Dias sem aula','Telefone'].map(t => <th key={t} scope="col" className="px-2 py-3">{t}</th>)}</tr></thead>
                    <tbody>{filtrados.slice(0, tudo ? undefined : 10).map(a => {
                        const dias = a.ultima ? Math.max(0, (Date.parse(hoje) - Date.parse(a.ultima)) / dia) : null;
                        const contato = telefone(a.telefone);
                        return <tr key={a.id} className="border-t border-[var(--r4-borda)] transition-colors duration-200 hover:bg-sky-500/5">
                            <td className="p-2"><Identidade aluno={a} />{a.responsavel && <small className="ml-12 block opacity-75">{a.responsavel}</small>}</td>
                            <td className="p-2"><Lista nomes={a.professores} singular="professor" plural="professores" /></td>
                            <td className="p-2"><Lista nomes={a.materias} singular="matéria" plural="matérias" /></td>
                            <td className="whitespace-nowrap p-2">{br(a.ultima)}</td>
                            <td className="whitespace-nowrap p-2"><strong>{dias === null ? '—' : dias + ' dias'}</strong>
                                {dias !== null && dias > 90 && <small className="block text-rose-500">Mais de 3 meses</small>}
                                {segmento === 3 && <small className="block text-rose-500">{a.faltas} {a.faltas === 1 ? 'falta' : 'faltas'}</small>}</td>
                            <td className="p-2"><div className="flex items-center gap-2 whitespace-nowrap">{contato.texto}{contato.link && <a
                                href={'https://wa.me/' + contato.link + '?text=' + encodeURIComponent('Olá! Aqui é da R4 Ensina. Podemos ajudar a planejar a próxima aula?')}
                                target="_blank" rel="noopener noreferrer" className="rounded p-1 text-emerald-600 transition hover:bg-emerald-500/15 active:scale-[0.98]" aria-label={'Conversar no WhatsApp sobre ' + a.nome}><MessageCircle size={17} /></a>}</div></td>
                        </tr>;
                    })}</tbody>
                </table></div>
                {!filtrados.length && <p className="py-5 text-center text-sm">Nenhum aluno encontrado.</p>}
                {filtrados.length > 10 && <div className="mt-3 text-center"><button type="button" className={acao} aria-expanded={tudo} onClick={() => expandir(!tudo)}>
                    {tudo ? 'Mostrar apenas 10 alunos' : 'Ver todos os ' + filtrados.length + ' alunos'}
                </button></div>}
            </section>
            <div className="grid gap-3 lg:grid-cols-2"><Ranking alunos={alunos} /><Ranking alunos={alunos} alerta /></div>
        </>}
    </div>;
}


