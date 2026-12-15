import { readFile } from 'node:fs/promises';
import { criarSql } from '../src/lib/db-postgres';
import { padronizarColegioClinCare, inferirSerieClinCare } from '../src/lib/importacao-alunos-clincare';

type ReferenciaClinCare = {
    referencia: string;
    aulaId?: number;
    data: string;
    horario: string;
    aluno: string;
    colegio: string;
    serie: string;
    professor: string;
    unidade: string;
    sala: string;
};

const campos = ['data', 'horario', 'aluno', 'colegio', 'serie', 'professor', 'unidade', 'sala'] as const;

function validar(item: unknown): item is ReferenciaClinCare {
    if (!item || typeof item !== 'object') return false;
    const linha = item as ReferenciaClinCare;
    return typeof linha.referencia === 'string' && Boolean(linha.referencia.trim()) &&
        campos.every((campo) => typeof linha[campo] === 'string') &&
        Boolean(linha.aluno.trim()) && /^\d{4}-\d{2}-\d{2}$/.test(linha.data) &&
        /^([01]\d|2[0-3]):[0-5]\d$/.test(linha.horario) &&
        (linha.aulaId === undefined || (Number.isSafeInteger(linha.aulaId) && linha.aulaId > 0));
}

function normalizar(campo: typeof campos[number], valor: string) {
    if (campo === 'colegio') valor = padronizarColegioClinCare(valor);
    if (campo === 'serie') valor = inferirSerieClinCare(valor) || valor;
    return valor.trim().replace(/\s+/g, ' ').normalize('NFC').toLocaleLowerCase('pt-BR');
}

async function conferir() {
    const [arquivo] = process.argv.slice(2);
    if (!arquivo || !process.env.DATABASE_URL) throw new Error('Informe DATABASE_URL de homologação e o arquivo de referência.');
    const dados: unknown = JSON.parse(await readFile(arquivo, 'utf8'));
    if (!Array.isArray(dados) || !dados.length || !dados.every(validar)) {
        throw new Error('O arquivo precisa conter uma lista de aulas com referência, data, horário, aluno, colégio, série, professor, unidade e sala.');
    }
    const sql = criarSql(process.env.DATABASE_URL);
    const relatorio = [];

    for (const item of dados) {
        const candidatas = await sql`
            SELECT a.id, a.data::text AS data, left(coalesce(a.hora_inicio,a.horario)::text, 5) AS horario,
                coalesce(nullif(a.aluno_nome,''),al.nome_aluno,'') AS aluno,
                coalesce(nullif(a.colegio_nome,''),al.colegio_nome,'') AS colegio,
                coalesce(nullif(a.serie,''),al.serie,'') AS serie, coalesce(p.nome,'') AS professor,
                coalesce(base.nome,u.nome,'') AS unidade,
                coalesce(nullif(to_jsonb(a)->>'sala',''), nullif(to_jsonb(u)->>'sala',''),
                    CASE WHEN base.id IS NOT NULL OR u.nome ILIKE 'online%' THEN u.nome END, '') AS sala
            FROM agendamentos a LEFT JOIN alunos al ON al.id = a.aluno_id
            LEFT JOIN professores p ON p.id = a.professor_id
            LEFT JOIN unidades u ON u.id = a.unidade_id
            LEFT JOIN unidades base ON base.id = u.unidade_presencial_id
            WHERE CASE WHEN ${item.aulaId ?? null}::bigint IS NOT NULL THEN a.id = ${item.aulaId ?? null}::bigint
                ELSE a.data = ${item.data}::date AND left(coalesce(a.hora_inicio, a.horario)::text, 5) = ${item.horario} END`;
        const aulas = item.aulaId ? candidatas : candidatas.filter((aula) =>
            normalizar('aluno', aula.aluno) === normalizar('aluno', item.aluno));
        const aula = aulas[0];
        if (aulas.length !== 1) {
            relatorio.push({ referencia: item.referencia, resultado: aula ? 'ambígua' : 'ausente', aulasR4: aulas.map(({ id }) => id) });
            continue;
        }
        const divergencias = campos.filter((campo) => normalizar(campo, String(aula[campo] ?? '')) !== normalizar(campo, item[campo]));
        relatorio.push({ referencia: item.referencia, aulaR4: aula.id, resultado: divergencias.length ? 'divergente' : 'conferida', divergencias });
    }

    console.log(JSON.stringify(relatorio, null, 2));
    if (relatorio.some(({ resultado }) => resultado !== 'conferida')) process.exitCode = 1;
}

conferir().catch((error) => {
    console.error(error instanceof Error ? error.message : 'Falha na conferência.');
    process.exitCode = 2;
});
