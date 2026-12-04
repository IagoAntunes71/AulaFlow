'use client';

import { useLayoutR4 } from './EditorLayoutR4';
import { TextoLayoutR4 } from './ConteudoLayoutR4';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, CalendarDays, ClipboardList, Contact, GraduationCap, UserRound, UserRoundX } from 'lucide-react';
import { formatarTelefone, normalizarTelefone, SERIES_ESCOLARES } from '@/lib/cliente-helpers';
import { obterMetaStatusR4 } from '@/lib/agenda-status-r4';
import { adicionarDiasISO, obterAgoraBahia } from '@/lib/horarios-reforco';
import { comprimirImagemAvatar, formatarDataBR, obterIniciais } from './types';
import ListaAlunosR4, { type Aluno } from './ListaAlunosR4';
import { lerEvolucao, montarEvolucao, TOPICOS_EVOLUCAO } from '@/lib/evolucao-modelo';
import css from './FichaAlunosR4.module.css';

type Contato = { id: number; nome: string; parentesco: string; telefone: string; email: string; cpf: string; observacoes: string };
type Ficha = Aluno & { unidade_preferencial_id?: number; cadastro?: string; responsavel_cpf?: string; responsavel_parentesco?: string; foto_ficha: string; cpf: string; sexo: string; email: string; endereco: string; plano: string; orientacoes: string };
type Aula = { id: number; data: string; inicio: string; fim: string; materia: string; professor: string; unidade: string; status: string; feedback: string | null; observacoes?: string; professor_foto?: string };
type Base = { alunos: Aluno[]; podeEditar: boolean; podeCriar: boolean; podeAdministrar: boolean };
const secoes = [
    { id: 'perfil', nome: 'Perfil', descricao: 'Dados pessoais e escolares', Icone: UserRound },
    { id: 'contatos', nome: 'Responsável', descricao: 'Responsável e acesso ao portal', Icone: Contact },
    { id: 'calendario', nome: 'Calendário', descricao: 'Aulas do aluno', Icone: CalendarDays },
    { id: 'controle', nome: 'Controle', descricao: 'Feedbacks e orientações', Icone: ClipboardList },
    { id: 'historico', nome: 'Histórico', descricao: 'Alterações no perfil e nos agendamentos', Icone: ClipboardList },
    { id: 'situacao', nome: 'Situação', descricao: 'Inativar ou reativar', Icone: UserRoundX },
];
const caminho = (id?: number, secao?: string) => '/admin/alunos' + (id ? '?aluno=' + id + (secao ? '&secao=' + secao : '') : '');
const limpar = (v: string) => (v || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase().replace(/\s+/g,' ');

async function ler<T>(url: string, opcoes?: RequestInit): Promise<T> {
    const res = await fetch(url, { cache: 'no-store', ...opcoes });
    const dados = await res.json();
    if (!res.ok) throw new Error(dados.error || 'Não foi possível concluir a operação.');
    return dados;
}

function useConsulta<T>(url: string, revisao: number) {
    const chave = url + '#' + revisao;
    const [resultado, setResultado] = useState<{ chave: string; dados?: T; erro?: string }>();
    useEffect(() => {
        if (!url) return;
        const pedido = new AbortController();
        ler<T>(url, { signal: pedido.signal }).then((dados) => {
            if (!pedido.signal.aborted) setResultado({ chave, dados });
        }).catch((e: Error) => {
            if (!pedido.signal.aborted) setResultado({ chave, erro: e.message });
        });
        return () => pedido.abort();
    }, [url, chave]);
    return resultado?.chave === chave ? resultado : undefined;
}

function salvar(dados: object) {
    return ler<{ id?: number; existente?: boolean }>('/api/admin/ficha-aluno', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dados),
    });
}


function Campo({ nome, name, valor, tipo = 'text', bloqueado = false }: { nome: string; name: string; valor?: string | null; tipo?: string; bloqueado?: boolean }) {
    return <label>{nome}<input type={tipo} name={name} defaultValue={valor || ''} disabled={bloqueado} maxLength={254} required={name === 'nome_aluno'} /></label>;
}

function DadosEscolares({ aluno, bloqueado }: { aluno?: Aluno; bloqueado?: boolean }) {
    const [usarCor, setUsarCor] = useState(Boolean(aluno?.cor_agenda));
    return <>
        <Campo nome="Nome completo" name="nome_aluno" valor={aluno?.nome_aluno} bloqueado={bloqueado} />
        <Campo nome="Colégio" name="colegio_nome" valor={aluno?.colegio_nome} bloqueado={bloqueado} />
        <label>Série<input name="serie" list="series-ficha-r4" defaultValue={aluno?.serie || ''} disabled={bloqueado} /></label>
        {aluno && <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2"><input type="checkbox" checked={usarCor} disabled={bloqueado}
                className="transition-colors duration-200 ease-in-out" onChange={(e) => setUsarCor(e.target.checked)} /> Usar cor no Mapa do Dia</label>
            {usarCor ? <input type="color" aria-label="Cor do aluno na agenda" name="cor_agenda" defaultValue={aluno.cor_agenda || '#38bda9'}
                disabled={bloqueado} className="h-9 w-14 rounded-lg transition-all duration-150 focus:ring-2 focus:ring-sky-500/30" />
                : <input type="hidden" name="cor_agenda" value="" />}
        </div>}
        <datalist id="series-ficha-r4">{SERIES_ESCOLARES.map((serie) => <option key={serie} value={serie} />)}</datalist>
    </>;
}

function Formulario({ acao, id, children, atualizado, texto = 'Salvar', voltar }: {
    acao: string; id?: number; children: ReactNode; atualizado: (id?: number) => void; texto?: string; voltar?: string;
}) {
    const [ocupado, setOcupado] = useState(false);
    const [erro, setErro] = useState('');
    async function enviar(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        const campos = Object.fromEntries(new FormData(e.currentTarget));
        setOcupado(true); setErro('');
        try {
            const foto = campos.foto;
            delete campos.foto;
            if (foto instanceof File && foto.size) {
                if (!['image/jpeg','image/png','image/webp'].includes(foto.type) || foto.size > 5_000_000) {
                    throw new Error('Use uma imagem JPEG, PNG ou WebP de até 5 MB.');
                }
                campos.foto_ficha = await comprimirImagemAvatar(foto);
            }
            atualizado((await salvar({ ...campos, id, acao })).id);
        }
        catch (e) { setErro((e as Error).message); }
        finally { setOcupado(false); }
    }
    return <form className={voltar ? "grid gap-4 lg:grid-cols-[minmax(0,1fr)_10rem]" : css.formulario} onSubmit={enviar}><div className={css.formulario}>{children}</div>
        <div className="grid content-start gap-2">
            {voltar && <Link href={voltar} className="rounded-xl border px-4 py-3 text-center font-semibold transition-all duration-200 hover:border-sky-500">VOLTAR</Link>}
        {texto && <button className="r4-acao" disabled={ocupado}>{ocupado ? 'Salvando…' : texto}</button>}
        </div>
        {erro && <p role="alert">{erro}</p>}
    </form>;
}

function Calendario({ id, controle, ficha, podeEditarControle }: { id: number; controle: boolean; ficha: Ficha; podeEditarControle: boolean }) {
    const hoje = obterAgoraBahia().dataISO;
    const [data, setData] = useState(hoje);
    const [detalheAula, abrirAula] = useState<Aula>();
    const [visao, setVisao] = useState('semana');
    const [de, setDe] = useState(adicionarDiasISO(hoje,-30));
    const [ate, setAte] = useState(hoje);
    const [status, setStatus] = useState('');
    const [feedback, setFeedback] = useState('');
    const [materia, setMateria] = useState('');
    const [aviso, setAviso] = useState('');
    const [salvandoPlano, setSalvandoPlano] = useState(false);
    const [revisao, setRevisao] = useState(0);
    const mes = data.slice(0,7) + '-01';
    const semana = adicionarDiasISO(data, -new Date(data + 'T12:00:00Z').getUTCDay());
    const fimMes = new Date(Date.UTC(Number(data.slice(0,4)), Number(data.slice(5,7)), 0)).toISOString().slice(0,10);
    const inicio = controle ? de : visao === 'dia' ? data : visao === 'semana' ? semana : mes;
    const fim = controle ? ate : visao === 'dia' ? data : visao === 'semana' ? adicionarDiasISO(semana,6) : fimMes;
    const retorno = useConsulta<{ aulas: Aula[] }>(inicio && fim ? '/api/admin/ficha-aluno?id=' + id + '&inicio=' + inicio + '&fim=' + fim : '', revisao);
    const aulas = retorno?.dados?.aulas || [];
    const filtradas = aulas.filter((aula) => {
        const actual = obterMetaStatusR4(aula.status).valor;
        return (!status || status === actual) && (!materia || aula.materia === materia) &&
            (!feedback || Boolean(aula.feedback?.trim()) === (feedback === 'sim'));
    });
    const dias = visao === 'mes'
        ? Array.from({ length: Number(fimMes.slice(-2)) }, (_, i) => adicionarDiasISO(mes,i))
        : Array.from({ length: visao === 'semana' ? 7 : 1 }, (_, i) => adicionarDiasISO(inicio,i));
    const statusDisponiveis = [...new Set(aulas.map((aula) => obterMetaStatusR4(aula.status).valor))];

    function mover(passo: number) {
        if (visao === 'dia' || visao === 'semana') {
            const novo = adicionarDiasISO(data, passo * (visao === 'dia' ? 1 : 7));
            if (/^20/.test(novo)) setData(novo);
            return;
        }
        const valor = new Date(mes + 'T12:00:00Z');
        valor.setUTCMonth(valor.getUTCMonth() + passo);
        if (valor.getUTCFullYear() >= 2000 && valor.getUTCFullYear() <= 2099) setData(valor.toISOString().slice(0,10));
    }
    async function salvarPlano(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        const dados = Object.fromEntries(new FormData(e.currentTarget));
        setSalvandoPlano(true); setAviso('');
        try {
            await ler('/api/admin/operacao', { method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...dados, aluno_id: id }) });
            setAviso('Plano salvo.');
        } catch (e) { setAviso((e as Error).message); }
        finally { setSalvandoPlano(false); }
    }
    function aulaLinha(aula: Aula) {
        return <button type="button" className={css.aula + ' my-2 grid w-full gap-3 rounded-xl border p-3 text-left transition-colors duration-200 hover:border-sky-500 md:grid-cols-[minmax(12rem,1fr)_2fr]'}
            key={aula.id} onClick={() => abrirAula(aula)}>
            <span className="flex items-start gap-3"><AvatarProfessor aula={aula} />
                <span><strong className="block">{aula.materia}</strong><span className="block text-sm">{aula.professor}</span>
                    <span className="block text-xs">{formatarDataBR(aula.data)} · {aula.inicio} – {aula.fim}</span>
                    <span className="block text-xs">Status: {obterMetaStatusR4(aula.status).rotulo}</span></span>
            </span>
            {controle && <span><strong className="block text-sm">Feedback</strong><FeedbackAula texto={aula.feedback} /></span>}
        </button>;
    }
    return <section className={css.painel}>
        {detalheAula && <DetalheDaFicha key={detalheAula.id} aula={detalheAula} ficha={ficha}
            fechar={() => abrirAula(undefined)} atualizar={() => setRevisao(r => r + 1)} />}
        <h2>{controle ? 'Controle pedagógico' : 'Calendário de aulas'}</h2>
        {controle ? <>
            <div className={css.acoes}>
                <button type="button" className="r4-acao print:hidden" onClick={() => window.print()}>Gerar PDF</button><label>De<input type="date" value={de} onChange={(e) => setDe(e.target.value)} /></label>
                <label>Até<input type="date" value={ate} onChange={(e) => setAte(e.target.value)} /></label>
                <label>Matéria<select value={materia} onChange={(e) => setMateria(e.target.value)}><option value="">Todas</option>
                    {[...new Set(aulas.map((a) => a.materia))].map((item) => <option key={item}>{item}</option>)}
                </select></label>
                <label>Status<select value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Todos</option>
                    {statusDisponiveis.map((item) => <option key={item} value={item}>{obterMetaStatusR4(item).rotulo}</option>)}
                </select></label>
                <label>Feedback<select value={feedback} onChange={(e) => setFeedback(e.target.value)}><option value="">Todos</option><option value="sim">Com feedback</option><option value="nao">Sem feedback</option></select></label>
            </div>
            <div className={css.numeros}><span className="rounded-xl bg-sky-500/10"><strong>{filtradas.filter(a => ["agendado", "confirmado", "reservado", "pendente"].includes(obterMetaStatusR4(a.status).valor)).length}</strong> Aulas agendadas</span><span className="rounded-xl bg-emerald-500/10"><strong>{filtradas.filter((a) => obterMetaStatusR4(a.status).valor === 'realizado').length}</strong> Aulas realizadas</span><span className="rounded-xl bg-rose-500/10"><strong>{filtradas.filter((a) => /^(cancelado|desmarcado)/.test(obterMetaStatusR4(a.status).valor)).length}</strong> Aulas desmarcadas</span></div>
            <form className={css.formulario} onSubmit={salvarPlano}>
                <label>Plano de trabalho<textarea name="plano" defaultValue={ficha.plano} maxLength={5000} readOnly={!podeEditarControle} /></label>
                <label>Orientações pedagógicas<textarea name="orientacoes" defaultValue={ficha.orientacoes} maxLength={5000} readOnly={!podeEditarControle} /></label>
                {podeEditarControle && <button className="r4-acao" disabled={salvandoPlano}>Salvar controle</button>}
                {aviso && <p role="status">{aviso}</p>}
            </form>
        </> : <div className={css.acoes}>
            <button type="button" onClick={() => mover(-1)} aria-label="Período anterior">←</button>
            <input type="date" aria-label="Data do calendário" value={data} onChange={(e) => /^20\d{2}-\d{2}-\d{2}$/.test(e.target.value) && setData(e.target.value)} />
            <button type="button" onClick={() => mover(1)} aria-label="Próximo período">→</button>
            <button type="button" onClick={() => setData(hoje)}>Hoje</button>
            <span className="text-sm">{formatarDataBR(inicio)}{inicio !== fim && " – " + formatarDataBR(fim)}</span><select className="ml-auto" aria-label="Visualização" value={visao} onChange={(e) => setVisao(e.target.value)}><option value="dia">Calendário diário</option><option value="semana">Calendário semanal</option><option value="mes">Calendário mensal</option><option value="lista">Lista do mês</option></select>
        </div>}
        {!inicio || !fim ? <p>Selecione o período.</p> : !retorno ? <p role="status">Carregando aulas…</p> : retorno.erro ?
            <p role="alert">{retorno.erro} <button type="button" onClick={() => setRevisao(revisao + 1)}>Atualizar</button></p> :
            controle || visao === 'lista' ? (filtradas.length ? <div>{controle && <h3 className="font-semibold">Histórico de feedbacks</h3>}{[...filtradas].reverse().map(aulaLinha)}</div> : <p>Nenhuma aula neste período.</p>) :
            visao === 'dia' || visao === 'semana' ? <GradeHoraria dias={dias} hoje={hoje} aulas={aulas} abrir={abrirAula} cor={ficha.cor_agenda} /> :
            <div className={css.calendario} data-dia={false}>
                {visao === 'mes' && Array.from({ length: new Date(mes + 'T12:00:00Z').getUTCDay() }, (_, indice) => <div key={'vazio' + indice} />)}
                {dias.map((dia) => <section key={dia}><h3>{new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'UTC' }).format(new Date(dia + 'T12:00:00Z'))} · {formatarDataBR(dia).slice(0,5)}</h3>
                    {aulas.filter((a) => a.data === dia).map(aulaLinha)}
                </section>)}
            </div>}
    </section>;
}

function AvatarProfessor({ aula }: { aula: Aula }) {
    return <span className={css.avatar} aria-hidden="true">{aula.professor_foto ?
        // eslint-disable-next-line @next/next/no-img-element
        <img src={aula.professor_foto} alt="" /> : obterIniciais(aula.professor || 'Professor')}</span>;
}

function FeedbackAula({ texto }: { texto: string | null }) {
    if (!texto?.trim()) return <span className="block text-sm opacity-75">Sem feedback cadastrado.</span>;
    return <span className="block text-sm">{lerEvolucao(texto).slice(0, 4).map((valor, indice) =>
        <span key={TOPICOS_EVOLUCAO[indice]} className="block whitespace-pre-wrap">
            <strong>{TOPICOS_EVOLUCAO[indice].slice(TOPICOS_EVOLUCAO[indice].indexOf(' ') + 1)}: </strong>{valor || '—'}
        </span>)}</span>;
}

function DetalheDaFicha({ aula, ficha, fechar, atualizar }: {
    aula: Aula; ficha: Ficha; fechar: () => void; atualizar: () => void;
}) {
    const [modo, editar] = useState<'agenda' | 'feedback'>();
    const [ocupado, ocupar] = useState(false);
    const [erro, definirErro] = useState('');
    async function gravar(evento: FormEvent<HTMLFormElement>) {
        evento.preventDefault();
        if (ocupado) return;
        const campos = new FormData(evento.currentTarget);
        const dados = modo === 'feedback'
            ? { feedback_professor: montarEvolucao(TOPICOS_EVOLUCAO.map((_, i) => String(campos.get('topico' + i) ?? ''))) }
            : Object.fromEntries(campos);
        ocupar(true);
        definirErro('');
        try {
            await ler('/api/admin/agendamentos?id=' + aula.id, {
                method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dados),
            });
            atualizar();
            fechar();
        } catch (falha) { definirErro(falha instanceof Error ? falha.message : 'Não foi possível salvar a aula.'); }
        finally { ocupar(false); }
    }

    return <dialog ref={el => { if (el && !el.open) el.showModal(); }} aria-labelledby="detalhes-aula-ficha"
        onCancel={e => { e.preventDefault(); if (!ocupado) fechar(); }}
        className="m-auto max-h-[90dvh] w-[min(92vw,34rem)] rounded-2xl border bg-white p-5 text-slate-900 shadow-xl transition-all duration-300 starting:scale-95 starting:opacity-0 motion-reduce:transition-none backdrop:bg-slate-950/60 [.r4-admin[data-tema=escuro]_&]:bg-[#151E32] [.r4-admin[data-tema=escuro]_&]:text-slate-100">
        <h3 id="detalhes-aula-ficha" className="text-lg font-bold">{ficha.nome_aluno}</h3>
        <p className="text-sm opacity-75">{[ficha.serie, ficha.colegio_nome].filter(Boolean).join(' · ')}</p>
        <div className="my-3 flex flex-wrap items-center gap-3"><AvatarProfessor aula={aula} /><strong>{aula.professor}</strong>
            <span className="ml-auto rounded-full bg-sky-500/15 px-3 py-1 text-xs">{obterMetaStatusR4(aula.status).rotulo}</span></div>
        <dl className="grid grid-cols-2 gap-2">{[
            ['DATA', formatarDataBR(aula.data)], ['HORÁRIO', aula.inicio + ' – ' + aula.fim],
            ['MATÉRIA', aula.materia], ['UNIDADE', aula.unidade],
        ].map(([rotulo, valor]) => <div key={rotulo} className="rounded-lg border p-2"><dt className="text-xs opacity-75">{rotulo}</dt><dd>{valor}</dd></div>)}</dl>
        <h4 className="mt-4 font-semibold">Observações</h4><p className="whitespace-pre-wrap text-sm">{aula.observacoes || 'Sem observações.'}</p>
        <div className="my-4 flex flex-wrap gap-2">
            <button type="button" disabled={ocupado} className="r4-acao rounded-lg p-2" onClick={() => editar('agenda')}>Editar agendamento</button>
            <button type="button" disabled={ocupado} className="rounded-lg border p-2 hover:border-sky-500" onClick={() => editar('feedback')}>Ver / Editar feedback</button>
            <button type="button" disabled={ocupado} className="rounded-lg border p-2" onClick={fechar}>Fechar</button>
        </div>
        {modo && <form key={modo} onSubmit={gravar} className={css.formulario}>
            {modo === 'agenda' ? <>
                <Campo nome="Data" name="data" tipo="date" valor={aula.data} />
                <label>Horário<input required name="hora_inicio" type="time" defaultValue={aula.inicio} /></label>
                <label>Observações<textarea name="observacoes" maxLength={10000} defaultValue={aula.observacoes} /></label>
            </> : lerEvolucao(aula.feedback || '').map((valor, indice) =>
                <label key={TOPICOS_EVOLUCAO[indice]}>{TOPICOS_EVOLUCAO[indice]}
                    <textarea name={'topico' + indice} defaultValue={valor} maxLength={1800} /></label>)}
            <button type="submit" disabled={ocupado} className="r4-acao rounded-lg p-2">{ocupado ? 'Salvando…' : 'Salvar alterações'}</button>
        </form>}
        {erro && <p role="alert" className="mt-2 text-sm">{erro}</p>}
    </dialog>;
}
function GradeHoraria({ dias, hoje, aulas, abrir, cor }: {
    dias: string[]; hoje: string; aulas: Aula[]; abrir: (aula: Aula) => void; cor?: string | null;
}) {
    const horas = Array.from({ length: 14 }, (_, indice) => indice + 8);
    const minutos = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5));
    const inicioGrade = 480;
    const fimGrade = 1320;
    const corValida = cor && /^#[0-9a-f]{6}$/i.test(cor) ? cor : '#38BDF8';
    return <div className="overflow-x-auto rounded-xl border border-[var(--r4-borda)]">
        <div className="grid" style={{ minWidth: dias.length * 124 + 64, gridTemplateColumns: '64px repeat(' + dias.length + ', minmax(0,1fr))' }}>
            <div aria-hidden="true" />
            {dias.map(dia => <h3 key={dia} className="border-b p-2 text-center text-sm" aria-current={dia === hoje ? 'date' : undefined}>
                {new Date(dia + 'T12:00:00Z').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'UTC' })}
            </h3>)}
            <div>{horas.map(hora => <div className="h-14 border-b px-2 pt-1 text-xs tabular-nums" key={hora}>{String(hora).padStart(2, '0')}:00</div>)}</div>
            {dias.map(dia => <div key={dia} className={'relative border-l ' + (dia === hoje ? 'bg-sky-500/10' : '')}>
                {horas.map(hora => <div className="h-14 border-b opacity-40" key={hora} />)}
                {aulas.filter(a => a.data === dia && a.inicio).map(aula => {
                    const inicio = Math.max(inicioGrade, minutos(aula.inicio));
                    const fim = Math.min(fimGrade, aula.fim ? minutos(aula.fim) : minutos(aula.inicio) + 60);
                    if (fim <= inicio) return null;
                    return <button key={aula.id} type="button" onClick={() => abrir(aula)}
                        className="absolute inset-x-1 overflow-hidden rounded-lg border-l-4 bg-[var(--r4-painel)] p-1.5 text-left text-xs shadow-sm transition-colors duration-200 hover:bg-sky-500/15 focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-sky-400"
                        style={{ top: (inicio - inicioGrade) * 56 / 60, height: (fim - inicio) * 56 / 60, borderLeftColor: corValida }}
                        title={[aula.inicio, aula.fim, aula.materia, aula.professor, aula.unidade].filter(Boolean).join(' · ')}>
                        <strong className="block truncate">{aula.inicio} · {aula.materia}</strong>
                        <span className="block truncate">{aula.professor}</span>
                        <span className="block truncate">{aula.unidade}</span>
                    </button>;
                })}
            </div>)}
        </div>
    </div>;
}
function ContatosAdicionais({ id, contatos, atualizar, pode }: { id: number; contatos: Contato[]; atualizar: () => void; pode: boolean }) {
    const [novo, abrirNovo] = useState(false);
    function campos(contato?: Contato) {
        return <>
            {contato && <input type="hidden" name="contato_id" value={contato.id} />}
            <label>Nome completo<input name="nome" required maxLength={180} defaultValue={contato?.nome} /></label>
            <Campo nome="Parentesco" name="parentesco" valor={contato?.parentesco} />
            <Campo nome="Telefone" name="telefone" tipo="tel" valor={formatarTelefone(contato?.telefone || '')} />
            <Campo nome="E-mail" name="email" tipo="email" valor={contato?.email} />
            <Campo nome="CPF" name="cpf" valor={contato?.cpf} />
            {contato && <label>Observações<textarea name="observacoes" maxLength={1000} defaultValue={contato.observacoes} /></label>}
        </>;
    }
    return <div className={css.painel}>
        <h3>Responsáveis e contatos da ficha</h3>
        <p>Contatos adicionais para a equipe. O acesso ao Portal é gerenciado pelo vínculo principal.</p>
        {contatos.map((item) => <details key={item.id}>
            <summary>{item.nome}{item.parentesco && ' · ' + item.parentesco}</summary>
            <p>{[formatarTelefone(item.telefone),item.email,item.cpf,item.observacoes].filter(Boolean).join(' · ')}</p>
            {pode && <>
                <Formulario acao="contato_extra" id={id} atualizado={atualizar}>{campos(item)}</Formulario>
                <Formulario acao="remover_contato" id={id} atualizado={atualizar} texto="Remover contato">
                    <input type="hidden" name="contato_id" value={item.id} />
                    <label className={css.confirmar}><input name="confirmado" type="checkbox" required /> Confirmar remoção</label>
                </Formulario>
            </>}
        </details>)}
        {pode && <button type="button" className="r4-acao rounded-lg px-3 py-2 transition-all duration-200 active:scale-[0.98]" onClick={() => abrirNovo(true)}>+ Novo responsável</button>}
        {novo && <dialog ref={el => { if (el && !el.open) el.showModal(); }} aria-labelledby="novo-responsavel"
            onCancel={() => abrirNovo(false)}
            className="m-auto max-h-[90dvh] w-[min(92vw,30rem)] rounded-2xl border bg-white p-5 text-slate-900 shadow-xl transition-all duration-300 starting:scale-95 starting:opacity-0 motion-reduce:transition-none backdrop:bg-slate-950/60 [.r4-admin[data-tema=escuro]_&]:bg-[#151E32] [.r4-admin[data-tema=escuro]_&]:text-slate-100">
            <h3 id="novo-responsavel" className="mb-3 font-bold">Novo responsável</h3>
            <Formulario acao="contato_extra" id={id} atualizado={() => { abrirNovo(false); atualizar(); }} texto="Salvar responsável">
                {campos()}
            </Formulario>
            <button type="button" className="mt-3 rounded-lg border px-3 py-2 transition-colors hover:border-sky-500" onClick={() => abrirNovo(false)}>Cancelar</button>
        </dialog>}
    </div>;
}

function ExcluirAluno({ aluno, aoExcluir }: { aluno: Ficha; aoExcluir: () => void }) {
    const [ocupado, setOcupado] = useState(false);
    const [erro, setErro] = useState('');
    async function excluir() {
        if (ocupado || !window.confirm(`Excluir definitivamente a ficha de ${aluno.nome_aluno} do R4 e do Portal? As aulas já registradas ficarão no histórico. Esta ação é irreversível.`)) return;
        setOcupado(true);
        setErro('');
        try {
            await ler('/api/admin/alunos?id=' + aluno.id, { method: 'DELETE' });
            aoExcluir();
        } catch (falha) {
            setErro(falha instanceof Error ? falha.message : 'Não foi possível excluir o aluno.');
        } finally { setOcupado(false); }
    }
    return <div className="mt-4 border-t pt-3">
        <button type="button" disabled={ocupado} onClick={() => void excluir()}
            className="rounded-lg border border-rose-600 px-3 py-2 font-semibold text-rose-600">
            {ocupado ? 'Excluindo…' : 'Excluir aluno definitivamente'}
        </button>
        {erro && <p role="alert">{erro}</p>}
    </div>;
}

type EventoFicha = {
    id: number; criado_em: string; acao: string; responsavel: string;
    categoria: 'Agenda' | 'Aluno'; campos: string[]; aula_id: number | null;
};

const rotulosAgenda: Record<string, string> = {
    unidade_id: 'Unidade', professor_id: 'Professor', aluno_id: 'Aluno', materia: 'Matéria',
    data: 'Data da aula', hora_inicio: 'Início', hora_fim: 'Término', duracao_minutos: 'Duração',
    observacoes: 'Observações', feedback_professor: 'Feedback', status: 'Status', aluno_nome: 'Nome do aluno',
    responsavel_nome: 'Responsável', aluno_telefone: 'Telefone', colegio_nome: 'Colégio', serie: 'Série',
    excluido_em: 'Exclusão da agenda', notificado_whatsapp: 'Notificação por WhatsApp',
};

function HistoricoFicha({ nome, eventos, erro }: { nome: string; eventos?: EventoFicha[]; erro?: string }) {
    const [soPerfil, setSoPerfil] = useState(false);
    const visiveis = eventos?.filter(item => !soPerfil || item.categoria === 'Aluno');
    return <section className="grid gap-3" aria-label="Histórico do aluno">
        <div className={css.painel + ' grid gap-3'}>
            <h2 className="font-bold">Filtros</h2>
            <span className="w-fit rounded-full bg-sky-500/15 px-3 py-1 text-sm font-semibold">{nome}</span>
            <div role="group" aria-label="Eventos exibidos" className="flex w-fit flex-wrap gap-1 rounded-xl border border-[var(--r4-borda)] p-1">
                {[false, true].map(perfil => <button key={String(perfil)} type="button" aria-pressed={soPerfil === perfil}
                    onClick={() => setSoPerfil(perfil)}
                    className={'rounded-lg px-4 py-2 text-sm font-semibold transition-colors duration-200 ease-in-out active:scale-[0.98] ' +
                        (soPerfil === perfil ? 'bg-sky-700 text-white' : 'hover:bg-sky-500/15')}>
                    {perfil ? 'Somente o perfil' : 'Perfil e agendamentos'}
                </button>)}
            </div>
        </div>
        {erro ? <p role="alert">{erro}</p> : !visiveis ? <p role="status">Carregando histórico…</p> :
            visiveis.length === 0 ? <p role="status">Nenhuma alteração registrada para este filtro.</p> :
                visiveis.map(item => <article key={item.categoria + ':' + item.id} className={css.painel + ' grid gap-2'}>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <time dateTime={item.criado_em}>{new Date(item.criado_em).toLocaleString('pt-BR', { timeZone: 'America/Bahia' })}</time>
                        <span className="rounded-full bg-sky-500/15 px-3 py-1 text-xs font-semibold">{item.categoria}</span>
                    </div>
                    <p className="text-sm">Responsável pela ação · {item.responsavel}</p>
                    <strong>{item.acao}{item.aula_id ? ' · Aula #' + item.aula_id : ''}</strong>
                    {item.campos.length > 0 && <p className="text-sm">Campos alterados · {item.campos.map(campo =>
                        (item.categoria === 'Agenda' ? rotulosAgenda[campo] : undefined) ?? campo).join(', ')}</p>}
                </article>)}
    </section>;
}

function Situacao({ aluno, atualizar, pode }: { aluno: Ficha; atualizar: () => void; pode: boolean }) {
    const router = useRouter();
    const [confirmado, setConfirmado] = useState(false);
    const [ocupado, setOcupado] = useState(false);
    const [erro, setErro] = useState('');
    const fechar = () => router.replace(caminho(aluno.id));
    const consulta = useConsulta<{ aulas: number; pendencias: number }>(
        pode && aluno.ativo ? '/api/admin/ficha-aluno?id=' + aluno.id + '&impacto=1' : '', 0);
    const impacto = consulta?.dados;

    async function confirmar(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        if (!pode || !confirmado || ocupado || (aluno.ativo && !impacto)) return;
        setOcupado(true);
        setErro('');
        try {
            await salvar({ acao: 'situacao', id: aluno.id, ativo: String(!aluno.ativo), confirmado: 'on', ...impacto });
            atualizar();
            fechar();
        } catch (falha) {
            setErro(falha instanceof Error ? falha.message : 'Não foi possível alterar a situação.');
        } finally { setOcupado(false); }
    }

    return <dialog ref={el => { if (el && !el.open) el.showModal(); }}
        aria-labelledby="r4-situacao-aluno" onCancel={e => { e.preventDefault(); if (!ocupado) fechar(); }}
        className="m-auto max-h-[90dvh] w-[min(92vw,29rem)] rounded-2xl border border-[var(--r4-borda)] bg-white p-6 text-slate-900 shadow-2xl motion-safe:transition-all motion-safe:duration-150 motion-safe:ease-out motion-safe:starting:scale-95 motion-safe:starting:opacity-0 [.r4-admin[data-tema=escuro]_&]:bg-[#151E32] [.r4-admin[data-tema=escuro]_&]:text-slate-100 backdrop:bg-slate-950/60 backdrop:backdrop-blur-sm">
        <form onSubmit={confirmar} className="grid gap-4">
            <h2 id="r4-situacao-aluno" className="text-lg font-bold">{aluno.ativo ? 'Inativar aluno' : 'Reativar aluno'}</h2>
            <div className="flex items-center gap-3">
                <span className={css.avatar}>{aluno.foto_ficha ?
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={aluno.foto_ficha} alt="" /> : obterIniciais(aluno.nome_aluno)}</span>
                <div><strong>{aluno.nome_aluno}</strong><p className="text-sm">{[aluno.email, formatarTelefone(aluno.telefone)].filter(Boolean).join(' · ')}</p></div>
            </div>
            {aluno.ativo ? <>
                <p className="font-semibold text-rose-600 [.r4-admin[data-tema=escuro]_&]:text-rose-300">O aluno não aparecerá mais na agenda!</p>
                {impacto ? <ul className="list-disc space-y-1 pl-5 text-sm">
                    <li>{impacto.aulas} agendamentos futuros excluídos.</li>
                    <li>{impacto.pendencias} pendências futuras excluídas.</li>
                    <li>Pendências vencidas e não pagas permanecem no fluxo.</li>
                </ul> : pode && <p role="status">{consulta?.erro || 'Calculando o impacto…'}</p>}
                <p className="text-sm">Reativar o aluno não desfaz estas exclusões.</p>
            </> : <p>O aluno volta à lista de ativos e pode receber novos agendamentos.</p>}
            {!pode && <p>Somente administradores podem alterar a situação do aluno.</p>}
            {pode && <label className="flex items-center gap-2"><input type="checkbox" checked={confirmado}
                disabled={ocupado} onChange={e => setConfirmado(e.target.checked)} /> Confirmar</label>}
            {erro && <p role="alert" className="text-sm">{erro}</p>}
            <div className="flex flex-wrap justify-end gap-2">
                <button type="button" disabled={ocupado} onClick={fechar}
                    className="rounded-lg border px-4 py-2 transition-all duration-200 hover:border-sky-500/40 active:scale-[0.98] uppercase">Cancelar</button>
                {pode && <button type="submit" disabled={ocupado || !confirmado || (aluno.ativo && !impacto)}
                    className="r4-acao rounded-lg px-4 py-2 font-semibold transition-all duration-200 active:scale-[0.98] disabled:opacity-50 uppercase hover:brightness-110 hover:shadow-md">
                    {ocupado ? 'Salvando…' : aluno.ativo ? 'Confirmar inativação' : 'Confirmar reativação'}
                </button>}
            </div>
        </form>
    </dialog>;
}

export default function FichaAlunosR4({ contas, atualizarPainel }: { contas: ReactNode; atualizarPainel: () => Promise<void> }) {
    const params = useSearchParams();
    const router = useRouter();
    const id = Number(params.get('aluno')) || 0;
    const layout = useLayoutR4();
    const secao = secoes.find((item) => item.id === params.get('secao'))?.id;
    const [revisao, setRevisao] = useState(0);
    const [modo, setModo] = useState('alunos');
    const base = useConsulta<Base>('/api/admin/ficha-aluno', revisao);
    const dados = useConsulta<{ aluno: Ficha; podeEditarControle: boolean; contatos: Contato[]; unidades: { id: number; nome: string }[]; historico: EventoFicha[] }>(id ? '/api/admin/ficha-aluno?id=' + id + (secao === 'contatos' ? '&contatos=1' : secao === 'historico' ? '&historico=1' : '') : '', revisao);
    const alunos = base?.dados?.alunos || [];
    const aluno = dados?.dados?.aluno;
    const atualizar = () => { setRevisao((r) => r + 1); void atualizarPainel(); };
    const erro = base?.erro || dados?.erro;
    const aposExcluir = () => { router.replace(caminho()); setModo('alunos'); atualizar(); };
    if (base?.erro && !id) return <div className={css.ficha}><p role="alert">{base.erro} <button type="button" onClick={atualizar}>Atualizar</button></p>{contas}</div>;
    return <div className={css.ficha}>
        {id > 0 ? <>
            <nav className={css.acoes} aria-label="Localização">
                <Link href={caminho()} onClick={() => setModo('alunos')}><ArrowLeft size={15} /> Alunos</Link>
                {aluno && <Link href={caminho(id)}>{aluno.nome_aluno}</Link>}
                {secao && <span>{secoes.find((s) => s.id === secao)?.nome}</span>}
            </nav>
            {erro ? <p role="alert">{erro} <button onClick={atualizar}>Atualizar</button></p> : !aluno ? <p role="status">Carregando ficha…</p> : <>
                <header style={{ borderTop: "4px solid " + (/^#[0-9a-f]{6}$/i.test(aluno.cor_agenda || "") ? aluno.cor_agenda : "#38BDF8") }} className={css.cabecalho} {...layout?.item("ficha_cabecalho", "ficha", "Cabeçalho da ficha")}>
                    <span className={css.avatar}>{aluno.foto_ficha ?
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={aluno.foto_ficha} alt="" /> : obterIniciais(aluno.nome_aluno)}</span>
                    <div><h2>{aluno.nome_aluno}</h2>{!aluno.ativo && <span className="inline-flex rounded-full bg-slate-500/20 px-3 py-1 text-xs font-semibold">Inativo</span>}<p>{[aluno.serie, aluno.colegio_nome].filter(Boolean).join(' · ') || 'Dados escolares pendentes'}</p><p>{aluno.nascimento && formatarDataBR(aluno.nascimento)} · Aulas</p>{aluno.cadastro && <small>Na R4 desde {formatarDataBR(aluno.cadastro.slice(0,10))}</small>}</div>
                    <div className={css.contato}><small>Responsável principal</small><strong>{aluno.responsavel_nome || 'Sem responsável'}</strong><p>{formatarTelefone(aluno.telefone)}</p><p>{aluno.email}</p><small>{aluno.responsavel_id && aluno.tem_pin ? 'Portal ativo' : 'Sem acesso ao portal'}</small></div>
                </header>
                {!secao && <div className={css.atalhos}>{secoes.map(({ id: destino, nome, descricao, Icone }) => <Link key={destino} href={caminho(id,destino)} className="transition-all duration-200 hover:-translate-y-0.5 hover:border-sky-500/40 hover:shadow-md active:scale-[0.98]" {...layout?.item("ficha_aba_" + destino, "ficha_abas", nome)}>
                    <Icone size={20} /><strong>{destino === "situacao" ? (aluno.ativo ? "Inativar" : "Reativar") : <TextoLayoutR4 id={"ficha_aba_" + destino} campo="titulo" texto={nome} />}</strong><small>{descricao}</small>
                </Link>)}</div>}
                {secao === 'perfil' && <section className={css.painel} {...layout?.item("secao_perfil", "ficha", "Perfil do aluno")}>
                    <h2><TextoLayoutR4 id="secao_perfil" campo="titulo" texto="Perfil do aluno" /></h2>
                    <Formulario voltar={caminho(id)} acao="perfil" id={id} atualizado={atualizar} texto={base?.dados?.podeEditar ? 'SALVAR' : ''}>
                        {base?.dados?.podeEditar && <label>Foto<input type="file" name="foto" accept="image/jpeg,image/png,image/webp" /></label>}
                        <DadosEscolares aluno={aluno} bloqueado={!base?.dados?.podeEditar} />
                        <label>Unidade preferencial<select name="unidade_preferencial_id" defaultValue={aluno.unidade_preferencial_id ?? ''} disabled={!base?.dados?.podeEditar}>
                            <option value="">Sem preferência</option>
                            {dados?.dados?.unidades.map(u => <option key={u.id} value={u.id}>{u.nome}</option>)}
                        </select><small>A preferência permite agendar normalmente em outras unidades.</small></label>
                        <Campo nome="Nascimento" name="nascimento" valor={aluno.nascimento} tipo="date" bloqueado={!base?.dados?.podeEditar} />
                        <label>Sexo<select name="sexo" defaultValue={aluno.sexo} disabled={!base?.dados?.podeEditar}><option value="">Não informado</option><option>Feminino</option><option>Masculino</option><option>Outro</option></select></label>
                        <Campo nome="CPF" name="cpf" valor={aluno.cpf} bloqueado={!base?.dados?.podeEditar} />
                    </Formulario>
                </section>}
                {secao === 'contatos' && <section className={css.painel} {...layout?.item("secao_contatos", "ficha", "Contatos")}>
                    <h2><TextoLayoutR4 id="secao_contatos" campo="titulo" texto="Responsável" /></h2>
                    <Formulario voltar={caminho(id)} acao="contatos" id={id} atualizado={atualizar} texto={base?.dados?.podeEditar ? 'SALVAR' : ''}>
                        <Campo nome="E-mail de contato" name="email" valor={aluno.email} tipo="email" bloqueado={!base?.dados?.podeEditar} />
                        <label>Endereço<textarea name="endereco" defaultValue={aluno.endereco} maxLength={1000} disabled={!base?.dados?.podeEditar} /></label>
                        <h3>Responsável principal</h3><Campo nome="CPF do responsável" name="responsavel_cpf" valor={aluno.responsavel_cpf} bloqueado={!base?.dados?.podeEditar} /><Campo nome="Parentesco" name="responsavel_parentesco" valor={aluno.responsavel_parentesco} bloqueado={!base?.dados?.podeEditar} />
                        <Campo nome="Nome do responsável" name="responsavel_nome" valor={aluno.responsavel_nome} bloqueado={Boolean(aluno.responsavel_id) || !base?.dados?.podeEditar} />
                        <Campo nome="WhatsApp do responsável" name="telefone" tipo="tel" valor={formatarTelefone(aluno.telefone)} bloqueado={Boolean(aluno.responsavel_id) || !base?.dados?.podeEditar} />
                    </Formulario>
                    {aluno.responsavel_id && <Link href={caminho()} onClick={() => setModo('portal')}>Gerenciar conta e PIN no Portal</Link>}
                    {!aluno.responsavel_id && base?.dados?.podeAdministrar && <details>
                        <summary>Vincular responsável ao Portal</summary>
                        <Formulario acao="vincular" id={id} atualizado={atualizar} texto="Vincular responsável">
                            <Campo nome="WhatsApp da conta" name="telefone" valor={formatarTelefone(aluno.telefone)} tipo="tel" />
                            <label className={css.confirmar}><input required name="confirmado" type="checkbox" /> Confirmei o WhatsApp e que o responsável pode acessar este aluno</label>
                        </Formulario>
                    </details>}
                    {base?.dados?.podeEditar && <ExcluirAluno aluno={aluno} aoExcluir={aposExcluir} />}
                    <div className={css.painel}><strong>Responsável principal</strong><p>{aluno.responsavel_nome || "Sem responsável"}</p><small>{[aluno.responsavel_parentesco, formatarTelefone(aluno.telefone), aluno.email].filter(Boolean).join(" · ")}</small></div><ContatosAdicionais id={id} contatos={dados?.dados?.contatos || []} atualizar={atualizar} pode={Boolean(base?.dados?.podeEditar)} />
                </section>}
                {secao === 'historico' && <HistoricoFicha key={aluno.id} nome={aluno.nome_aluno}
                    eventos={dados?.dados?.historico} erro={dados?.erro} />}
                {secao === 'situacao' && <section {...layout?.item("secao_situacao", "ficha", "Situação")}>
                    <Situacao key={aluno.id + ":" + aluno.ativo} aluno={aluno} atualizar={atualizar} pode={Boolean(base?.dados?.podeAdministrar)} />
                    {base?.dados?.podeEditar && <ExcluirAluno aluno={aluno} aoExcluir={aposExcluir} />}
                </section>}
                {(secao === 'calendario' || secao === 'controle') && <section
                    {...layout?.item("secao_" + secao, "ficha", secao === 'calendario' ? "Calendário" : "Controle")}><Calendario key={id + secao} id={id} controle={secao === 'controle'} ficha={aluno}
                    podeEditarControle={Boolean(dados?.dados?.podeEditarControle)} /></section>}
            </>}
        </> : <>
            <ListaAlunosR4 alunos={alunos} modo={modo} setModo={setModo} podeCriar={Boolean(base?.dados?.podeCriar)}
                carregando={!base} revisao={revisao} />
            {modo === 'portal' ? <section {...layout?.item("contas_portal", "listagem", "Contas do Portal")}>{contas}</section> :
                modo === 'novo' ? <dialog ref={dialogo => { if (dialogo && !dialogo.open) dialogo.showModal(); }}
                    aria-labelledby="r4-novo-aluno" onCancel={() => setModo('alunos')}
                    className="m-auto w-[min(92vw,28rem)] rounded-2xl border border-[var(--r4-borda)] bg-white p-5 text-slate-900 shadow-xl transition-all duration-300 starting:scale-95 starting:opacity-0 motion-reduce:transition-none [.r4-admin[data-tema=escuro]_&]:bg-[#151E32] [.r4-admin[data-tema=escuro]_&]:text-slate-100 backdrop:bg-slate-950/55 backdrop:backdrop-blur-sm">
                    <section className={css.painel}>
                        <h2 id="r4-novo-aluno">Novo aluno</h2>
                        <Formulario acao="criar" texto="SALVAR" atualizado={(novo) => {
                            atualizar(); setModo('alunos'); if (novo) router.push(caminho(novo));
                        }}>
                            <Campo nome="Nome completo" name="nome_aluno" />
                            <p>Após salvar você pode completar os dados necessários para o cadastro desse aluno.</p>
                        </Formulario>
                        <button type="button" onClick={() => setModo('alunos')} className="mt-3 rounded-lg px-3 py-2 transition hover:bg-sky-500/10 active:scale-[0.98] uppercase">Cancelar</button>
                    </section>
                </dialog> : null}
        </>}
    </div>;
}









