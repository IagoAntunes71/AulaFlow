export function materiaBase(materia: string | null | undefined) {
    return (materia || '').trim().replace(/(?:\s+)(?:50|100)(?:\s*(?:min\.?|['’]))?(?:\s+X)?$/i, '').trim();
}

export function materiaAposentada(materia: string): boolean {
    const nome = materiaBase(materia).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    return /^acomp(?:a)?nhamento\s+escolar(?:\b|$)/.test(nome);
}

export function materiasBase(materias: string[] | null | undefined) {
    return [...new Set((materias || []).map(materiaBase).filter((materia) => materia && !materiaAposentada(materia)))];
}

export function rotuloMateriaAula(materia: string | null | undefined, duracao: number) {
    const base = materiaBase(materia);
    return base ? `${base} ${duracao >= 100 ? 100 : 50}` : '';
}
