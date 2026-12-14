'use client';
import { motion, useReducedMotion } from 'motion/react';
import { useTextoR4 } from '@/components/TextosInterfaceR4';


import { useEffect, useState } from 'react';
import { Camera, Eye, EyeOff, Plus, Save, Trash2, UserPlus, X } from 'lucide-react';
import PermissaoCaixaR4 from './PermissaoCaixaR4';
import { RoleSistema } from '@/lib/admin-auth';
import {
    PerfilAdmin,
    ProfessorAdmin,
    TemaClasses,
    comprimirImagemAvatar,
    obterIniciais,
} from './types';

const ROTULO_CARGO: Record<RoleSistema, { nome: string; cls: string }> = {
    admin: {
        nome: 'Administrador',
        cls: 'bg-[#0E7C86]/20 text-[#25A4AF] border-[#0E7C86]/40',
    },
    atendimento: {
        nome: 'Atendimento',
        cls: 'bg-amber-500/15 text-amber-400 border-amber-500/35',
    },
    professor: {
        nome: 'Professor(a)',
        cls: 'bg-[#C24124]/20 text-[#E07A5F] border-[#C24124]/40',
    },
};

export default function ModalPerfilAdmin({
                                             aberto,
                                             onFecharAction,
                                             abaInicial,
                                             perfilAtual,
                                             perfisAdmin,
                                             professores,
                                             feedbackInicial,
                                             onPerfilAtualizadoAction,
                                             onRecarregarPerfisAction,
                                             classes,
                                         }: {
    aberto: boolean;
    onFecharAction: () => void;
    abaInicial: 'meu' | 'equipe';
    perfilAtual: PerfilAdmin;
    perfisAdmin: PerfilAdmin[];
    professores: ProfessorAdmin[];
    feedbackInicial: { tipo: 'sucesso' | 'erro'; texto: string } | null;
    onPerfilAtualizadoAction: (novo: PerfilAdmin) => void;
    onRecarregarPerfisAction: () => Promise<void>;
    classes: TemaClasses;
}) {
    const textoR4 = useTextoR4();
    const { clsCard, clsSubCard, clsInput, clsTitulo, clsSubtexto } = classes;

    const [abaModalPerfil, setAbaModalPerfil] = useState<'meu' | 'equipe'>(abaInicial);
    const [editMeuNome, setEditMeuNome] = useState(perfilAtual.nome || '');
    const [editMeuEmail, setEditMeuEmail] = useState(perfilAtual.email || '');
    const [editMinhaNovaSenha, setEditMinhaNovaSenha] = useState('');
    const [mostrarMinhaNovaSenha, setMostrarMinhaNovaSenha] = useState(false);
    const [editMinhaFoto, setEditMinhaFoto] = useState<string | null>(
        perfilAtual.foto_url || null
    );
    const [salvandoMeuPerfil, setSalvandoMeuPerfil] = useState(false);

    const [novoNome, setNovoNome] = useState('');
    const [novoEmail, setNovoEmail] = useState('');
    const [novoSenha, setNovoSenha] = useState('');
    const [novoRole, setNovoRole] = useState<RoleSistema>('atendimento');
    const [novoProfessorId, setNovoProfessorId] = useState<number>(0);
    const [mostrarNovoSenha, setMostrarNovoSenha] = useState(false);
    const [novoFoto, setNovoFoto] = useState<string | null>(null);
    const [criandoNovo, setCriandoNovo] = useState(false);

    const [redefinirSenhaId, setRedefinirSenhaId] = useState<number | null>(null);
    const [novaSenhaEquipe, setNovaSenhaEquipe] = useState('');
    const [feedbackPerfil, setFeedbackPerfil] = useState<{
        tipo: 'sucesso' | 'erro';
        texto: string;
    } | null>(feedbackInicial);

    useEffect(() => {
        if (aberto) {
            setAbaModalPerfil(perfilAtual.role === 'admin' ? abaInicial : 'meu');
            setEditMeuNome(perfilAtual.nome || '');
            setEditMeuEmail(perfilAtual.email || '');
            setEditMinhaFoto(perfilAtual.foto_url || null);
            setEditMinhaNovaSenha('');
            setFeedbackPerfil(feedbackInicial);
        }
    }, [aberto, abaInicial, perfilAtual, feedbackInicial]);

    const reduzir = useReducedMotion();
    const [buscaPerfil, buscarPerfil] = useState('');
    const [cargoFiltro, filtrarCargo] = useState('todos');
    const cargos = [['todos','Todos'], ['professor','Professores'], ['atendimento','Atendimento'], ['admin','Administradores']];
    const normalizar = (valor: string) => valor.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    const resultados = perfisAdmin.filter(p => (cargoFiltro === 'todos' || p.role === cargoFiltro) &&
        normalizar([p.nome,p.email,p.professor_nome].join(' ')).includes(normalizar(buscaPerfil.trim())));
    if (!aberto) return null;

    const professoresUnicos = Array.from(
        new Map(
            professores
                .filter((p) => p.ativo)
                .map((p) => [p.nome.trim().toLowerCase(), p])
        ).values()
    ).sort((a, b) => a.nome.localeCompare(b.nome));

    async function handleSalvarMeuPerfil(e: React.FormEvent) {
        e.preventDefault();
        setSalvandoMeuPerfil(true);
        setFeedbackPerfil(null);
        try {
            const res = await fetch('/api/admin/perfis', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    id: perfilAtual.id,
                    nome: editMeuNome,
                    email: editMeuEmail,
                    nova_senha: editMinhaNovaSenha || undefined,
                    foto_url: editMinhaFoto,
                }),
            });
            const json = await res.json();
            if (!res.ok) {
                setFeedbackPerfil({ tipo: 'erro', texto: json.error || 'Erro ao salvar.' });
                return;
            }
            if (json.perfilAtual) onPerfilAtualizadoAction(json.perfilAtual);
            setEditMinhaNovaSenha('');
            setFeedbackPerfil({
                tipo: 'sucesso',
                texto: json.mensagem || 'Perfil atualizado!',
            });
            await onRecarregarPerfisAction();
        } finally {
            setSalvandoMeuPerfil(false);
        }
    }

    async function handleCriarNovoPerfil(e: React.FormEvent) {
        e.preventDefault();
        setCriandoNovo(true);
        setFeedbackPerfil(null);
        try {
            const res = await fetch('/api/admin/perfis', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    nome: novoNome,
                    email: novoEmail,
                    senha: novoSenha,
                    role: novoRole,
                    professor_id: novoRole === 'professor' ? novoProfessorId : null,
                    foto_url: novoFoto,
                }),
            });
            const json = await res.json();
            if (!res.ok) {
                setFeedbackPerfil({ tipo: 'erro', texto: json.error || 'Erro ao criar perfil.' });
                return;
            }
            setNovoNome('');
            setNovoEmail('');
            setNovoSenha('');
            setNovoProfessorId(0);
            setNovoFoto(null);
            setFeedbackPerfil({
                tipo: 'sucesso',
                texto: json.mensagem || 'Perfil criado com sucesso!',
            });
            await onRecarregarPerfisAction();
        } finally {
            setCriandoNovo(false);
        }
    }

    async function handleRedefinirSenhaEquipe(id: number) {
        if (novaSenhaEquipe.trim().length < 6) {
            setFeedbackPerfil({ tipo: 'erro', texto: 'Mínimo de 6 caracteres.' });
            return;
        }
        const res = await fetch('/api/admin/perfis', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id, nova_senha: novaSenhaEquipe.trim() }),
        });
        if (res.ok) {
            setRedefinirSenhaId(null);
            setNovaSenhaEquipe('');
            setFeedbackPerfil({ tipo: 'sucesso', texto: 'Senha redefinida!' });
        }
    }

    return (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-[8px] flex items-end justify-center md:items-center md:p-4">
            <motion.div role="dialog" aria-modal="true" aria-label={abaInicial === "equipe" ? "Gerenciar Perfis" : "Meu Perfil"} initial={reduzir ? false : { opacity: 0, scale: 0.95, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ type: "spring", stiffness: 380, damping: 30 }}
                className={`border rounded-t-[28px] md:rounded-3xl max-w-3xl w-full p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto ${clsCard}`}
            >
                <div className="flex items-center justify-between">
                    <div>
                        <span className="text-xs font-bold uppercase tracking-wider text-[#1496A1]">{textoR4("Conta & Controle de Acesso R4")}</span>
                        <h2 className={`text-lg font-bold ${clsTitulo}`}>{abaModalPerfil === "equipe" ? "Gerenciar Perfis" : "Meu Perfil & Foto"}</h2>
                    </div>
                    <button
                        type="button"
                        onClick={onFecharAction}
                        className={`p-1.5 rounded-lg cursor-pointer ${clsSubtexto}`}
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {abaModalPerfil === 'meu' ? (
                    <form onSubmit={(e) => void handleSalvarMeuPerfil(e)} className="space-y-4">
                        <div className="flex items-center gap-4">
                            <label className="relative w-16 h-16 rounded-full overflow-hidden border-2 border-[#0E7C86] cursor-pointer group bg-[#0E7C86]/20 flex items-center justify-center shrink-0">
                                {editMinhaFoto ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                        src={editMinhaFoto}
                                        alt={textoR4("Avatar")}
                                        className="w-full h-full object-cover"
                                    />
                                ) : (
                                    <span className="text-base font-bold text-[#1496A1]">
                                        {obterIniciais(editMeuNome || perfilAtual.nome)}
                                    </span>
                                )}
                                <span className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white">
                                    <Camera className="w-4 h-4" />
                                </span>
                                <input
                                    type="file"
                                    accept="image/*"
                                    onChange={async (e) => {
                                        const f = e.target.files?.[0];
                                        if (f) setEditMinhaFoto(await comprimirImagemAvatar(f));
                                    }}
                                    className="hidden"
                                />
                            </label>
                            <div>
                                <p className={`text-sm font-bold ${clsTitulo}`}>{textoR4("Foto de Perfil")}</p>
                                <p className={`text-xs ${clsSubtexto}`}>{textoR4("Clique no círculo para alterar sua foto de exibição.")}</p>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className={`block text-xs mb-1 ${clsSubtexto}`}>{textoR4("Nome *")}</label>
                                <input
                                    type="text"
                                    required
                                    value={editMeuNome}
                                    onChange={(e) => setEditMeuNome(e.target.value)}
                                    className={`w-full border rounded-xl px-3.5 py-2.5 text-sm ${clsInput}`}
                                />
                            </div>
                            <div>
                                <label className={`block text-xs mb-1 ${clsSubtexto}`}>{textoR4("E-mail *")}</label>
                                <input
                                    type="email"
                                    required
                                    value={editMeuEmail}
                                    onChange={(e) => setEditMeuEmail(e.target.value)}
                                    className={`w-full border rounded-xl px-3.5 py-2.5 text-sm ${clsInput}`}
                                />
                            </div>
                        </div>

                        <div>
                            <label className={`block text-xs mb-1 ${clsSubtexto}`}>{textoR4("Nova Senha (opcional)")}</label>
                            <div className="relative">
                                <input
                                    type={mostrarMinhaNovaSenha ? 'text' : 'password'}
                                    value={editMinhaNovaSenha}
                                    onChange={(e) => setEditMinhaNovaSenha(e.target.value)}
                                    placeholder={textoR4("Deixe em branco para manter a atual")}
                                    className={`w-full border rounded-xl pl-3.5 pr-10 py-2.5 text-sm ${clsInput}`}
                                />
                                <button
                                    type="button"
                                    onClick={() => setMostrarMinhaNovaSenha((v) => !v)}
                                    className={`absolute right-3 top-3 cursor-pointer ${clsSubtexto}`}
                                >
                                    {mostrarMinhaNovaSenha ? (
                                        <EyeOff className="w-4 h-4" />
                                    ) : (
                                        <Eye className="w-4 h-4" />
                                    )}
                                </button>
                            </div>
                        </div>

                        <div className="flex justify-end gap-2 pt-2">
                            <button
                                type="button"
                                onClick={onFecharAction}
                                className={`px-4 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${clsSubCard}`}
                            >{textoR4("Fechar")}</button>
                            <button
                                type="submit"
                                disabled={salvandoMeuPerfil}
                                className="px-5 py-2 rounded-xl r4-acao text-xs font-bold  inline-flex items-center gap-1.5 cursor-pointer"
                            >
                                <Save className="w-3.5 h-3.5" />
                                {salvandoMeuPerfil ? textoR4("Salvando...") : textoR4("Salvar Perfil")}
                            </button>
                        </div>
                    </form>
                ) : (
                    <div className="space-y-5">
                        <PermissaoCaixaR4 classe={clsSubCard} />
                        <details className="rounded-xl border border-slate-500/20 p-2">
                            <summary className="cursor-pointer rounded-lg p-2 text-sm font-semibold">Cadastrar Novo Perfil de Acesso</summary>
                        <form
                            onSubmit={(e) => void handleCriarNovoPerfil(e)}
                            className={`border rounded-xl p-4 space-y-3 ${clsSubCard}`}
                        >
                            <p className="text-xs font-bold text-[#1496A1] flex items-center gap-1.5">
                                <UserPlus className="w-4 h-4" />{' ' + textoR4("Cadastrar Novo Perfil de Acesso")}</p>

                            <div className="grid grid-cols-3 gap-2">
                                {(
                                    [
                                        { id: 'atendimento', label: 'Atendimento' },
                                        { id: 'professor', label: 'Professor(a)' },
                                        { id: 'admin', label: 'Administrador' },
                                    ] as { id: RoleSistema; label: string }[]
                                ).map((cargo) => (
                                    <button
                                        key={cargo.id}
                                        type="button"
                                        onClick={() => setNovoRole(cargo.id)}
                                        className={`py-2 px-3 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                                            novoRole === cargo.id
                                                ? 'bg-[#0E7C86] border-[#0E7C86] text-white'
                                                : `${clsCard} ${clsSubtexto} hover:border-[#0E7C86]/60`
                                        }`}
                                    >
                                        {cargo.label}
                                    </button>
                                ))}
                            </div>

                            {novoRole === 'professor' && (
                                <div>
                                    <label className={`block text-[11px] mb-1 ${clsSubtexto}`}>{textoR4("Vincular ao Professor Cadastrado *")}</label>
                                    <select
                                        required
                                        value={novoProfessorId}
                                        onChange={(e) => {
                                            const pid = Number(e.target.value);
                                            setNovoProfessorId(pid);
                                            const prof = professoresUnicos.find((p) => p.id === pid);
                                            if (prof && !novoNome) setNovoNome(prof.nome);
                                        }}
                                        className={`w-full border rounded-xl px-3 py-2 text-xs ${clsInput}`}
                                    >
                                        <option value={0}>{textoR4("Selecione o professor(a)...")}</option>
                                        {professoresUnicos.map((p) => (
                                            <option key={p.id} value={p.id}>
                                                {p.nome} ({p.materias.join(', ')})
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <input
                                    type="text"
                                    required
                                    value={novoNome}
                                    onChange={(e) => setNovoNome(e.target.value)}
                                    placeholder={textoR4("Nome completo *")}
                                    className={`w-full border rounded-xl px-3 py-2 text-xs ${clsInput}`}
                                />
                                <input
                                    type="email"
                                    required
                                    autoComplete="off"
                                    value={novoEmail}
                                    onChange={(e) => setNovoEmail(e.target.value)}
                                    placeholder={textoR4("E-mail de acesso *")}
                                    className={`w-full border rounded-xl px-3 py-2 text-xs ${clsInput}`}
                                />
                                <div className="relative">
                                    <input
                                        type={mostrarNovoSenha ? 'text' : 'password'}
                                        required
                                        autoComplete="new-password"
                                        value={novoSenha}
                                        onChange={(e) => setNovoSenha(e.target.value)}
                                        placeholder={textoR4("Senha (mín. 6) *")}
                                        className={`w-full border rounded-xl pl-3 pr-8 py-2 text-xs ${clsInput}`}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setMostrarNovoSenha((v) => !v)}
                                        className={`absolute right-2.5 top-2 cursor-pointer ${clsSubtexto}`}
                                    >
                                        {mostrarNovoSenha ? (
                                            <EyeOff className="w-3.5 h-3.5" />
                                        ) : (
                                            <Eye className="w-3.5 h-3.5" />
                                        )}
                                    </button>
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <label
                                    className={`text-xs inline-flex items-center gap-2 cursor-pointer ${clsSubtexto} hover:text-[#1496A1]`}
                                >
                                    <Camera className="w-4 h-4 text-[#1496A1]" />
                                    <span>{novoFoto ? textoR4("Foto selecionada ✓") : textoR4("Foto opcional")}</span>
                                    <input
                                        type="file"
                                        accept="image/*"
                                        onChange={async (e) => {
                                            const f = e.target.files?.[0];
                                            if (f) setNovoFoto(await comprimirImagemAvatar(f));
                                        }}
                                        className="hidden"
                                    />
                                </label>

                                <button
                                    type="submit"
                                    disabled={criandoNovo}
                                    className="px-4 py-2 rounded-xl r4-acao text-xs font-bold  inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                    <Plus className="w-3.5 h-3.5" />
                                    {criandoNovo ? textoR4("Criando...") : textoR4("Criar Perfil")}
                                </button>
                            </div>
                        </form>
                        </details>

                        <div className="space-y-2">
                            <p className={`text-xs font-bold ${clsTitulo}`}>{textoR4("Perfis Cadastrados (")}{perfisAdmin.length})
                            </p>
                            <input aria-label="Buscar perfis" placeholder="Buscar por nome, e-mail ou agenda..." value={buscaPerfil}
                                onChange={e => buscarPerfil(e.target.value)} className="w-full rounded-xl border border-slate-500/30 bg-transparent px-3 py-2 text-sm" />
                            <div className="flex flex-wrap gap-2">{cargos.map(([cargo, rotulo]) => <motion.button key={cargo} type="button"
                                onClick={() => filtrarCargo(cargo)} aria-pressed={cargoFiltro === cargo} whileTap={reduzir ? undefined : { scale: 0.97 }}
                                className="relative isolate rounded-full border border-slate-500/25 px-3 py-1.5 text-xs tabular-nums">
                                {cargoFiltro === cargo && <motion.span layoutId={reduzir ? undefined : 'filtroCargoPerfil'} className="absolute inset-0 -z-10 rounded-full bg-sky-500/20" />}
                                {rotulo} ({cargo === 'todos' ? perfisAdmin.length : perfisAdmin.filter(p => p.role === cargo).length})
                            </motion.button>)}</div>
                            <div className="grid max-h-[420px] gap-2 overflow-y-auto pr-1">
                            {!resultados.length && <p className="p-2 text-sm">Nenhum perfil encontrado.</p>}
                            {resultados.map((p) => {
                                const metaCargo = ROTULO_CARGO[p.role || 'admin'];
                                return (
                                    <div
                                        key={p.id}
                                        className={`border rounded-xl p-3 space-y-2 ${clsSubCard}`}
                                    >
                                        <div className="flex flex-wrap items-center justify-between gap-3">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div className="w-9 h-9 rounded-full overflow-hidden bg-[#0E7C86]/20 border border-[#0E7C86] flex items-center justify-center text-xs font-bold text-[#1496A1] shrink-0">
                                                    {p.foto_url ? (
                                                        // eslint-disable-next-line @next/next/no-img-element
                                                        <img
                                                            src={p.foto_url}
                                                            alt={p.nome}
                                                            className="w-full h-full object-cover"
                                                        />
                                                    ) : (
                                                        obterIniciais(p.nome)
                                                    )}
                                                </div>
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-2 flex-wrap">
                                                        <p className={`text-xs font-bold truncate ${clsTitulo}`}>
                                                            {p.nome}
                                                        </p>
                                                        <span
                                                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${metaCargo.cls}`}
                                                        >
                                                            {metaCargo.nome}
                                                        </span>
                                                    </div>
                                                    <p className={`text-[11px] truncate ${clsSubtexto}`}>
                                                        {p.email}
                                                        {p.professor_nome
                                                            ? ` • Agenda: ${p.professor_nome}`
                                                            : ''}
                                                    </p>
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setRedefinirSenhaId(
                                                            redefinirSenhaId === p.id ? null : p.id
                                                        );
                                                        setNovaSenhaEquipe('');
                                                    }}
                                                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${clsCard} ${clsSubtexto}`}
                                                >{textoR4("Redefinir Senha")}</button>
                                                {p.id !== perfilAtual.id && (
                                                    <button
                                                        type="button"
                                                        onClick={async () => {
                                                            await fetch(`/api/admin/perfis?id=${p.id}`, {
                                                                method: 'DELETE',
                                                            });
                                                            await onRecarregarPerfisAction();
                                                        }}
                                                        className="p-1.5 rounded-lg text-rose-400 hover:bg-[#BE1E23]/15 cursor-pointer"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                )}
                                            </div>
                                        </div>

                                        {redefinirSenhaId === p.id && (
                                            <div className="flex items-center gap-2 pt-1">
                                                <input
                                                    type="text"
                                                    value={novaSenhaEquipe}
                                                    onChange={(e) => setNovaSenhaEquipe(e.target.value)}
                                                    placeholder={textoR4("Nova senha (mín. 6 caracteres)")}
                                                    className={`flex-1 border rounded-lg px-3 py-1.5 text-xs ${clsInput}`}
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => void handleRedefinirSenhaEquipe(p.id)}
                                                    className="px-3 py-1.5 rounded-lg bg-[#0E7C86] text-xs font-semibold text-white cursor-pointer"
                                                >{textoR4("Salvar")}</button>
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                            </div>
                        </div>
                    </div>
                )}
            </motion.div>
        </div>
    );
}