import type { RoleSistema } from './admin-auth';

export const MODULOS_ADMIN = ['painel-reforco', 'mapa', 'agendamentos', 'alunos', 'textos', 'datas', 'professores', 'unidades', 'whatsapp', 'configuracoes', 'controle-alunos', 'recepcao', 'pix-fechamento', 'fluxo-caixa', 'metas', 'portal', 'portal-textos', 'portal-regras'] as const;
export type ModuloAdmin = (typeof MODULOS_ADMIN)[number];
export type PaginaAdmin = 'inicio' | ModuloAdmin;

export const MODULOS_PORTAL: readonly PaginaAdmin[] = ['portal', 'portal-textos', 'portal-regras', 'datas', 'unidades', 'whatsapp'];
export const MODULOS_VISAO_GERAL: readonly PaginaAdmin[] = ['inicio', 'mapa', 'recepcao', 'alunos', 'professores', 'pix-fechamento'];
export const MODULOS_GESTAO: readonly PaginaAdmin[] = ['fluxo-caixa', 'controle-alunos', 'metas', 'painel-reforco'];
export const MODULOS_OPERACAO: readonly PaginaAdmin[] = ['portal', 'configuracoes'];

export function moduloAdminRetirado(pagina: string) {
    return pagina === 'agendamentos' || pagina === 'textos';
}

export function podeAcessarModulo(role: RoleSistema, pagina: PaginaAdmin, fluxoCaixa = false) {
    if (moduloAdminRetirado(pagina)) return false;
    if (pagina === 'inicio' || role === 'admin') return true;
    if (role === 'atendimento') return pagina !== 'whatsapp' && pagina !== 'portal-textos';
    if (pagina === 'fluxo-caixa') return fluxoCaixa;
    return ['mapa', 'alunos', 'controle-alunos', 'recepcao', 'metas'].includes(pagina);
}

export function enderecoAdmin(pagina: PaginaAdmin) {
    return pagina === 'inicio' ? '/admin' : '/admin/' + pagina;
}

export function enderecoMapa(data: string, unidade?: number | 'todas') {
    const parametros = new URLSearchParams({ data });
    if (unidade) parametros.set('unidade', String(unidade));
    return '/admin/mapa?' + parametros.toString();
}
