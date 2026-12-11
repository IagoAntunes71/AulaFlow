import type { ProfessorAdmin, UnidadeAdmin } from './types';

export type DistribuicaoDia = Record<number, number>;
export type DistribuicoesMapa = Record<string, DistribuicaoDia>;

export function chaveProfessorMapa(professor: ProfessorAdmin) {
    const grupo = professor.grupo_professor?.trim();
    return grupo ? 'grupo:' + grupo : 'id:' + professor.id;
}

export function agruparProfessoresMapa(professores: ProfessorAdmin[], unidades: UnidadeAdmin[]) {
    const grupos = new Map<string, ProfessorAdmin[]>();
    for (const professor of professores) {
        if (!professor.ativo) continue;
        const chave = chaveProfessorMapa(professor);
        const grupo = grupos.get(chave) ?? [];
        grupo.push(professor);
        grupos.set(chave, grupo);
    }
    const salaVinculada = (professor: ProfessorAdmin) =>
        Number(Boolean(unidades.find(u => u.id === professor.unidade_id)?.unidade_presencial_id));
    for (const grupo of grupos.values()) {
        grupo.sort((a, b) => salaVinculada(a) - salaVinculada(b) || a.id - b.id);
    }
    return grupos;
}
