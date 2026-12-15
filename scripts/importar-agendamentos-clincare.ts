import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { config } from 'dotenv';
import { criarSql } from '../src/lib/db-postgres';

type Cadastro = { id: number; nome: string };
type Aluno = Cadastro & { colegio: string; serie: string };
type Aula = {
    data: string; inicio: string; duracao: number; materia: string; status: string;
    aluno_id: number | null; professor_id: number | null; unidade_id: number | null;
    colegio: string; serie: string;
};

const statusAceitos = ['agendado', 'confirmado', 'realizado', 'cancelado', 'desmarcado', 'desmarcado_com_cobranca', 'desmarcado_sem_cobranca'];
const normalizar = (valor: string) => valor.normalize('NFD').replace(/\p{M}/gu, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const nomePessoa = (valor: string) => normalizar(valor).replace(/^(?:(?:novo|\d+) )+/, '');
const statusOrigem: Record<string, string> = {
    realizado: 'realizado', cancelado: 'cancelado', agendado: 'agendado',
    confirmado: 'confirmado', 'desmarcado sem cobranca': 'desmarcado_sem_cobranca',
    'desmarcado com cobranca': 'desmarcado_com_cobranca', remanejado: 'cancelado',
};

const professoresClinCare = new Map([
    ['allan rodrigues', 560],
    ['fabricioleao dos santos', 565],
    ['marcusamaral', 565],
]);

function identificarProfessor(nome: string, professores: Cadastro[]) {
    const id = professoresClinCare.get(nomePessoa(nome));
    if (id === undefined) return identificar(nome, professores, nomePessoa);
    return professores.some(professor => professor.id === id &&
        (id === 565 ? normalizar(professor.nome) === 'professor inativo' : nomePessoa(professor.nome) === 'allan rodrigues'))
        ? id : null;
}

function identificar(nome: string, cadastros: Cadastro[], chave: (nome: string) => string) {
    const busca = chave(nome);
    const encontrados = busca ? cadastros.filter(item => chave(item.nome) === busca) : [];
    return encontrados.length === 1 ? encontrados[0].id : null;
}

function dataValida(data: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return false;
    const date = new Date(data + 'T00:00:00Z');
    const hoje = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date());
    return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === data && data < hoje;
}

function validar(aula: Aula, alunos: Cadastro[], professores: Cadastro[], unidades: Cadastro[]) {
    const pendencias: string[] = [];
    if (!dataValida(aula.data)) pendencias.push('Data inválida ou fora do histórico');
    if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(aula.inicio)) pendencias.push('Horário inválido');
    else {
        const [hora, minuto] = aula.inicio.split(':').map(Number);
        if (hora * 60 + minuto + aula.duracao >= 1440) pendencias.push('A aula cruza a meia-noite');
    }
    if (!Number.isInteger(aula.duracao) || aula.duracao < 50 || aula.duracao % 50 !== 0) pendencias.push('Duração fora dos blocos de 50 e 100 minutos');
    if (!statusAceitos.includes(aula.status)) pendencias.push('Revisar status');
    if (!aula.materia.trim() || aula.materia.includes('\ufffd')) pendencias.push('Revisar matéria');
    if (!alunos.some(item => item.id === aula.aluno_id)) pendencias.push('Vincular aluno');
    if (!professores.some(item => item.id === aula.professor_id)) pendencias.push('Vincular professor');
    if (!unidades.some(item => item.id === aula.unidade_id)) pendencias.push('Vincular sala/unidade');
    return pendencias;
}

async function executar() {
    const [modo, arquivo, revisao] = process.argv.slice(2);
    if (!['prever', 'aplicar'].includes(modo) || !arquivo || (modo === 'prever' && !revisao)) {
        throw new Error('Use prever <arquivo.pdf> <revisao.json> ou aplicar <revisao.json>.');
    }
    config({ path: '.env.local', quiet: true });
    if (!process.env.DATABASE_URL) throw new Error('Configure DATABASE_URL em .env.local.');
    const sql = criarSql(process.env.DATABASE_URL);
    const [alunos, professores, unidades] = await sql.transaction([
        sql`SELECT id, nome_aluno AS nome, coalesce(colegio_nome, '') AS colegio, coalesce(serie, '') AS serie FROM alunos`,
        sql`SELECT id, nome FROM professores`,
        sql`SELECT id, nome FROM unidades`,
    ]) as [Aluno[], Cadastro[], Cadastro[]];

    if (modo === 'prever') {
        const pdf = execFileSync(process.platform === 'win32' ? 'python' : 'python3',
            [resolve('scripts/ler-agendamentos-clincare.py'), resolve(arquivo)], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
        const linhas = JSON.parse(pdf) as Array<Record<string, string>>;
        const aulas = linhas.map((origem, index) => {
            const [dia, mes, ano] = origem.dia.split('/');
            const alunoId = identificar(origem.paciente, alunos, nomePessoa);
            const aluno = alunos.find(item => item.id === alunoId);
            const status = statusOrigem[normalizar(origem['status de atendimento'])] || '';
            const aula: Aula = {
                data: [ano, mes, dia].join('-'), inicio: origem.horario, duracao: Number(origem.duracao),
                materia: origem.servico, status,
                aluno_id: alunoId,
                professor_id: identificarProfessor(origem.profissional, professores),
                unidade_id: identificar(origem.sala, unidades, normalizar),
                colegio: aluno?.colegio ?? '', serie: aluno?.serie ?? '',
            };
            const pendencias = validar(aula, alunos, professores, unidades);
            return { linha: index + 1, aprovar: pendencias.length === 0, pendencias, origem, aula };
        });
        writeFileSync(revisao, JSON.stringify({ aulas, cadastros: { alunos, professores, unidades } }, null, 2), { flag: 'wx' });
        console.log(`${aulas.length} linhas lidas. ${aulas.filter(item => !item.aprovar).length} aguardam revisão. Nenhuma aula gravada.`);
        return;
    }

    const { aulas } = JSON.parse(readFileSync(arquivo, 'utf8').replace(/^\uFEFF/, '')) as {
        aulas: Array<{ linha: number; aprovar: boolean; aula: Aula }>;
    };
    const aprovadas = aulas.filter(item => item.aprovar === true);
    for (const { linha, aula } of aprovadas) {
        const pendencias = validar(aula, alunos, professores, unidades);
        if (pendencias.length) throw new Error(`Linha ${linha}: ${pendencias.join(', ')}.`);
    }
    if (!aprovadas.length) throw new Error('Nenhuma aula aprovada.');
    const [, , , , inseridas] = await sql.transaction([
        sql`LOCK TABLE agendamentos IN ACCESS EXCLUSIVE MODE`,
        sql`DO $$
        DECLARE item record;
        BEGIN
            FOR item IN SELECT tgname FROM pg_trigger
                WHERE tgrelid = 'agendamentos'::regclass AND NOT tgisinternal
                  AND tgenabled <> 'D' AND (tgtype & 4) = 4 AND tgname NOT IN ('r4_auditoria_evento', 'r4_agendamento_auditoria')
            LOOP
                IF item.tgname NOT IN ('r4_push_evento_agenda', 'r4_creditos_agenda',
                    'r4_comprometer_credito_nova_aula', 'r4_notificar_agendamento_portal',
                    'r4_publicar_aviso_feedback') THEN
                    RAISE EXCEPTION 'Gatilho de inclusão não verificado: %', item.tgname;
                END IF;
            END LOOP;
        END $$`,
        sql`CREATE TEMP TABLE r4_gatilhos_importacao ON COMMIT DROP AS
            SELECT tgname, tgenabled FROM pg_trigger WHERE tgrelid = 'agendamentos'::regclass
              AND NOT tgisinternal AND tgenabled <> 'D' AND (tgtype & 4) = 4
              AND tgname NOT IN ('r4_auditoria_evento', 'r4_agendamento_auditoria')`,
        sql`DO $$
        DECLARE item record;
        BEGIN
            FOR item IN SELECT * FROM r4_gatilhos_importacao LOOP
                EXECUTE format('ALTER TABLE agendamentos DISABLE TRIGGER %I', item.tgname);
            END LOOP;
        END $$`,
        sql`WITH dados AS (
            SELECT * FROM jsonb_to_recordset(${JSON.stringify(aprovadas.map(item => item.aula))}::jsonb)
            AS r(data date, inicio time, duracao int, materia text, status text,
                aluno_id int, professor_id int, unidade_id int)
        ), unicos AS (
            SELECT DISTINCT ON (data, inicio, aluno_id, professor_id, unidade_id, materia, duracao, status) *
            FROM dados ORDER BY data, inicio, aluno_id, professor_id, unidade_id, materia, duracao, status
        )
        INSERT INTO agendamentos (data, hora_inicio, hora_fim, duracao_minutos, materia, status,
            aluno_id, aluno_nome, professor_id, unidade_id, colegio_nome, serie, criado_por_nome)
        SELECT d.data, d.inicio, d.inicio + make_interval(mins => d.duracao), d.duracao,
            d.materia, d.status, d.aluno_id, a.nome_aluno, d.professor_id, d.unidade_id,
            coalesce(a.colegio_nome, ''), coalesce(a.serie, ''), 'Importação histórica Clin Care'
        FROM unicos d JOIN alunos a ON a.id = d.aluno_id
        WHERE NOT EXISTS (
            SELECT 1 FROM agendamentos e WHERE e.data = d.data
              AND coalesce(e.hora_inicio, e.horario) = d.inicio
              AND e.aluno_id = d.aluno_id AND e.professor_id = d.professor_id
              AND e.unidade_id = d.unidade_id AND e.excluido_em IS NULL
              AND (e.status = d.status OR (e.status NOT IN ('cancelado','desmarcado','desmarcado_com_cobranca','desmarcado_sem_cobranca')
                  AND d.status NOT IN ('cancelado','desmarcado','desmarcado_com_cobranca','desmarcado_sem_cobranca')))
        )
        ORDER BY d.data, d.inicio, d.aluno_id, d.professor_id, d.unidade_id
        RETURNING id`,
        sql`DO $$
        DECLARE item record;
        BEGIN
            FOR item IN SELECT * FROM r4_gatilhos_importacao LOOP
                EXECUTE format('ALTER TABLE agendamentos ENABLE %s TRIGGER %I',
                    CASE item.tgenabled WHEN 'A' THEN 'ALWAYS' WHEN 'R' THEN 'REPLICA' ELSE '' END, item.tgname);
            END LOOP;
        END $$`,
    ]);
    console.log(`${inseridas.length} aulas inseridas.`);
}

executar().catch((erro: unknown) => {
    console.error(erro instanceof Error ? erro.message : 'Falha na importação.');
    process.exitCode = 1;
});



