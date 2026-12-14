'use client';

import ModuleLoadingState, { InlineLoadingState } from '@/components/ui/ModuleLoadingState';
import type { SaldoPacote } from '@/lib/pacotesSaldo';
import { PilulaSaldoPacote } from './SaldoPacoteR4';
import { corAgendaAluno } from '@/lib/cor-agenda-aluno';
import { useLayoutR4 } from './EditorLayoutR4';
import { TextoLayoutR4 } from './ConteudoLayoutR4';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import Link from 'next/link';
import { Building2, Cake, CalendarDays, Download, GraduationCap, KeyRound, Phone, Search, UserRound } from 'lucide-react';
import { formatarTelefone } from '@/lib/cliente-helpers';
import { formatarDataBR, obterIniciais } from './types';
import css from './ListaAlunosR4.module.css';

export function idadeExibida(nascimento: string, hoje: string) {
    const ano = Number(hoje.slice(0, 4)) - Number(nascimento.slice(0, 4));
    const idade = ano - Number(hoje.slice(5) < nascimento.slice(5));
    return idade >= 0 && Number.isFinite(idade) ? idade + (idade === 1 ? ' ano' : ' anos') : '';
}

export const hojeLocal = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Bahia' }).format(new Date());

export type Aluno = {
    id: number; nome_aluno: string; colegio_nome: string; serie: string; ativo: boolean; 
    responsavel_id: number | null; responsavel_nome: string; telefone: string; tem_pin: boolean; nascimento: string | null;
    saldoPacote?: SaldoPacote;
    email?: string | null; cor_agenda?: string | null; unidade_nome?: string | null; tem_foto?: boolean;
};

const porPagina = 24;
const quantidade = new Intl.NumberFormat('pt-BR');
const caminho = (id: number) => '/admin/alunos?aluno=' + id;
const nomeLimpo = (nome: string) => nome.replace(/^\s*#\s*/, '').trim() || 'Aluno sem nome';
const normalizar = (texto: string) => texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase();
export function nomeParaExibicao(aluno: Aluno) {
    const partes = nomeLimpo(aluno.nome_aluno).split(/\s+[-–—]\s+/);
    const colegio = normalizar(aluno.colegio_nome || '');
    const serie = normalizar(aluno.serie || '').split(/\s+-\s+/)[0];
    const chaveSerie = (valor: string) => valor.replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
    while (partes.length > 1) {
        const final = normalizar(partes[partes.length - 1]);
        if (final !== colegio && (!serie || chaveSerie(final) !== chaveSerie(serie))) break;
        partes.pop();
    }
    return partes.join(' - ');
}

function portal(a: Aluno) {
    return !a.ativo ? 'Inativo' : a.responsavel_id && a.tem_pin ? 'Portal ativo' : 'Sem acesso ao portal';
}

function exportar(alunos: Aluno[]) {
    const colunas = ['Nome', 'Telefone', 'Responsável', 'Série', 'Colégio', 'Unidade da última aula', 'Portal'];
    const linhas = alunos.map((a) => [nomeLimpo(a.nome_aluno), formatarTelefone(a.telefone), a.responsavel_nome, a.serie,
        a.colegio_nome, a.unidade_nome ?? '', portal(a)]);
    const csv = [colunas, ...linhas].map((linha) => linha.map((valor) => {
        const texto = String(valor ?? '');
        const seguro = /^[\s]*[=+@-]|^[\t\r\n]/.test(texto) ? "'" + texto : texto;
        return '"' + seguro.replaceAll('"', '""') + '"';
    }).join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'alunos-r4.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Dado({ icone, texto, ausente, badge }: { icone: ReactNode; texto: string; ausente?: boolean; badge?: boolean }) {
    return <li data-ausente={ausente}>{icone}<span title={texto} className={badge ? css.badge : undefined}>{texto}</span></li>;
}

function CartaoAluno({ aluno, foto }: { aluno: Aluno; foto?: string }) {
    const [fotoFalhou, setFotoFalhou] = useState('');
    const nome = nomeParaExibicao(aluno);
    const corAgenda = corAgendaAluno(aluno.cor_agenda);
    const nascimento = aluno.nascimento
        ? [formatarDataBR(aluno.nascimento), idadeExibida(aluno.nascimento, hojeLocal())].filter(Boolean).join(' · ')
        : 'Nascimento não cadastrado';
    return <article className={css.card + ' transition-all duration-200 motion-safe:hover:-translate-y-0.5 hover:shadow-md hover:border-sky-500/40'}
        style={{ '--avatar': corAgenda } as CSSProperties}>
        <div className={css.topoCard}>
            <span className={css.avatar} aria-hidden="true">
                {foto && fotoFalhou !== foto ?
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={foto} alt="" onError={() => setFotoFalhou(foto)} /> : obterIniciais(nome)}
            </span>
            <Link className={css.agenda + " relative z-20 transition-all duration-150 ease-out active:scale-[0.98]"} href={caminho(aluno.id) + '&secao=calendario'} title="Ver agenda do aluno"
                aria-label={'Ver agenda do aluno: ' + nome}><CalendarDays size={17} /></Link>
        </div>
        <Link className={css.titulo + ' after:absolute after:inset-0 after:z-10 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-sky-500'} href={caminho(aluno.id)} title={nome}>{nome}</Link>
        <ul className={css.dados}>
            {aluno.colegio_nome && <Dado icone={<Building2 />} texto={aluno.colegio_nome} />}
            {aluno.serie && <Dado icone={<GraduationCap />} texto={aluno.serie} />}
            {aluno.saldoPacote && aluno.saldoPacote.totalPacote > 0 && <li><PilulaSaldoPacote saldo={aluno.saldoPacote} /></li>}
            <Dado icone={<Phone />} texto={formatarTelefone(aluno.telefone) || 'Telefone não cadastrado'} ausente={!aluno.telefone} />
            <Dado icone={<UserRound />} texto={aluno.responsavel_nome || 'Responsável não cadastrado'} ausente={!aluno.responsavel_nome} />
            <Dado icone={<Cake />} texto={nascimento} ausente={!aluno.nascimento} />
        </ul>
        <div className={css.portal}><KeyRound size={12} aria-hidden="true" />{portal(aluno)}</div>
    </article>;
}

export default function ListaAlunosR4({ alunos, modo, setModo, podeCriar, carregando, carregamentoInicial, revisao }: {
    alunos: Aluno[]; modo: string; setModo: (modo: string) => void; podeCriar: boolean;
    carregando: boolean; carregamentoInicial: boolean; revisao: number;
}) {
    const layout = useLayoutR4();
    const [busca, setBusca] = useState('');
    const [colegio, setColegio] = useState('');
    const [serie, setSerie] = useState('');
    const [unidade, setUnidade] = useState('');
    const [inativos, setInativos] = useState(false);
    const [limite, setLimite] = useState(porPagina);
    const sentinela = useRef<HTMLDivElement>(null);
    const [fotos, setFotos] = useState<{ chave: string; dados: Record<number,string> }>();
    const opcoes = (campo: 'colegio_nome' | 'serie' | 'unidade_nome') => [...new Set(alunos.flatMap((a) => {
        const valor = a[campo];
        return valor ? [valor] : [];
    }))].sort((a,b) => a.localeCompare(b, 'pt-BR', { numeric: true }));
    const termo = normalizar(busca);
    const digitos = busca.replace(/\D/g, '');
    const resultado = alunos.filter((a) => (inativos || a.ativo) && (!colegio || a.colegio_nome === colegio) &&
        (!serie || a.serie === serie) && (!unidade || a.unidade_nome === unidade) &&
        (normalizar([a.nome_aluno,a.responsavel_nome,a.telefone,a.colegio_nome,a.serie,a.unidade_nome].join(' ')).includes(termo) ||
            (digitos.length >= 4 && a.telefone.replace(/\D/g,'').includes(digitos))));
    resultado.sort((a, b) => nomeLimpo(a.nome_aluno).localeCompare(nomeLimpo(b.nome_aluno), 'pt-BR', { sensitivity: 'base' }) || a.id - b.id);
    const visiveis = resultado.slice(0, limite);
    useEffect(() => {
        const alvo = sentinela.current;
        if (!alvo || typeof IntersectionObserver === 'undefined') return;
        const observer = new IntersectionObserver(([entrada]) => {
            if (entrada.isIntersecting) setLimite(atual => Math.min(atual + porPagina, resultado.length));
        }, { rootMargin: '220px' });
        observer.observe(alvo);
        return () => observer.disconnect();
    }, [limite, resultado.length, modo]);
    const idsFotos = modo === 'alunos' ? visiveis.filter((a) => a.tem_foto).map((a) => a.id).join(',') : '';
    const chaveFotos = idsFotos + ':' + revisao;

    useEffect(() => {
        if (!idsFotos) return;
        const pedido = new AbortController();
        const ids = idsFotos.split(',');
        void (async () => {
            const dados: Record<number, string> = {};
            for (let i = 0; i < ids.length && !pedido.signal.aborted; i += 24) {
                const res = await fetch('/api/admin/ficha-aluno?fotos=' + ids.slice(i, i + 24).join(','),
                    { cache: 'no-store', signal: pedido.signal });
                if (res.ok) Object.assign(dados, (await res.json()).fotos);
            }
            if (!pedido.signal.aborted) setFotos({ chave: chaveFotos, dados });
        })().catch(() => {});
        return () => pedido.abort();
    }, [idsFotos, chaveFotos]);

    const ferramentasLayout = layout?.item("lista_ferramentas", "listagem", "Barra de ferramentas");
    return <>
        <div className={css.toolbar} {...ferramentasLayout} role="group" aria-label="Ferramentas de alunos">
            <nav className={css.segmentado} aria-label="Cadastros">
                <button type="button" {...layout?.item("aba_alunos", "abas_cadastro", "Alunos")} aria-pressed={modo !== 'portal'} onClick={() => setModo('alunos')}>
                    <TextoLayoutR4 id="aba_alunos" campo="titulo" texto="Alunos" />
                </button>
                <button type="button" {...layout?.item("aba_contas", "abas_cadastro", "Contas do Portal")} aria-pressed={modo === 'portal'} onClick={() => setModo('portal')}>
                    <TextoLayoutR4 id="aba_contas" campo="titulo" texto="Contas do Portal" />
                </button>
            </nav>
            {modo === 'alunos' && <div className={css.filtros}>
                <label className={css.busca}><Search size={16} aria-hidden="true" />
                    <input type="search" aria-label="Buscar alunos" placeholder="Aluno, responsável ou WhatsApp" value={busca}
                        onChange={(e) => { setBusca(e.target.value); setLimite(porPagina); }} />
                </label>
                {([
                    ['Unidade', 'unidade_nome', unidade, setUnidade],
                    ['Colégio', 'colegio_nome', colegio, setColegio],
                    ['Série', 'serie', serie, setSerie],
                ] as const).map(([rotulo, campo, valor, alterar]) => <select key={campo} value={valor} aria-label={'Filtrar por ' + rotulo.toLowerCase()}
                    onChange={(e) => { alterar(e.target.value); setLimite(porPagina); }}>
                    <option value="">{rotulo}</option>{opcoes(campo).map((v) => <option key={v}>{v}</option>)}
                </select>)}
            </div>}
            <div className={css.acoes}>
                {modo === 'alunos' && <>
                    <label className={css.inativos}><input type="checkbox" checked={inativos}
                        onChange={(e) => { setInativos(e.target.checked); setLimite(porPagina); }} /> Exibir inativos</label>
                    <button type="button" className={css.icone} aria-label="Exportar alunos filtrados" title="Exportar alunos filtrados"
                        disabled={!resultado.length} onClick={() => exportar(resultado)}><Download size={16} /></button>
                </>}
                {podeCriar && <button type="button" className="inline-flex items-center justify-center whitespace-nowrap rounded-full bg-sky-700 px-5 py-2 text-sm font-medium text-white transition-colors duration-200 hover:bg-sky-800 motion-safe:active:scale-[0.98] [.r4-admin[data-tema=escuro]_&]:bg-[#38BDF8] [.r4-admin[data-tema=escuro]_&]:text-[#0B0F19]" onClick={() => setModo('novo')}>
                    Novo aluno
                </button>}
            </div>
        </div>
        {modo === 'alunos' && (carregando ? <div style={{ order: ferramentasLayout?.style.order }}>{carregamentoInicial ? <ModuleLoadingState title="Carregando alunos..." />
            : <InlineLoadingState title="Atualizando alunos…" />}</div> : <>
            <p className={css.contagem} aria-live="polite">{quantidade.format(resultado.length)} {resultado.length === 1 ? 'aluno' : 'alunos'}</p>
            {!resultado.length && <p className={css.vazio}>Nenhum aluno encontrado.</p>}
            <div {...layout?.item("lista_grade", "listagem", "Grade de alunos")}><div className={css.grade}>{visiveis.map((a) => <CartaoAluno key={a.id} aluno={a}
                foto={fotos?.chave === chaveFotos ? fotos.dados[a.id] : undefined} />)}</div>{modo === 'alunos' && limite < resultado.length && <div ref={sentinela} className="py-3 text-center">
                <button type="button" className="rounded-lg border px-3 py-2 transition-colors hover:border-sky-500"
                    onClick={() => setLimite(atual => atual + porPagina)}>Carregar mais alunos</button>
            </div>}</div>
            
        </>)}
    </>;
}





