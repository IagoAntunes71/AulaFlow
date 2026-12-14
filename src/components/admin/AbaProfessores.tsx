'use client';
import ModuleLoadingState, { InlineLoadingState } from '@/components/ui/ModuleLoadingState';
import { useTituloAbaR4 } from '@/lib/use-titulo-aba-r4';
import { useLayoutR4 } from './EditorLayoutR4';
import { useTextoR4 } from '@/components/TextosInterfaceR4';


import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { materiaAposentada, materiasBase } from '@/lib/materia-aula';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { obterMetaStatusR4 } from '@/lib/agenda-status-r4';
import css from './AbaProfessores.module.css';
import {
    ArrowLeft,
    ArrowRight, ArrowUpRight, Calendar, Globe, Pencil, User, UserX, Wallet,
    Check, IdCard, Mail, Phone,
    Plus,
    Search,
    Sun,
    X,
} from 'lucide-react';
import {
    formatarTelefone,
    MapaMateriasSeries,
    SERIES_ENSINO_MEDIO,
    SERIES_ESCOLARES,
    SERIES_FUNDAMENTAL_1,
    SERIES_FUNDAMENTAL_2,
    SERIES_FUNDAMENTAL_COMPLETO,
    resumirSeriesCurto,
} from '@/lib/cliente-helpers';
import { gerarTodosSlotsProfessor } from '@/lib/horarios-reforco';
import { formatarDataBR, obterIniciais, type AgendamentoAdmin, type ProfessorAdmin, type TemaClasses, type UnidadeAdmin } from './types';

function extrairListaMaterias(texto: string): string[] {
    return Array.from(
        new Set(
            texto
                .split(',')
                .map((m) => m.trim())
                .filter(Boolean)
        )
    );
}

interface ProfessorAgrupadoLista extends ProfessorAdmin {
    unidades_ids: number[];
    unidades_nomes: string[];
}

function SeletorSeriesPorMateria({
                                     materiasTexto,
                                     mapaAtual,
                                     onChangeMapa,
                                     escuro,
                                 }: {
    materiasTexto: string;
    mapaAtual: MapaMateriasSeries;
    onChangeMapa: (novo: MapaMateriasSeries) => void;
    escuro: boolean;
}) {
    const textoR4 = useTextoR4();
    const listaMaterias = extrairListaMaterias(materiasTexto).filter((materia) => !materiaAposentada(materia));
    if (listaMaterias.length === 0) return null;

    function obterSeriesMateria(materia: string): string[] {
        const chave = Object.keys(mapaAtual).find(
            (k) => k.trim().toLowerCase() === materia.toLowerCase()
        );
        return chave && Array.isArray(mapaAtual[chave]) ? mapaAtual[chave] : [];
    }

    function definirSeriesMateria(materia: string, novasSeries: string[]) {
        const proximo: MapaMateriasSeries = {};
        for (const [k, v] of Object.entries(mapaAtual)) {
            if (k.trim().toLowerCase() !== materia.toLowerCase() && v.length > 0) {
                proximo[k] = v;
            }
        }
        if (novasSeries.length > 0) {
            proximo[materia] = novasSeries;
        }
        onChangeMapa(proximo);
    }

    function alternarSerie(materia: string, serie: string) {
        const atuais = obterSeriesMateria(materia);
        const existe = atuais.includes(serie);
        const atualizadas = existe
            ? atuais.filter((s) => s !== serie)
            : SERIES_ESCOLARES.filter((s) => atuais.includes(s) || s === serie);
        definirSeriesMateria(materia, atualizadas);
    }

    return (
        <div
            className={`border rounded-xl p-3.5 space-y-3 ${
                escuro
                    ? 'bg-[#151E32] border-[#334155]'
                    : 'bg-slate-50 border-slate-200/80'
            }`}
        >
            <div>
                <p className={css.acento + ' text-xs font-bold'}>{textoR4("Séries permitidas por matéria")}</p>
                <p
                    className={`text-[11px] ${
                        escuro ? 'text-slate-400' : 'text-slate-500'
                    }`}
                >{textoR4("Deixe em") + ' '}<strong>{textoR4("Todas as séries")}</strong>{' ' + textoR4("ou clique nas séries específicas para restringir o agendamento dos pais.")}</p>
            </div>

            <div className="space-y-3">
                {listaMaterias.map((mat) => {
                    const selecionadas = obterSeriesMateria(mat);
                    const todasAtivas = selecionadas.length === 0;

                    return (
                        <div
                            key={mat}
                            className={`border rounded-xl p-3 space-y-2.5 ${
                                escuro
                                    ? 'bg-[#151E32] border-[#334155]'
                                    : 'bg-white border-slate-200'
                            }`}
                        >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span
                                    className={`text-xs font-bold ${
                                        escuro ? 'text-slate-100' : 'text-slate-900'
                                    }`}
                                >
                                    {mat}
                                </span>
                                <span className={css.acento + ' text-[11px] font-semibold'}>
                                    {resumirSeriesCurto(selecionadas)}
                                </span>
                            </div>

                            <div className="flex flex-wrap gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => definirSeriesMateria(mat, [])}
                                    className={`px-2 py-1 rounded-lg text-[10px] font-semibold border cursor-pointer ${
                                        todasAtivas
                                            ? 'bg-[#0E7C86] border-[#1496A1] text-white'
                                            : escuro
                                                ? 'bg-[#151E32] border-[#334155] text-slate-400'
                                                : 'bg-slate-100 border-slate-200 text-slate-600'
                                    }`}
                                >{textoR4("Todas as séries")}</button>
                                <button
                                    type="button"
                                    onClick={() =>
                                        definirSeriesMateria(mat, SERIES_FUNDAMENTAL_1)
                                    }
                                    className={`px-2 py-1 rounded-lg text-[10px] font-semibold border cursor-pointer ${
                                        escuro
                                            ? 'bg-[#151E32] border-[#334155] text-slate-300 hover:border-[#0E7C86]'
                                            : 'bg-slate-100 border-slate-200 text-slate-700 hover:border-[#0E7C86]'
                                    }`}
                                >{textoR4("Fund. I (1º-5º)")}</button>
                                <button
                                    type="button"
                                    onClick={() =>
                                        definirSeriesMateria(mat, SERIES_FUNDAMENTAL_2)
                                    }
                                    className={`px-2 py-1 rounded-lg text-[10px] font-semibold border cursor-pointer ${
                                        escuro
                                            ? 'bg-[#151E32] border-[#334155] text-slate-300 hover:border-[#0E7C86]'
                                            : 'bg-slate-100 border-slate-200 text-slate-700 hover:border-[#0E7C86]'
                                    }`}
                                >{textoR4("Fund. II (6º-9º)")}</button>
                                <button
                                    type="button"
                                    onClick={() =>
                                        definirSeriesMateria(mat, SERIES_FUNDAMENTAL_COMPLETO)
                                    }
                                    className={`px-2 py-1 rounded-lg text-[10px] font-semibold border cursor-pointer ${
                                        escuro
                                            ? 'bg-[#151E32] border-[#334155] text-slate-300 hover:border-[#0E7C86]'
                                            : 'bg-slate-100 border-slate-200 text-slate-700 hover:border-[#0E7C86]'
                                    }`}
                                >{textoR4("Fundamental (1º-9º)")}</button>
                                <button
                                    type="button"
                                    onClick={() =>
                                        definirSeriesMateria(mat, SERIES_ENSINO_MEDIO)
                                    }
                                    className={`px-2 py-1 rounded-lg text-[10px] font-semibold border cursor-pointer ${
                                        escuro
                                            ? 'bg-[#151E32] border-[#334155] text-slate-300 hover:border-[#0E7C86]'
                                            : 'bg-slate-100 border-slate-200 text-slate-700 hover:border-[#0E7C86]'
                                    }`}
                                >{textoR4("Médio + ENEM")}</button>
                            </div>

                            <div className="flex flex-wrap gap-1">
                                {SERIES_ESCOLARES.map((serie) => {
                                    const marcada = selecionadas.includes(serie);
                                    const rotuloCurto = serie
                                        .replace(' - Ensino Fundamental', ' Fund.')
                                        .replace(' - Ensino Médio', ' Médio')
                                        .replace('Pré-Vestibular / ENEM', 'ENEM')
                                        .replace('Outra Série / Curso', 'Outros');

                                    return (
                                        <button
                                            key={serie}
                                            type="button"
                                            onClick={() => alternarSerie(mat, serie)}
                                            className={`px-2 py-0.5 rounded-md text-[10px] font-medium border transition cursor-pointer ${
                                                marcada
                                                    ? css.selecionada
                                                    : escuro
                                                        ? 'bg-[#151E32] border-[#334155] text-slate-400 hover:text-slate-200'
                                                        : 'bg-slate-50 border-slate-200 text-slate-500 hover:text-slate-800'
                                            }`}
                                        >
                                            {rotuloCurto}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

const modalidades = ['100', '100 X', '50', '50 X'] as const;
type Modalidade = typeof modalidades[number];
const valoresPadrao: Record<Modalidade, number> = { '100': 6000, '100 X': 4000, '50': 3000, '50 X': 2000 };
const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
type PerfilFicha = { email_contato?: string; telefone?: string; email?: string; cpf?: string; nascimento?: string; endereco?: string; foto?: string };
type Ficha = {
    perfil: PerfilFicha; repasses: Record<string, Partial<Record<Modalidade, number>>>;
    portal: number[] | null; futuras: number; email?: string; telefone?: string;
    cpf?: string; data_nascimento?: string; foto_url?: string; acesso?: boolean;
};
const superficie = css.superficie + ' p-5';
const interacao = ' ' + css.interativa + ' motion-safe:transition motion-safe:duration-200 motion-safe:active:scale-[0.98]';
const linhaPerfil = css.divisoria + ' grid items-center gap-2 border-b pb-3 text-sm sm:grid-cols-[10rem_minmax(0,1fr)]';
const rotuloData = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full', timeZone: 'America/Bahia' });
function formatarCpf(valor: string) {
    return valor.replace(/\D/g, '').slice(0, 11).replace(/^(\d{3})(\d)/, '$1.$2')
        .replace(/^(\d{3}\.\d{3})(\d)/, '$1.$2').replace(/(\.\d{3})(\d)/, '$1-$2');
}
function ContatosProfessor({ telefone, email, cpf }: Pick<ProfessorAdmin, 'telefone' | 'email' | 'cpf'>) {
    const linhas = [
        { Icone: Phone, valor: formatarTelefone(telefone ?? ''), vazio: 'Telefone não cadastrado' },
        { Icone: Mail, valor: email?.trim(), vazio: 'E-mail não cadastrado' },
        { Icone: IdCard, valor: formatarCpf(cpf ?? ''), vazio: 'CPF não cadastrado' },
    ];
    return <ul className={css.contatos}>
        {linhas.map(({ Icone, valor, vazio }) => <li key={vazio}>
            <Icone aria-hidden="true" size={14} />
            <span className={css.linha} title={valor || undefined}>{valor || vazio}</span>
        </li>)}
    </ul>;
}

function AvatarFicha({ nome, foto }: { nome: string; foto?: string | null }) {
    return <span className={css.avatar + ' !h-16 !w-16 shrink-0 overflow-hidden'}>
        {foto ? <img src={foto} alt="" className="h-full w-full object-cover" /> : obterIniciais(nome)}
    </span>;
}

type Rascunho = {
    nome: string;
    unidades_ids: number[];
    portal_ids?: number[];
    perfil?: PerfilFicha;
    materias: string;
    materias_series: MapaMateriasSeries;
    manha_ativo: boolean;
    manha_inicio: string;
    manha_fim: string;
    hora_inicio: string;
    hora_fim: string;
};

const rota = '/admin/professores';
const chaveProfessor = (p: ProfessorAdmin) => p.grupo_professor?.trim() ? 'grupo:' + p.grupo_professor : 'nm:' + p.nome.trim().toLowerCase();

async function gravarProfessor(metodo: 'POST' | 'PATCH', payload: object) {
    const resposta = await fetch('/api/admin/professores', {
        method: metodo, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
    if (!resposta.ok) {
        const dados = await resposta.json().catch(() => null);
        throw new Error(dados?.error || 'Não foi possível salvar o professor.');
    }
}

function FormularioProfessor({ professor, unidades, escuro, aoSalvar, formId, pendente, setPendente, ficha, secao, catalogo = [], somenteUnidades = false }: {
    ficha?: Ficha; secao?: 'perfil' | 'portal'; catalogo?: string[]; somenteUnidades?: boolean;
    professor?: ProfessorAgrupadoLista; unidades: UnidadeAdmin[]; escuro: boolean;
    aoSalvar: (dados: Rascunho) => Promise<void>; formId: string; pendente: boolean; setPendente: (valor: boolean) => void;
}) {
    const t = useTextoR4();
    const [erro, setErro] = useState('');
    const [aba, setAba] = useState(secao === 'portal' || somenteUnidades ? 'Unidades' : 'Perfil');
    const reduz = useReducedMotion();
    const abas = somenteUnidades ? ['Unidades'] : secao === 'portal' ? ['Unidades', 'Matérias', 'Horários'] : ['Perfil', 'Unidades', 'Matérias'];
    const mostrar = (nome: string) => !secao || aba === nome;
    function prepararFoto(arquivo?: File) {
        if (!arquivo) return;
        if (!['image/png', 'image/jpeg', 'image/webp'].includes(arquivo.type) || arquivo.size > 550000) {
            setErro('Escolha uma imagem PNG, JPEG ou WebP de até 550 KB.');
            return;
        }
        const leitor = new FileReader();
        leitor.onload = () => setDados((atual) => ({
            ...atual, perfil: { ...atual.perfil, foto: String(leitor.result) },
        }));
        leitor.onerror = () => setErro('Não foi possível ler a imagem.');
        leitor.readAsDataURL(arquivo);
        setErro('');
    }

    const [dados, setDados] = useState<Rascunho>(() => ({
        nome: professor?.nome ?? '',
        portal_ids: ficha ? ficha.portal ?? [] : undefined,
        perfil: ficha ? { telefone: ficha.telefone ?? '', email: ficha.email ?? '', cpf: ficha.cpf ?? '', nascimento: ficha.data_nascimento ?? '', ...ficha.perfil } : professor ? undefined : { telefone: '' },
        unidades_ids: professor?.unidades_ids ?? (unidades[0] ? [unidades[0].id] : []),
        materias: professor?.materias?.join(', ') ?? '', materias_series: professor?.materias_series ?? {},
        manha_ativo: Boolean(professor?.manha_ativo), manha_inicio: professor?.manha_inicio || '08:00',
        manha_fim: professor?.manha_fim || '11:20', hora_inicio: professor?.hora_inicio || '14:10',
        hora_fim: professor?.hora_fim || '20:50',
    }));
    function mudar<K extends keyof Rascunho>(campo: K, valor: Rascunho[K]) {
        setDados((atual) => ({ ...atual, [campo]: valor }));
    }
    const slots = gerarTodosSlotsProfessor(dados);
    async function salvar(e: FormEvent) {
        e.preventDefault();
        if (pendente) return;
        if (secao !== 'portal' && (!dados.nome.trim() || (!dados.materias.trim() && (!professor || professor.materias.length > 0)) || !dados.unidades_ids.length)) {
            setErro('Preencha nome e matérias e selecione pelo menos uma unidade.');
            return;
        }
        setErro('');
        setPendente(true);
        try {
            await gravarProfessor(professor ? 'PATCH' : 'POST', {
                ...(somenteUnidades ? { acao: 'unidadesMapa', unidades_ids: dados.unidades_ids } :
                    secao === 'portal' ? { ...dados, perfil: undefined, acao: 'configurarPortal' } : { ...dados, portal_ids: undefined }),
                id: professor?.id, unidade_id: dados.unidades_ids[0],
            });
            await aoSalvar(dados);
        } catch (falha) {
            setErro(falha instanceof Error ? falha.message : 'Não foi possível salvar o professor.');
        } finally {
            setPendente(false);
        }
    }
    const input = css.controle + ' w-full rounded-lg px-3 py-2';
    const campo = 'grid gap-1 text-sm';
    const campoTelefone = <input type="tel" inputMode="tel" autoComplete="tel-national" placeholder="(71) 99999-9999"
        className={input} value={formatarTelefone(dados.perfil?.telefone ?? '')}
        onChange={(e) => {
            const telefone = formatarTelefone(e.target.value).replace(/\D/g, '').slice(0, 11);
            mudar('perfil', { ...dados.perfil, telefone });
        }} />;
    return <form id={formId} onSubmit={salvar}>
        {secao && <nav aria-label="Seções de edição" className={css.divisoria + ' mb-5 flex flex-wrap gap-2 border-b'}>
            {abas.map((item) => <button type="button" key={item} aria-pressed={aba === item}
                className={css.acento + ' relative px-3 py-2 text-sm font-semibold'}
                onClick={() => setAba(item)}>{item}
                {aba === item && <motion.span layoutId={reduz ? undefined : 'professor-aba-' + secao}
                    className="absolute inset-x-0 bottom-0 h-0.5 bg-sky-500" />}
            </button>)}
        </nav>}
        <AnimatePresence mode="wait" initial={false}>
        <motion.fieldset key={aba} initial={{ opacity: reduz ? 1 : 0 }} animate={{ opacity: 1 }}
            exit={{ opacity: reduz ? 1 : 0 }} transition={{ duration: reduz ? 0 : 0.16 }}
            disabled={pendente} className="grid gap-4">
            {secao === 'perfil' && mostrar('Perfil') && <div className="grid gap-4">
                <div className="flex flex-wrap items-center gap-3">
                    <AvatarFicha nome={dados.nome} foto={dados.perfil?.foto || ficha?.foto_url} />
                    <label className={campo}>Foto<input type="file" accept="image/png,image/jpeg,image/webp"
                        onChange={(e) => prepararFoto(e.target.files?.[0])} /></label>
                </div>
                <label className={linhaPerfil}>Nome completo<input className={input} required value={dados.nome}
                    onChange={(e) => mudar('nome', e.target.value)} /></label>
                <label className={linhaPerfil}>CPF<input className={input} inputMode="numeric" value={formatarCpf(dados.perfil?.cpf ?? '')}
                    onChange={(e) => mudar('perfil', { ...dados.perfil, cpf: e.target.value })} /></label>
                <label className={linhaPerfil}>Telefone{campoTelefone}</label>
                <label className={linhaPerfil}>E-mail<input type="email" placeholder="professor@exemplo.com" className={input}
                    value={dados.perfil?.email ?? ''} maxLength={254}
                    onChange={(e) => mudar('perfil', { ...dados.perfil, email: e.target.value })} /></label>
                {!ficha?.acesso && <p className={css.secundario + ' text-sm'}>
                    Para liberar um novo acesso ao Portal do Professor, defina a senha em Gerenciar Perfis usando este e-mail.
                </p>}
                <label className={linhaPerfil}>Nascimento<input type="date" className={input} value={dados.perfil?.nascimento ?? ''}
                    onChange={(e) => mudar('perfil', { ...dados.perfil, nascimento: e.target.value })} /></label>
                <label className={linhaPerfil}>Endereço<input className={input} maxLength={500} value={dados.perfil?.endereco ?? ''}
                    onChange={(e) => mudar('perfil', { ...dados.perfil, endereco: e.target.value })} /></label>
            </div>}
            {!secao &&
            <div className="grid gap-3 sm:grid-cols-2">
                <label className={campo}>{t('Nome *')}<input className={input} required value={dados.nome} onChange={(e) => mudar('nome', e.target.value)} /></label>
                <label className={campo}>Telefone{campoTelefone}</label>
            </div>}
            {mostrar('Unidades') && <div className={'grid gap-2 rounded-xl border p-3 ' + css.bloco}>
                <strong className="text-sm">{secao === 'portal' ? 'Unidades no Portal do Aluno' : 'Unidades no Mapa do Dia'}</strong>
                <div className="flex flex-wrap gap-2">{unidades.map((unidade) => {
                    const campoUnidades = secao === 'portal' ? 'portal_ids' : 'unidades_ids';
                    const ids = dados[campoUnidades] ?? [];
                    const marcada = ids.includes(unidade.id);
                    return <button type="button" key={unidade.id} aria-pressed={marcada}
                        className={css.botao + interacao + (marcada ? ' r4-acao' : '')}
                        onClick={() => mudar(campoUnidades, marcada
                            ? ids.filter((id) => id !== unidade.id) : [...ids, unidade.id])}>
                        {marcada && <Check size={14} />}{unidade.nome}
                    </button>;
                })}</div>
            </div>}
            {secao === 'perfil' && mostrar('Matérias') && <div className="flex flex-wrap gap-2">
                {materiasBase([...catalogo, ...extrairListaMaterias(dados.materias)]).sort((a,b) => a.localeCompare(b, 'pt-BR')).map((materia) => {
                    const atuais = materiasBase(extrairListaMaterias(dados.materias));
                    const marcada = atuais.includes(materia);
                    return <button type="button" key={materia} aria-pressed={marcada} className={css.botao + interacao + (marcada ? ' r4-acao' : '')}
                        onClick={() => mudar('materias', (marcada ? atuais.filter((m) => m !== materia) : [...atuais, materia]).join(', '))}>
                        {marcada && <Check size={14} />}{materia}
                    </button>;
                })}
            </div>}
            {!secao && <label className={campo}>{t('Matérias (separadas por vírgula) *')}
                <input className={input} required value={dados.materias} onChange={(e) => mudar('materias', e.target.value)} />
            </label>}
            {mostrar('Matérias') && secao !== 'perfil' && <SeletorSeriesPorMateria materiasTexto={dados.materias} mapaAtual={dados.materias_series}
                onChangeMapa={(mapa) => mudar('materias_series', mapa)} escuro={escuro} />}
            {mostrar('Horários') && <>
            <label className="flex items-center gap-2 text-sm font-semibold">
                <input type="checkbox" checked={dados.manha_ativo} onChange={(e) => mudar('manha_ativo', e.target.checked)} />
                <Sun size={16} />{t('Liberar manhã (turnos de 100 min)')}
            </label>
            <div className="grid grid-cols-2 gap-3">
                {([
                    ['manha_inicio', 'Início Manhã'], ['manha_fim', 'Fim Manhã'],
                    ['hora_inicio', 'Início Tarde'], ['hora_fim', 'Fim Tarde'],
                ] as const).filter(([id]) => !id.startsWith('manha') || dados.manha_ativo).map(([id, rotulo]) =>
                    <label key={id} className={campo}>{t(rotulo)}
                        <input type="time" className={input} value={dados[id]} onChange={(e) => mudar(id, e.target.value)} />
                    </label>)}
            </div>
            {slots.length > 0 && <p className={'rounded-xl border p-3 text-sm ' + css.bloco} aria-live="polite">
                <strong>Turnos ({slots.length})</strong> · {slots.map((slot) => slot.label).join(' • ')}
            </p>}
            </>}
        </motion.fieldset>
        </AnimatePresence>
        {erro && <p role="alert" className={css.erro}>{erro}</p>}
    </form>;
}

function CartaoProfessor({ professor: p, mostrarContatos }: { professor: ProfessorAgrupadoLista; mostrarContatos: boolean }) {
    const materias = (p.materias ?? []).filter((materia) => !materiaAposentada(materia));
    const turno = `Tarde/Noite: ${p.hora_inicio} às ${p.hora_fim} (${gerarTodosSlotsProfessor(p).length} turnos)`;
    return <Link href={rota + '/' + p.id} className={css.card}>
        <div className={css.identidade}>
            <span className={css.avatar} aria-hidden="true">{obterIniciais(p.nome)}</span>
            <div className="min-w-0"><strong className={css.linha} title={p.nome}>{p.nome}</strong>
                <small className={css.linha} title={p.unidades_nomes.join(' · ')}>{p.unidades_nomes.join(' · ')}</small>
            </div>
            <span className={css.status} data-ativo={p.ativo}>{p.ativo ? 'Ativo' : 'Inativo'}</span>
        </div>
        {mostrarContatos && <ContatosProfessor telefone={p.telefone} email={p.email} cpf={p.cpf} />}
        <div className={css.tags}>
            {materias.slice(0, 3).map((materia) => {
                const chave = Object.keys(p.materias_series ?? {}).find((nome) => nome.trim().toLowerCase() === materia.toLowerCase());
                const serie = resumirSeriesCurto(chave ? p.materias_series?.[chave] ?? [] : []);
                return <span key={materia} title={materia + ' · ' + serie}>{materia} · {serie}</span>;
            })}
            {materias.length > 3 && <span>+{materias.length - 3} mais</span>}
            {!materias.length && <small>Sem matérias cadastradas</small>}
        </div>
        <footer className={css.rodape}>
            <small className={css.linha} title={turno}>{turno}</small>
            <span>Abrir perfil <ArrowRight size={14} aria-hidden="true" /></span>
        </footer>
    </Link>;
}

function VinculosProfessor({ registros, agendamentos, unidades }: {
    registros: ProfessorAdmin[]; agendamentos: AgendamentoAdmin[]; unidades: UnidadeAdmin[];
}) {
    const ids = new Set(registros.map((p) => p.id));
    const aulas = agendamentos.filter((aula) => ids.has(aula.professor_id) && !aula.excluido_em);
    return <div className="grid gap-5">
        <section className={css.painel}>
            <h3 className="font-bold">Exibição por unidade</h3>
            <ul className={css.registros}>{registros.map((p) => {
                const unidadeAtiva = unidades.some((u) => u.id === p.unidade_id && u.ativa !== false);
                return <li key={p.id}><strong>{p.unidade_nome}</strong>
                    <span>Portal do Aluno · {p.ativo && unidadeAtiva ? 'Habilitado' : 'Indisponível'}</span>
                    <span>Mapa do Dia · {!p.ativo ? 'Inativo' : unidadeAtiva ? 'Elegível na grade' : 'Unidade inativa'}</span>
                </li>;
            })}</ul>
        </section>
        <section className={css.painel}>
            <h3 className="font-bold">Agendamentos carregados ({aulas.length})</h3>
            <p className={css.secundario + ' text-sm'}>Resumo dos até 250 agendamentos carregados no painel administrativo.</p>
            {aulas.length ? <ul className={css.registros}>{aulas.map((aula) => <li key={aula.id}>
                <strong>{aula.nome_aluno}</strong><span>{aula.materia} · {aula.unidade_nome}</span>
                <span>{formatarDataBR(aula.data)} · {aula.hora_inicio || aula.horario} · {obterMetaStatusR4(aula.status).rotulo}</span>
            </li>)}</ul> : <p className="mt-3 text-sm">Nenhum agendamento vinculado nos dados carregados.</p>}
        </section>
    </div>;
}

export default function AbaProfessores({ unidades, professores, agendamentos, escuro, onRecarregarDadosAction, professorId, somenteUnidades = false, carregando = false, erroCarregamento }: {
    somenteUnidades?: boolean;
    carregando?: boolean;
    erroCarregamento?: string;
    professorId?: number;
    unidades: UnidadeAdmin[]; professores: ProfessorAdmin[]; agendamentos: AgendamentoAdmin[];
    escuro: boolean; classes: TemaClasses; onRecarregarDadosAction: () => Promise<void>;
}) {
    const t = useTextoR4();
    const layout = useLayoutR4();
    const params = useSearchParams();
    const router = useRouter();
    const id = professorId ?? Number(params.get('professor'));
    const vinculos = params.get('secao') === 'vinculos';
    const secao = params.get('secao');
    const [consulta, setConsulta] = useState<{ id: number; ficha?: Ficha; erro?: string }>();
    const [atualizacao, setAtualizacao] = useState(0);
    const [confirmar, setConfirmar] = useState(false);
    const [tarifa, setTarifa] = useState<{ materia: string; modalidade: Modalidade; valor: string }>();
    const [erroTarifa, setErroTarifa] = useState('');
    const modalTarifa = useRef<HTMLDialogElement>(null);
    const reduz = useReducedMotion();
    const ficha = consulta?.id === id ? consulta.ficha : undefined;
    useEffect(() => {
        if (!id) return;
        const controle = new AbortController();
        fetch('/api/admin/professores?id=' + id, { signal: controle.signal })
            .then(async (resposta) => {
                const dados = await resposta.json();
                if (!resposta.ok) throw new Error(dados.error);
                setConsulta({ id, ficha: dados });
            })
            .catch(() => {
                if (!controle.signal.aborted) setConsulta({ id, erro: 'Não foi possível carregar os dados da ficha.' });
            });
        return () => controle.abort();
    }, [id, atualizacao]);
    const modal = useRef<HTMLDialogElement>(null);
    const modalSituacao = useRef<HTMLDialogElement>(null);
    const [erroSituacao, setErroSituacao] = useState('');
    const [novo, setNovo] = useState(false);
    const [pendente, setPendente] = useState(false);
    const [busca, setBusca] = useState('');
    const [unidade, setUnidade] = useState('todas');
    const [status, setStatus] = useState('ativos');
    const [mensagem, setMensagem] = useState<{ erro: boolean; texto: string }>();
    const unidadesAtivas = unidades.filter((u) => u.ativa !== false);
    const grupos = useMemo(() => {
        const mapa = new Map<string, ProfessorAgrupadoLista>();
        for (const p of professores) {
            const chave = chaveProfessor(p);
            const atual = mapa.get(chave);
            if (!atual) {
                mapa.set(chave, { ...p, unidades_ids: [p.unidade_id], unidades_nomes: [p.unidade_nome] });
            } else {
                if (!atual.unidades_ids.includes(p.unidade_id)) {
                    atual.unidades_ids.push(p.unidade_id);
                    atual.unidades_nomes.push(p.unidade_nome);
                }
                atual.ativo ||= p.ativo;
            }
        }
        return [...mapa.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    }, [professores]);
    const termo = busca.trim().toLocaleLowerCase('pt-BR');
    const termoNumerico = /^[\d().+\s-]+$/.test(termo) ? termo.replace(/\D/g, '') : '';
    const filtrados = grupos.filter((p) => (unidade === 'todas' || p.unidades_ids.some((id) => (unidades.find((u) => u.id === id)?.unidade_presencial_id ?? id) === Number(unidade))) &&
        (status === 'todos' || p.ativo === (status === 'ativos')) &&
        ([p.nome, ...(p.materias ?? []), p.email ?? ''].some((valor) => valor.toLocaleLowerCase('pt-BR').includes(termo)) ||
            Boolean(termoNumerico && [p.telefone, p.cpf].some((valor) =>
                (valor ?? '').replace(/\D/g, '').includes(termoNumerico)))));
    const registro = professores.find((p) => p.id === id);
    const professor = registro && grupos.find((p) => chaveProfessor(p) === chaveProfessor(registro));
    useTituloAbaR4(id ? professor?.nome || 'Perfil de professor' : 'Professores');
    const registros = professor ? professores.filter((p) => chaveProfessor(p) === chaveProfessor(professor)) : [];
    const perfil = rota + '/' + id;
    const [versaoForm, setVersaoForm] = useState(0);
    function fecharModal() {
        modal.current?.close();
        setNovo(false);
    }
    async function alternar(p: ProfessorAgrupadoLista) {
        if (pendente) return;
        setPendente(true);
        setErroSituacao('');
        setMensagem(undefined);
        try {
            await gravarProfessor('PATCH', { id: p.id, acao: 'situacaoFicha', ativo: !p.ativo, confirmar });
            setAtualizacao((v) => v + 1);
            modalSituacao.current?.close();
            if (!p.ativo) setStatus('ativos');
            await onRecarregarDadosAction();
        } catch (falha) {
            setErroSituacao(falha instanceof Error ? falha.message : 'Não foi possível atualizar o status.');
        } finally { setPendente(false); }
    }

    async function salvarTarifa(limpar = false) {
        if (!tarifa || pendente) return;
        const texto = tarifa.valor.trim().replace(',', '.');
        if (!limpar && !/^\d+(?:\.\d{1,2})?$/.test(texto)) {
            setErroTarifa('Informe um valor com até duas casas decimais.');
            return;
        }
        setPendente(true);
        setErroTarifa('');
        try {
            await gravarProfessor('PATCH', {
                id, acao: 'valorSessao', materia: tarifa.materia, modalidade: tarifa.modalidade,
                centavos: limpar ? null : Math.round(Number(texto) * 100),
            });
            setAtualizacao((v) => v + 1);
            modalTarifa.current?.close();
            setTarifa(undefined);
        } catch (falha) {
            setErroTarifa(falha instanceof Error ? falha.message : 'Não foi possível salvar o valor.');
        } finally { setPendente(false); }
    }

    if (id) return <div className={css.tema + ' grid gap-4'}>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <nav className="flex flex-wrap items-center gap-2" aria-label="Localização">
                <Link href={rota} className={css.voltar}><ArrowLeft size={16} /> Equipe de Professores</Link>
                {professor && <><span aria-hidden="true">›</span><Link href={perfil} className="hover:underline">{professor.nome}</Link></>}
            </nav>
            <span className={css.secundario}><Calendar size={14} className="mr-2 inline" />{rotuloData.format(new Date())}</span>
        </div>
        {carregando ? <InlineLoadingState title="Carregando professor…" /> : erroCarregamento ? <p role="alert">{erroCarregamento}</p> : !professor ? <p role="status">Professor indisponível.</p> : <>
            <div>
                <header className={superficie + ' flex flex-wrap items-center justify-between gap-5'}
                    {...layout?.item('professor_perfil', 'perfil', 'Cabeçalho do professor')}>
                    <div className="flex min-w-0 items-center gap-4">
                        <AvatarFicha nome={professor.nome} foto={ficha?.perfil.foto || ficha?.foto_url || professor.foto_url} />
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <h1 className="text-xl font-bold">{professor.nome}</h1>
                                <span className={css.status} data-ativo={professor.ativo}>{professor.ativo ? 'Ativo' : 'Inativo'}</span>
                            </div>
                            <p className={css.secundario + ' text-sm'}>{professor.unidades_ids.length} unidade(s) · {materiasBase(professor.materias).length} matéria(s)</p>
                            {!somenteUnidades && <ContatosProfessor telefone={ficha?.telefone ?? professor.telefone}
                                email={ficha?.email ?? ficha?.perfil.email_contato ?? professor.email} cpf={ficha?.perfil.cpf ?? ficha?.cpf ?? professor.cpf} />}
                        </div>
                    </div>
                    <div className={css.divisoria + ' text-sm sm:border-l sm:pl-5'}>
                        <h2 className="font-bold">Portal do Aluno</h2>
                        {ficha && <p className={css.secundario}>{unidadesAtivas.filter((u) => ficha.portal?.includes(u.id)).length} unidade(s) habilitada(s)</p>}
                        <p className={css.secundario}>{ficha ? unidadesAtivas.filter((u) => ficha.portal?.includes(u.id)).map((u) => u.nome).join(' · ') || 'Sem unidades habilitadas' : 'Carregando disponibilidade…'}</p>
                        <p className={css.secundario}>{gerarTodosSlotsProfessor(professor).length} turno(s) · {ficha?.acesso && professor.ativo ? 'Acesso da equipe ativo' : 'Acesso da equipe indisponível'}</p>
                    </div>
                </header>
            </div>
            {consulta?.id === id && consulta.erro && <p role="alert">{consulta.erro} <button type="button" className={css.botao}
                onClick={() => setAtualizacao((v) => v + 1)}>Tentar novamente</button></p>}
            {mensagem && <p role="status">{mensagem.texto}</p>}
            <AnimatePresence mode="wait" initial={false}>
                <motion.div key={secao ?? 'inicio'} initial={{ opacity: reduz ? 1 : 0, y: reduz ? 0 : 5 }}
                    animate={{ opacity: 1, y: 0 }} exit={{ opacity: reduz ? 1 : 0 }} transition={{ duration: reduz ? 0 : 0.2 }}>
                    {!secao && <>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                            {([
                                ['perfil', 'Perfil', 'Dados pessoais, unidades e matérias', User],
                                ['portal', 'Portal do Aluno', 'Unidades, séries e horários no portal', Globe],
                                ['valores', 'Valores', 'Repasse por matéria, duração e grupo', Wallet],
                            ] as const).filter(([chave]) => !somenteUnidades || chave === 'perfil').map(([chave, titulo, texto, Icone]) => <Link key={String(chave)}
                                href={perfil + '?secao=' + String(chave)} className={superficie + interacao + ' grid gap-2'}>
                                <span className={css.acento + ' flex justify-between'}><Icone size={20} /><ArrowUpRight size={16} /></span>
                                <strong>{somenteUnidades ? 'Unidades' : titulo}</strong><span className={css.secundario + ' text-sm'}>{somenteUnidades ? 'Editar unidades no Mapa do Dia' : texto}</span>
                            </Link>)}
                            {!somenteUnidades && <button type="button" disabled={!ficha} className={superficie + interacao + ' grid gap-2 text-left disabled:opacity-60'}
                                onClick={() => { setConfirmar(false); setErroSituacao(''); modalSituacao.current?.showModal(); }}>
                                <span className={css.acento + ' flex justify-between'}><UserX size={20} /><ArrowUpRight size={16} /></span>
                                <strong>{professor.ativo ? 'Inativar' : 'Reativar'}</strong>
                                <span className={css.secundario + ' text-sm'}>Inativar ou reativar professor</span>
                            </button>}
                        </div>
                        <Link href={perfil + '?secao=vinculos'} className={css.voltar + ' mt-4 inline-flex'}>Vínculos e agendamentos <ArrowRight size={14} /></Link>
                    </>}
                    {vinculos && <VinculosProfessor registros={registros} agendamentos={agendamentos} unidades={unidades} />}
                    {(secao === 'perfil' || (!somenteUnidades && secao === 'portal')) && ficha && <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_10rem]">
                        <section className={superficie}>
                            <h2 className="mb-4 text-lg font-bold">{secao === 'perfil' ? 'Editar perfil' : 'Portal do Aluno'}</h2>
                            <FormularioProfessor key={professor.id + ':' + secao + ':' + versaoForm} professor={professor}
                                ficha={ficha} secao={secao} somenteUnidades={somenteUnidades} catalogo={professores.flatMap((p) => p.materias ?? [])}
                                unidades={unidades.filter((u) => u.ativa !== false || (secao !== 'portal' && professor.unidades_ids.includes(u.id)))}
                                escuro={escuro} formId="editar-professor" pendente={pendente} setPendente={setPendente}
                                aoSalvar={async (dados) => {
                                    const ordenados = [...registros].sort((a,b) => a.id - b.id);
                                    const mantidos = new Map<number, number>();
                                    for (const p of ordenados) {
                                        if (dados.unidades_ids.includes(p.unidade_id) && !mantidos.has(p.unidade_id)) mantidos.set(p.unidade_id, p.id);
                                    }
                                    const destino = [...mantidos.values()].includes(id) ? id : mantidos.values().next().value ?? ordenados[0]?.id ?? id;
                                    await onRecarregarDadosAction();
                                    setVersaoForm((v) => v + 1);
                                    setAtualizacao((v) => v + 1);
                                    setMensagem({ erro: false, texto: 'Alterações salvas.' });
                                    router.replace(rota + '/' + destino);
                                }} />
                        </section>
                        <aside className="grid content-start gap-3">
                            <Link href={perfil} className={superficie + interacao + ' grid gap-2'}><ArrowLeft className={css.acento} size={20} /> <strong>VOLTAR</strong></Link>
                            <button type="submit" form="editar-professor" disabled={pendente}
                                className={superficie + interacao + ' grid gap-2 text-left'}><Check className={css.acento} size={20} />
                                <strong>{pendente ? 'SALVANDO…' : 'SALVAR'}</strong></button>
                        </aside>
                    </div>}
                    {(secao === 'perfil' || secao === 'portal' || secao === 'valores') && !ficha && !consulta?.erro &&
                        <InlineLoadingState title="Carregando ficha…" />}
                    {!somenteUnidades && secao === 'valores' && ficha && <section>
                        <div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-bold">Valores por sessão</h2>
                            <Link href={perfil} className={css.botao}>Voltar</Link></div>
                        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                            {materiasBase(professor.materias).flatMap((materia) => modalidades.map((modalidade) => {
                                const personalizado = ficha.repasses[materia.toLowerCase()]?.[modalidade];
                                const valor = personalizado ?? valoresPadrao[modalidade];
                                return <button type="button" key={materia + modalidade} className={superficie + interacao + ' grid gap-3 text-left'}
                                    onClick={() => {
                                        setErroTarifa('');
                                        setTarifa({ materia, modalidade, valor: (valor / 100).toFixed(2).replace('.', ',') });
                                        modalTarifa.current?.showModal();
                                    }}>
                                    <span className="flex items-center justify-between gap-2">
                                        <strong>{materia} {modalidade}</strong>
                                        <span className={css.status} data-ativo="true">Ativo</span>
                                    </span>
                                    <span className={css.bloco + ' flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm'}>
                                        <span className={css.etiqueta + ' rounded-full px-2 py-1'}>Qualquer colégio</span>
                                        <span className="text-right">{moeda.format(valor / 100)} / sessão
                                            <small className={css.secundario + ' block'}>{personalizado == null ? 'Valor padrão' : 'Valor personalizado'}</small>
                                        </span>
                                    </span>
                                </button>;
                            }))}
                        </div>
                    </section>}
                </motion.div>
            </AnimatePresence>
            <dialog ref={modalTarifa} aria-labelledby="titulo-editar-valor" onCancel={(e) => { if (pendente) e.preventDefault(); }}
                onClose={() => setTarifa(undefined)} className={css.modal + ' !max-w-md !overflow-y-auto !rounded-2xl shadow-2xl backdrop:backdrop-blur-sm'}>
                {tarifa && <motion.form className="grid gap-4 p-5" key={tarifa.materia + tarifa.modalidade}
                    initial={{ opacity: reduz ? 1 : 0, scale: reduz ? 1 : 0.96 }} animate={{ opacity: 1, scale: 1 }}
                    onSubmit={(e) => { e.preventDefault(); void salvarTarifa(); }}>
                    <header className="flex items-center gap-2"><Pencil size={18} className={css.acento} />
                        <h2 id="titulo-editar-valor" className="font-bold">Editar valor</h2></header>
                    <p className={css.secundario + ' text-sm'}>{tarifa.materia} {tarifa.modalidade}</p>
                    <label className="grid gap-1 text-sm">Matéria<input readOnly className={css.controle + ' rounded-lg p-2'} value={tarifa.materia + ' ' + tarifa.modalidade} /></label>
                    <label className="grid gap-1 text-sm">Colégio<input readOnly className={css.controle + ' rounded-lg p-2'} value="Qualquer Colégio" /></label>
                    <label className="grid gap-1 text-sm">Valor por sessão (R$)<input inputMode="decimal" required disabled={pendente}
                        className={css.controle + ' rounded-lg p-2'} value={tarifa.valor}
                        onChange={(e) => setTarifa({ ...tarifa, valor: e.target.value })} /></label>
                    {erroTarifa && <p role="alert">{erroTarifa}</p>}
                    <button type="submit" className={css.botao + ' r4-acao'} disabled={pendente}>SALVAR</button>
                    <button type="button" className={css.botao} disabled={pendente} onClick={() => void salvarTarifa(true)}>Limpar valor personalizado</button>
                    <button type="button" className={css.botao} disabled={pendente} onClick={() => modalTarifa.current?.close()}>FECHAR</button>
                </motion.form>}
            </dialog>
            <dialog ref={modalSituacao} aria-labelledby="professor-situacao-titulo" onCancel={(e) => { if (pendente) e.preventDefault(); }}
                className={css.modal + ' !max-w-md !overflow-y-auto !rounded-2xl shadow-2xl backdrop:backdrop-blur-sm motion-safe:transition motion-safe:starting:scale-95 motion-safe:starting:opacity-0'}>
                <div className="grid gap-4 p-5">
                    <header className="flex items-center gap-2"><UserX size={20} className={css.acento} />
                        <h2 id="professor-situacao-titulo" className="flex-1 font-bold">{professor.ativo ? 'Desativar professor' : 'Reativar professor'}</h2>
                        <button type="button" disabled={pendente} aria-label="Fechar" onClick={() => modalSituacao.current?.close()}><X size={20} /></button>
                    </header>
                    <div className="grid justify-items-center gap-2 text-center">
                        <AvatarFicha nome={professor.nome} foto={ficha?.perfil.foto || ficha?.foto_url} />
                        <strong>{professor.nome}</strong><span className={css.secundario + ' text-sm'}>{ficha?.email || professor.unidades_nomes.join(' · ')}</span>
                        {professor.ativo && <p className={css.aviso + ' font-medium'}>
                            O professor irá perder acesso ao sistema, não aparecerá mais na agenda e terá <strong>seus {ficha?.futuras} agendamentos futuros excluídos.</strong>
                        </p>}
                        {professor.ativo && <label className="flex gap-2"><input type="checkbox" checked={confirmar} disabled={pendente}
                            onChange={(e) => setConfirmar(e.target.checked)} /> Confirmar</label>}
                    </div>
                    {erroSituacao && <p role="alert">{erroSituacao}</p>}
                    <button type="button" disabled={pendente || (professor.ativo && !confirmar)} onClick={() => void alternar(professor)}
                        className={css.botao + interacao + (professor.ativo ? ' ' + css.perigo : ' r4-acao')}>
                        {pendente ? 'SALVANDO…' : professor.ativo ? 'CONFIRMAR INATIVAÇÃO' : 'CONFIRMAR REATIVAÇÃO'}
                    </button>
                    <button type="button" className={css.botao + ' r4-acao'} disabled={pendente} onClick={() => modalSituacao.current?.close()}>CANCELAR</button>
                </div>
            </dialog>
        </>}
    </div>;

    const ferramentasLayout = layout?.item("professores_filtros", "listagem_professores", "Filtros e ações");
    return <section className={css.tema + ' grid gap-4'} {...layout?.item('lista', 'colunas', 'Lista de professores')}>
        <header className={css.painel + ' ' + css.toolbar} {...ferramentasLayout}>
            <h2 className="font-bold">{t('Professores Cadastrados')}{!carregando && !erroCarregamento && ` (${filtrados.length})`}</h2>
            <div className={css.filtros}>
                <label className={css.busca}><Search size={16} aria-hidden="true" />
                    <input aria-label={somenteUnidades ? 'Buscar professor ou matéria' : 'Buscar professor, matéria, e-mail, telefone ou CPF'}
                        type="search" placeholder={somenteUnidades ? t('Buscar professor ou matéria...') : 'Buscar professor, matéria, e-mail, telefone ou CPF...'}
                        value={busca} onChange={(e) => setBusca(e.target.value)} /></label>
                <select aria-label="Unidade" value={unidade} onChange={(e) => setUnidade(e.target.value)}>
                    <option value="todas">{t('Todas unidades')}</option>
                    {unidadesAtivas.filter((u) => !u.unidade_presencial_id).map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
                </select>
                <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
                    <option value="todos">Todos</option><option value="ativos">Ativos</option><option value="inativos">Inativos</option>
                </select>
                {!somenteUnidades && <button type="button" className={css.botao + ' r4-acao'} onClick={() => {
                    setNovo(true);
                    modal.current?.showModal();
                }}><Plus size={16} /> Novo Professor</button>}
            </div>
        </header>
        {carregando ? <div style={{ order: ferramentasLayout?.style.order }}>
            <ModuleLoadingState title="Carregando professores..." dark={escuro} />
        </div> : erroCarregamento ? <p role="alert">{erroCarregamento}</p> : filtrados.length ? <div className={css.grade} {...layout?.item("professores_grade", "listagem_professores", "Cards de professores")}>{filtrados.map((p) => <CartaoProfessor key={p.id} professor={p} mostrarContatos={!somenteUnidades} />)}</div> :
            <p className={css.painel} role="status">Nenhum professor encontrado com esses filtros.</p>}
        <dialog ref={modal} className={css.modal} aria-labelledby="novo-professor-titulo"
            onCancel={(e) => { if (pendente) e.preventDefault(); }} onClose={() => setNovo(false)}>
            <div className={css.topoModal}>
                <h2 id="novo-professor-titulo" className="font-bold">Novo Professor</h2>
                <button type="button" className={css.botao} aria-label="Fechar" onClick={fecharModal} disabled={pendente}><X size={17} /></button>
            </div>
            <div className={css.corpoModal}>{novo && <FormularioProfessor unidades={unidadesAtivas} escuro={escuro}
                formId="novo-professor" pendente={pendente} setPendente={setPendente}
                aoSalvar={async () => { await onRecarregarDadosAction(); fecharModal(); }} />}</div>
            <footer className={css.acoesModal}>
                <button type="button" className={css.botao} onClick={fecharModal} disabled={pendente}>Cancelar</button>
                <button type="submit" form="novo-professor" className={css.botao + ' r4-acao'} disabled={pendente}>
                    {pendente ? 'Cadastrando…' : 'Cadastrar Professor'}
                </button>
            </footer>
        </dialog>
    </section>;
}
