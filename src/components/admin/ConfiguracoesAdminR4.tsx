'use client';

import { useEffect, useId, useRef, useState, type Dispatch, type FormEvent, type KeyboardEvent, type ReactNode, type SetStateAction } from 'react';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'motion/react';
import {
    CalendarClock, Check, CircleAlert, Clock3, FileSpreadsheet, GraduationCap, Info, LoaderCircle, Palette,
    RotateCcw, ShieldCheck, SlidersHorizontal, Wallet, X,
} from 'lucide-react';
import { LISTA_STATUS_AULA_R4 } from '@/lib/agenda-status-r4';
import { CORES_STATUS_R4, OPERACAO_PADRAO, PERMISSOES_R4, type OperacaoR4, type PermissaoR4 } from '@/lib/operacao-r4';
import { CORES_MAPA_R4, FUNDOS_STATUS_MAPA_R4, textoSobreCorMapa } from '@/lib/visual-mapa';
import ModuleLoadingState from '@/components/ui/ModuleLoadingState';
import { TextoLayoutR4 } from './ConteudoLayoutR4';
import { useLayoutR4 } from './EditorLayoutR4';
import ExportacaoR4 from './ExportacaoR4';
import css from './ConfiguracoesAdminR4.module.css';

const abas = [
    { id: 'agenda', titulo: 'Agenda & Horários', Icone: CalendarClock },
    { id: 'status', titulo: 'Status & Cores', Icone: Palette },
    { id: 'permissoes', titulo: 'Permissões', Icone: ShieldCheck },
    { id: 'pedagogico', titulo: 'Pedagógico & Alunos', Icone: GraduationCap },
    { id: 'financeiro', titulo: 'Financeiro & Exportação', Icone: Wallet },
] as const;
const perfis = [
    { id: 'atendimento', titulo: 'Atendentes' },
    { id: 'professor', titulo: 'Professores' },
] as const;
const permissoes = Object.entries(PERMISSOES_R4) as [PermissaoR4, string][];
const descricoesPermissoes: Record<PermissaoR4, string> = {
    simultaneos: 'Permite agendar aulas que coincidem no horário.',
    agenda: 'Libera a criação e a edição de agendamentos.',
    editarAlunos: 'Autoriza alterações na ficha do aluno.',
    todosAlunos: 'Libera a consulta a todos os alunos cadastrados.',
    outrasAgendas: 'Mostra as agendas de outros professores.',
    condutas: 'Autoriza o registro de orientações pedagógicas na ficha do aluno.',
    anexos: 'Permite incluir arquivos nas aulas.',
    fluxoCaixa: 'Libera a consulta e a edição de lançamentos e faturas.',
    feedbackRealiza: 'Marca a aula como realizada quando o professor registra o feedback.',
};
const horas = Array.from({ length: 24 }, (_, hora) => hora);
const intervalos = [10, 15, 20, 30, 60];
const mola = { type: 'spring', stiffness: 420, damping: 34 } as const;

type Aba = (typeof abas)[number]['id'];
type Perfil = (typeof perfis)[number]['id'];
type Aviso = { texto: string; falha?: boolean };

function Cartao({ id, titulo, descricao, children }: { id: string; titulo: string; descricao?: string; children: ReactNode }) {
    const layout = useLayoutR4();
    return <section className={css.cartao} {...layout?.item(id, 'configuracoes', titulo)}>
        <div className={css.cabecalhoCartao}>
            <h2><TextoLayoutR4 id={id} campo="titulo" texto={titulo} /></h2>
            {descricao && <p>{descricao}</p>}
        </div>
        {children}
    </section>;
}

function Switch({ ativo, mudar, rotulo, descricao, disabled }: {
    ativo: boolean; mudar: () => void; rotulo: string; descricao?: string; disabled?: boolean;
}) {
    const reduzir = useReducedMotion();
    return <motion.button type="button" role="switch" aria-checked={ativo} aria-label={rotulo} aria-describedby={descricao}
        className={css.switch} disabled={disabled} onClick={mudar} whileTap={reduzir ? undefined : { scale: 0.94 }}>
        <motion.span aria-hidden="true" initial={false} animate={{ x: ativo ? 18 : 0 }} transition={reduzir ? { duration: 0 } : mola} />
    </motion.button>;
}

function Regra({ titulo, detalhe, ativo, mudar }: { titulo: string; detalhe: string; ativo: boolean; mudar: (valor: boolean) => void }) {
    const id = useId();
    return <div className={css.regra}>
        <div><strong>{titulo}</strong><p id={id}>{detalhe}</p></div>
        <Switch ativo={ativo} mudar={() => mudar(!ativo)} rotulo={titulo} descricao={id} />
    </div>;
}

function RotuloCor({ rotulo, valor, estado, hexParcial, atualizar, editarHex, restaurar }: {
    rotulo: string; valor: string; estado: OperacaoR4['status'][string]; hexParcial?: string;
    atualizar: (patch: Partial<OperacaoR4['status'][string]>) => void;
    editarHex: (texto: string) => void; restaurar: () => void;
}) {
    const cor = estado.cor ?? CORES_STATUS_R4[valor];
    const fundoMapa = estado.cor ?? FUNDOS_STATUS_MAPA_R4[valor] ?? '#dadee5';
    const bordaMapa = estado.cor ?? CORES_MAPA_R4[valor] ?? CORES_STATUS_R4[valor];
    const protegido = valor === 'realizado';
    return <article className={css.statusCard}>
        <div className={css.statusTopo}>
            <Switch ativo={estado.ativo} mudar={() => atualizar({ ativo: !estado.ativo })} rotulo={rotulo} disabled={protegido} />
            <h3>{rotulo}{protegido && <small>Obrigatório</small>}</h3>
            <button type="button" className={css.pilula} onClick={restaurar} aria-label={`Restaurar cor padrão de ${rotulo}`}
                disabled={estado.cor === null && hexParcial === undefined}>
                <RotateCcw size={13} aria-hidden="true" /> Padrão
            </button>
        </div>
        <div className={css.seletoresCor}>
            <input type="color" aria-label={`Seletor de cor de ${rotulo}`} value={cor} onChange={(e) => atualizar({ cor: e.target.value })} />
            <input type="text" aria-label={`Código HEX de ${rotulo}`} aria-invalid={hexParcial !== undefined}
                className={css.campo + ' ' + css.hex} value={hexParcial ?? cor.toUpperCase()} onChange={(e) => editarHex(e.target.value)}
                autoComplete="off" spellCheck={false} maxLength={7} />
        </div>
        <div className={css.preview} aria-label={`Prévia no Mapa do Dia: ${rotulo}`}
            style={{ backgroundColor: fundoMapa, borderInlineStartColor: bordaMapa, color: textoSobreCorMapa(fundoMapa) }}>
            <span><Clock3 size={12} aria-hidden="true" /> 14:00–15:40</span>
            <strong>Aula de Matemática</strong>
            <small>{rotulo}</small>
        </div>
    </article>;
}

export default function ConfiguracoesAdminR4({ cfg, setCfg, carregado, erro, somenteLeitura = false }: {
    cfg: OperacaoR4; setCfg: Dispatch<SetStateAction<OperacaoR4>>; carregado: boolean; erro: string; somenteLeitura?: boolean;
}) {
    const id = useId();
    const reduzir = useReducedMotion();
    const botoes = useRef<Array<HTMLButtonElement | null>>([]);
    const envio = useRef(false);
    const [aba, setAba] = useState<Aba>('agenda');
    const [rascunho, setRascunho] = useState<OperacaoR4 | null>(null);
    const [hexParcial, setHexParcial] = useState<Record<string, string>>({});
    const [aviso, setAviso] = useState<Aviso | null>(null);
    const [salvando, setSalvando] = useState(false);
    const atual = rascunho ?? cfg;
    const sujo = carregado && (JSON.stringify(atual) !== JSON.stringify(cfg) || Object.keys(hexParcial).length > 0);
    const horarioInvalido = atual.ultimaHora <= atual.primeiraHora;
    const prazoInvalido = atual.prazoFeedback !== null && (!Number.isInteger(atual.prazoFeedback) || atual.prazoFeedback < 0 || atual.prazoFeedback > 3650);
    const antecedenciaInvalida = !Number.isInteger(atual.antecedencia) || atual.antecedencia < 0 || atual.antecedencia > 168;
    const duracao = atual.ultimaHora - atual.primeiraHora;
    const inicioMapa = 8;
    const fimMapa = Math.max(21, atual.ultimaHora + 1);
    const totalIntervalos = Math.ceil((fimMapa - inicioMapa) * 60 / atual.intervalo);

    useEffect(() => {
        if (!aviso || aviso.falha) return;
        const timer = window.setTimeout(() => setAviso(null), 4200);
        return () => window.clearTimeout(timer);
    }, [aviso]);

    function alterar<K extends keyof OperacaoR4>(chave: K, valor: OperacaoR4[K]) {
        setRascunho((anterior) => ({ ...(anterior ?? cfg), [chave]: valor }));
    }

    function alterarPermissoes(perfil: Perfil, valores: Partial<OperacaoR4['permissoes'][Perfil]>) {
        setRascunho((anterior) => {
            const base = anterior ?? cfg;
            return { ...base, permissoes: { ...base.permissoes, [perfil]: { ...base.permissoes[perfil], ...valores } } };
        });
    }

    function restaurarPermissoes(perfil: Perfil) {
        const padrao = OPERACAO_PADRAO.permissoes[perfil];
        alterarPermissoes(perfil, perfil === 'atendimento'
            ? { ...padrao, feedbackRealiza: atual.permissoes[perfil].feedbackRealiza }
            : padrao);
    }

    function limparHex(status: string) {
        setHexParcial((anterior) => {
            const proximo = { ...anterior };
            delete proximo[status];
            return proximo;
        });
    }

    function alterarStatus(status: string, patch: Partial<OperacaoR4['status'][string]>) {
        if ('cor' in patch) limparHex(status);
        setRascunho((anterior) => {
            const base = anterior ?? cfg;
            return { ...base, status: { ...base.status, [status]: { ...base.status[status], ...patch } } };
        });
    }

    function editarHex(status: string, texto: string) {
        const correspondencia = /^#?([0-9a-f]{6})$/i.exec(texto.trim());
        if (correspondencia) alterarStatus(status, { cor: '#' + correspondencia[1].toLowerCase() });
        else setHexParcial((anterior) => ({ ...anterior, [status]: texto }));
    }

    function selecionarAba(indice: number, focar = false) {
        setAba(abas[indice].id);
        const botao = botoes.current[indice];
        if (focar) botao?.focus({ preventScroll: true });
        botao?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduzir ? 'auto' : 'smooth' });
    }

    function navegarAbas(evento: KeyboardEvent<HTMLButtonElement>, indice: number) {
        const ultimo = abas.length - 1;
        const destino = {
            ArrowLeft: indice === 0 ? ultimo : indice - 1,
            ArrowRight: indice === ultimo ? 0 : indice + 1,
            Home: 0,
            End: ultimo,
        }[evento.key];
        if (destino === undefined) return;
        evento.preventDefault();
        selecionarAba(destino, true);
    }

    function descartar() {
        if (envio.current) return;
        setRascunho(null);
        setHexParcial({});
        setAviso(null);
    }

    async function salvar(evento: FormEvent<HTMLFormElement>) {
        evento.preventDefault();
        if (somenteLeitura || envio.current || !sujo) return;
        const problema = horarioInvalido ? { aba: 'agenda', texto: 'O último horário deve ser posterior ao primeiro.' }
            : prazoInvalido ? { aba: 'pedagogico', texto: 'Informe um prazo inteiro entre 0 e 3650 dias.' }
            : antecedenciaInvalida ? { aba: 'pedagogico', texto: 'Informe uma antecedência inteira entre 0 e 168 horas.' }
            : Object.keys(hexParcial).length ? { aba: 'status', texto: 'Confira os códigos HEX antes de salvar.' } : null;
        if (problema) {
            selecionarAba(abas.findIndex(({ id }) => id === problema.aba), true);
            setAviso({ texto: problema.texto, falha: true });
            return;
        }

        envio.current = true;
        setSalvando(true);
        setAviso(null);
        try {
            const resposta = await fetch('/api/admin/operacao', {
                method: 'PUT', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ cfg: atual, escopo: 'agenda', salvarAntecedencia: atual.antecedencia !== cfg.antecedencia }),
            });
            const dados = await resposta.json();
            if (!resposta.ok) throw new Error(dados.error || 'Falha ao salvar as configurações.');
            setCfg(dados.cfg);
            setRascunho(null);
            setHexParcial({});
            setAviso({ texto: 'Configurações salvas.' });
        } catch (falha) {
            setAviso({ texto: falha instanceof Error ? falha.message : 'Falha ao salvar as configurações.', falha: true });
        } finally {
            envio.current = false;
            setSalvando(false);
        }
    }

    const conteudo: Record<Aba, ReactNode> = {
        agenda: <Cartao id="mapa" titulo="Mapa e agendamento">
            <div className={css.horarios}>
                {(['primeiraHora', 'ultimaHora'] as const).map((chave) => <label className={css.campoHorario} key={chave}>
                    <span>{chave === 'primeiraHora' ? 'Primeiro horário' : 'Último horário'}</span>
                    <select className={css.campo} value={atual[chave]} onChange={(e) => alterar(chave, Number(e.target.value))}
                        aria-invalid={chave === 'ultimaHora' && horarioInvalido}
                        aria-describedby={chave === 'ultimaHora' && horarioInvalido ? id + '-horarios' : undefined}>
                        {horas.map((hora) => <option key={hora} value={hora}>{hora}:00</option>)}
                    </select>
                </label>)}
                <label className={css.campoHorario}>
                    <span>Intervalo da grade</span>
                    <select className={css.campo} value={atual.intervalo} onChange={(e) => alterar('intervalo', Number(e.target.value))}>
                        {intervalos.map((intervalo) => <option key={intervalo} value={intervalo}>{intervalo} minutos</option>)}
                    </select>
                </label>
            </div>
            <p id={id + '-horarios'} className={css.informacao} data-erro={horarioInvalido} role={horarioInvalido ? 'alert' : undefined}>
                {horarioInvalido ? <CircleAlert size={17} aria-hidden="true" /> : <Info size={17} aria-hidden="true" />}
                {horarioInvalido ? 'O último horário deve ser posterior ao primeiro.'
                    : <span>Janela configurada de <strong>{duracao}h</strong> · O Mapa do Dia exibe <strong>{totalIntervalos} intervalos de {atual.intervalo} min</strong>, das 8h às {fimMapa}h.</span>}
            </p>
            <h3 className={css.subtitulo}>Regras de agendamento</h3>
            <Regra titulo="Permitir agendar acompanhamento (sem cobrança da família)" detalhe="Disponibiliza a modalidade de acompanhamento no agendamento, sem cobrança para a família."
                ativo={atual.acompanhamento} mudar={(v) => alterar('acompanhamento', v)} />
            <Regra titulo="Bloquear agendamento retroativo para atendentes e professores" detalhe="Impede esses perfis de registrar agendamentos em horários que já passaram."
                ativo={atual.bloquearRetroativo} mudar={(v) => alterar('bloquearRetroativo', v)} />
            <Regra titulo="Unidade é um campo obrigatório" detalhe="Exige uma unidade ao preencher o agendamento."
                ativo={atual.unidadeObrigatoria} mudar={(v) => alterar('unidadeObrigatoria', v)} />
        </Cartao>,
        status: <Cartao id="status" titulo="Status de agendamento" descricao="Defina os status disponíveis e confira como suas cores aparecem no Mapa do Dia.">
            <div className={css.gradeStatus}>
                {LISTA_STATUS_AULA_R4.map(({ valor, rotulo }) => <RotuloCor key={valor} valor={valor} rotulo={rotulo}
                    estado={atual.status[valor]} hexParcial={hexParcial[valor]} atualizar={(patch) => alterarStatus(valor, patch)}
                    editarHex={(texto) => editarHex(valor, texto)} restaurar={() => alterarStatus(valor, { cor: null })} />)}
            </div>
        </Cartao>,
        permissoes: <Cartao id="permissoes" titulo="Permissões" descricao="Compare o que atendentes e professores podem fazer no sistema.">
            <div className={css.matriz} tabIndex={0} role="region" aria-label="Matriz de permissões">
                <table>
                    <thead><tr><th scope="col">Permissão / Recurso</th>
                        {perfis.map(({ id: perfil, titulo }) => <th key={perfil} scope="col">
                            <span>{titulo}</span>
                            <button type="button" className={css.pilula} aria-label={`Restaurar permissões padrão de ${titulo}`}
                                onClick={() => restaurarPermissoes(perfil)}>
                                <RotateCcw size={12} aria-hidden="true" /> Padrão
                            </button>
                        </th>)}
                    </tr></thead>
                    <tbody>
                        {permissoes.map(([chave, descricao]) => <tr key={chave}>
                            <th scope="row"><strong>{descricao}</strong><p id={`${id}-${chave}`}>{descricoesPermissoes[chave]}</p></th>
                            {perfis.map(({ id: perfil, titulo }) => <td key={perfil}>
                                {perfil === 'atendimento' && chave === 'feedbackRealiza' ? <span className={css.exclusivo}>Exclusivo Professor</span>
                                    : <Switch ativo={atual.permissoes[perfil][chave]} rotulo={`${descricao} · ${titulo}`}
                                        descricao={`${id}-${chave}`} mudar={() => alterarPermissoes(perfil, { [chave]: !atual.permissoes[perfil][chave] })} />}
                            </td>)}
                        </tr>)}
                    </tbody>
                </table>
            </div>
        </Cartao>,
        pedagogico: <Cartao id="controle" titulo="Controle dos Alunos">
            <Regra titulo="Exigir plano de trabalho antes de cadastrar orientações" detalhe="Exige que a ficha do aluno tenha um plano de trabalho para registrar orientações pedagógicas."
                ativo={atual.exigirPlano} mudar={(v) => alterar('exigirPlano', v)} />
            <Regra titulo="Exibir início e fim da aula no histórico do aluno" detalhe="Mostra os dois horários nos registros de aula do histórico."
                ativo={atual.exibirHorario} mudar={(v) => alterar('exibirHorario', v)} />
            <div className={css.prazo}>
                <label htmlFor={id + '-prazo'}>Prazo para registrar feedback (dias)</label>
                <p id={id + '-ajuda-prazo'}>{prazoInvalido ? 'Informe um número inteiro entre 0 e 3650.' : 'Deixe o campo vazio para permitir o registro sem limite de dias.'}</p>
                <div>
                    <span className={css.campoPrazo}>
                        <input id={id + '-prazo'} className={css.campo} type="number" min={0} max={3650} step={1} placeholder="Sem limite"
                            value={atual.prazoFeedback ?? ''} aria-invalid={prazoInvalido} aria-describedby={id + '-ajuda-prazo'}
                            onChange={(e) => alterar('prazoFeedback', e.target.value === '' ? null : e.target.valueAsNumber)} />
                        <span aria-hidden="true">dias</span>
                    </span>
                    <button type="button" className={css.pilula} onClick={() => alterar('prazoFeedback', null)} disabled={atual.prazoFeedback === null}>
                        <X size={14} aria-hidden="true" /> Limpar
                    </button>
                </div>
            </div>
            <div className={css.prazo}>
                <label htmlFor={id + '-antecedencia'}>Antecedência mínima para desmarcar sem cobrança</label>
                <p id={id + '-ajuda-antecedencia'}>Prazo para a família cancelar uma aula sem cobrança.</p>
                <div>
                    <span className={css.campoPrazo}>
                        <input id={id + '-antecedencia'} className={css.campo + ' motion-safe:transition-colors'}
                            type="number" min={0} max={168} step={1} required
                            value={Number.isNaN(atual.antecedencia) ? '' : atual.antecedencia}
                            aria-invalid={antecedenciaInvalida} aria-describedby={id + '-ajuda-antecedencia'}
                            onChange={e => alterar('antecedencia', e.target.valueAsNumber)} />
                        <span aria-hidden="true">horas</span>
                    </span>
                </div>
            </div>
        </Cartao>,
        financeiro: <>
            <Cartao id="financeiro" titulo="Dados financeiros e recepção">
                <Regra titulo="Exibir o repasse mensal para cada professor" detalhe="Libera a consulta aos valores do mês no Portal do Professor."
                    ativo={atual.exibirRepasses} mudar={(v) => alterar('exibirRepasses', v)} />
                <Regra titulo="Desmarcado com cobrança não gera repasse ao professor" detalhe="Mantém a cobrança da família e exclui essas aulas do repasse ao professor."
                    ativo={atual.desmarcadoSemRepasse} mudar={(v) => alterar('desmarcadoSemRepasse', v)} />
                <Regra titulo="Permitir que atendentes cadastrem alunos" detalhe="Libera o cadastro de novos alunos para o perfil de atendimento."
                    ativo={atual.recepcaoCadastra} mudar={(v) => alterar('recepcaoCadastra', v)} />
            </Cartao>
            <section className={css.cartao + ' ' + css.exportacao}>
                <span className={css.icone} aria-hidden="true"><FileSpreadsheet size={22} /></span>
                <div className={css.cabecalhoCartao}>
                    <h2>Exportação e auditoria</h2>
                    <p>Exporte agendamentos ou consulte os registros de auditoria e anexos em CSV.</p>
                </div>
                <ExportacaoR4 className={css.primario} />
            </section>
        </>,
    };
    const transicao = { duration: reduzir ? 0 : 0.18, ease: 'easeOut' } as const;
    const toque = reduzir ? undefined : { scale: 0.97 };

    return <div className={css.pagina}>
        <header className={css.cabecalho}>
            <span className={css.icone} aria-hidden="true"><SlidersHorizontal size={25} /></span>
            <div><h1>Configurações</h1><p>Gerencie horários da agenda, status, permissões de acesso e regras operacionais do sistema.</p></div>
        </header>
        {!carregado ? erro ? <p className={css.informacao} data-erro="true" role="alert">{erro}</p>
            : <ModuleLoadingState title="Carregando configurações..." /> : <form noValidate onSubmit={salvar}>
            <LayoutGroup id={id}>
                <div className={css.abas} role="tablist" aria-label="Categorias de configurações">
                    {abas.map(({ id: chave, titulo, Icone }, indice) => <button key={chave} type="button" role="tab"
                        ref={(elemento) => { botoes.current[indice] = elemento; }} id={`${id}-aba-${chave}`}
                        aria-selected={chave === aba} aria-controls={`${id}-painel-${chave}`} tabIndex={chave === aba ? 0 : -1}
                        onClick={() => selecionarAba(indice)} onKeyDown={(e) => navegarAbas(e, indice)}>
                        {chave === aba && <motion.span aria-hidden="true" className={css.indicadorAba}
                            layoutId={reduzir ? undefined : 'configTabIndicator'} transition={mola} />}
                        <Icone size={17} aria-hidden="true" />{titulo}
                    </button>)}
                </div>
            </LayoutGroup>
            <div className={css.pilhaAbas}>
                {abas.map(({ id: chave }) => <div key={chave} id={`${id}-painel-${chave}`} role="tabpanel"
                    aria-labelledby={`${id}-aba-${chave}`} aria-hidden={aba !== chave} inert={aba !== chave}
                    tabIndex={aba === chave ? 0 : undefined}>
                    <AnimatePresence initial={false}>
                        {aba === chave && <motion.fieldset key={chave} className={css.conteudo} disabled={somenteLeitura || salvando} aria-busy={salvando}
                            initial={{ opacity: 0, y: reduzir ? 0 : 6 }} animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: reduzir ? 0 : -4 }} transition={transicao}>
                            <div className={css.paineis}>{conteudo[chave]}</div>
                        </motion.fieldset>}
                    </AnimatePresence>
                </div>)}
            </div>
            <AnimatePresence initial={false}>
                {!somenteLeitura && sujo && <motion.div className={css.salvamento} initial={{ opacity: 0, y: reduzir ? 0 : 24 }}
                    animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: reduzir ? 0 : 24 }} transition={transicao}>
                    <span role="status" className={css.pendencia}><i aria-hidden="true" />Você possui alterações não salvas</span>
                    <div className={css.acoes}>
                        <motion.button className={css.secundario} type="button" onClick={descartar} disabled={salvando} whileTap={toque}>Descartar</motion.button>
                        <motion.button className={css.primario} type="submit" disabled={salvando} aria-busy={salvando} whileTap={toque}>
                            {salvando ? <><LoaderCircle size={16} className="motion-safe:animate-spin" aria-hidden="true" /> Salvando…</> : 'Salvar alterações'}
                        </motion.button>
                    </div>
                </motion.div>}
            </AnimatePresence>
        </form>}
        <AnimatePresence initial={false}>
            {aviso && <motion.div className={css.toast} role={aviso.falha ? 'alert' : 'status'} data-erro={!!aviso.falha}
                initial={{ opacity: 0, y: reduzir ? 0 : -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: reduzir ? 0 : -8 }} transition={transicao}>
                {aviso.falha ? <CircleAlert size={18} aria-hidden="true" /> : <Check size={18} aria-hidden="true" />}
                <span>{aviso.texto}</span>
                <button type="button" className={css.pilula} aria-label="Fechar aviso" onClick={() => setAviso(null)}><X size={16} /></button>
            </motion.div>}
        </AnimatePresence>
    </div>;
}
