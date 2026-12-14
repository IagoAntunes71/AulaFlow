import { sql } from './db';
import { materiaBase } from './materia-aula';
import { dadosCaixa, type AulaCaixa, type LancamentoCaixa, type TipoCaixa } from './fluxo-caixa';

type AulaDb = AulaCaixa & {
    modalidade: string | null;
    pagamentoId: string | null;
    acompanhamento: boolean;
    modelo: string;
    criado: string;
    descritivo: string;
    entrada: string;
    saida: string;
    competencia: string;
    valorRepasse: number;
};

export async function aulasCaixa(meses: string[], alunoId: number | null, ids: number[], semRepasse: boolean) {
    const filas = await sql`
        SELECT a.id::int, a.aluno_id AS "alunoId", coalesce(al.nome_aluno,a.aluno_nome) AS aluno,
            coalesce(p.nome, 'Professor') AS professor, a.materia, d.duracao, a.data::text AS data,
            coalesce(a.status,'confirmado') AS status, coalesce(a.acompanhamento,false) AS acompanhamento, a.modelo_cobranca AS modelo, a.modalidade_pagamento AS modalidade,
            coalesce((a.criado_em AT TIME ZONE 'America/Bahia')::date, a.data)::text AS criado,
            concat_ws(' · ', coalesce(al.nome_aluno,a.aluno_nome), nullif(coalesce(al.serie,a.serie),''),
                nullif(coalesce(al.colegio_nome,a.colegio_nome),'')) AS descritivo,
            a.pagamento_antecipado_id::text AS "pagamentoId",
            to_char(a.data,'YYYY-MM') AS competencia,
            coalesce(f.valor, CASE WHEN a.modalidade_pagamento = 'prepago_sem_cobertura'
                THEN round(r4_valor_aula_centavos(d.duracao)::numeric * least(a.minutos_sem_cobertura, d.duracao) / d.duracao)::int
                ELSE r4_valor_aula_centavos(d.duracao) END) AS valor,
            CASE WHEN f.estado = 'pago' THEN 'baixado' ELSE coalesce(r.entrada,'pendente') END AS entrada,
            coalesce(r.saida,'pendente') AS saida,
            CASE WHEN p.id IS NULL OR (a.status = 'desmarcado_com_cobranca' AND ${semRepasse})
                THEN 0 ELSE r4_repasse_centavos(a,p) END AS "valorRepasse"
        FROM agendamentos a LEFT JOIN alunos al ON al.id = a.aluno_id
        LEFT JOIN professores p ON p.id = a.professor_id
        LEFT JOIN r4_recepcao_registros r ON r.agendamento_id = a.id
        CROSS JOIN LATERAL (SELECT r4_minutos_aula_pacote(a.duracao_minutos, coalesce(a.hora_inicio,a.horario),a.hora_fim) AS duracao) d
        LEFT JOIN LATERAL (
            SELECT c.estado, i.valor FROM r4_cobranca_aulas i
            JOIN r4_cobrancas c ON c.id = i.cobranca_id
            WHERE i.aula_id = a.id AND c.estado <> 'cancelado' ORDER BY c.id DESC LIMIT 1
        ) f ON true
        WHERE a.excluido_em IS NULL
          AND coalesce(a.status,'confirmado') IN ('agendado','reservado','pendente','confirmado','realizado','concluido','desmarcado_com_cobranca')
          AND (a.id = ANY(${ids}::bigint[]) OR a.aluno_id = ${alunoId}
            OR a.data <@ ANY(ARRAY(SELECT daterange(m::date, (m::date + interval '1 month')::date)
                                  FROM unnest(${meses}::text[]) AS m)))
        ORDER BY a.data, a.id
    ` as AulaDb[];
    return filas.map(aula => ({ ...aula, materia: materiaBase(aula.materia) || aula.materia }));
}

type Persistido = {
    id: string; tipo: TipoCaixa; data: string; criacao: string; versao: number;
    dados: LancamentoCaixa; ids: number[]; arquivos: LancamentoCaixa['arquivos'];
};

function avancarMes(mes: string, delta: number) {
    const dia = new Date(mes + '-01T12:00:00Z');
    dia.setUTCMonth(dia.getUTCMonth() + delta);
    return dia.toISOString().slice(0, 7);
}

function lancamentoBase(id: string, tipo: TipoCaixa, data: string, competencia: string): LancamentoCaixa {
    return {
        ...dadosCaixa(tipo), id, tipo, data, criacao: data, competencia, versao: 0, origem: 'manual',
        arquivos: [], itensOrigem: [], aulas: [], aulasOrigem: [], removidas: [],
    };
}

export async function lancamentosCaixa(mes: string, semRepasse: boolean, id?: string) {
    const gravados = await sql`SELECT l.id, l.tipo, l.data::text, l.versao, l.dados,
        (l.criado_em AT TIME ZONE 'America/Bahia')::date::text AS criacao,
        ARRAY(SELECT aula_id::int FROM r4_fluxo_atendimentos WHERE lancamento_id = l.id) AS ids,
        coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'nome',nome)) FROM r4_fluxo_arquivos
                  WHERE lancamento_id = l.id),'[]') AS arquivos
        FROM r4_fluxo_lancamentos l
        WHERE l.id = ${id ?? null} OR l.data >= ${mes + '-01'}::date
          AND l.data < ${avancarMes(mes, 1) + '-01'}::date
          OR l.dados->>'mesOrigem' = ${mes}` as Persistido[];
    const meses = [...new Set([mes, avancarMes(mes, -1), ...gravados.flatMap(l => [l.dados.competencia, l.dados.mesOrigem ?? l.data.slice(0, 7)])])].filter(Boolean);
    const [aulas, pacotes, pacotesPix] = await Promise.all([
        aulasCaixa(meses.map(m => m + '-01'), null, gravados.flatMap(l => l.ids), semRepasse),
        sql`SELECT pa.id::text, pa.aluno_id AS "alunoId", pa.competencia::text, pa.aulas, pa.pago_centavos AS valor,
            (pa.criado_em AT TIME ZONE 'America/Bahia')::date::text AS data, pa.tipo_pacote AS tipo,
            concat_ws(' · ', coalesce(al.nome_aluno,r.nome), nullif(al.serie,''), nullif(al.colegio_nome,'')) AS descritivo,
            row_number() OVER (PARTITION BY pa.aluno_id, pa.competencia, pa.tipo_pacote ORDER BY pa.criado_em,pa.id) = 1 AS primeiro
            FROM r4_pacotes_atendimento pa JOIN responsaveis r ON r.id = pa.responsavel_id
            LEFT JOIN alunos al ON al.id = pa.aluno_id
            WHERE pa.excluida_em IS NULL AND
                (pa.competencia = ANY(${meses.map(m => m + '-01')}::date[])
                OR to_char(pa.criado_em AT TIME ZONE 'America/Bahia','YYYY-MM') = ANY(${meses}::text[]))
            ORDER BY pa.criado_em, pa.id`,
        sql`SELECT px.txid, px.competencia::text, px.aulas, px.valor_centavos AS valor,
            (px.pago_em AT TIME ZONE 'America/Bahia')::date::text AS data, r.nome AS descritivo
            FROM r4_pix_pacotes px JOIN responsaveis r ON r.id = px.responsavel_id
            WHERE px.pago_em IS NOT NULL AND
                to_char(px.pago_em AT TIME ZONE 'America/Bahia','YYYY-MM') = ANY(${meses}::text[])`,
    ]);
    const mapa = new Map<string, LancamentoCaixa>();
    const porId = new Map(aulas.map(aula => [aula.id, aula]));
    const incluir = (l: LancamentoCaixa, aula: AulaCaixa) => {
        l.aulas.push(aula);
        l.aulasOrigem.push(aula.id);
    };
    for (const aula of aulas) {
        if (aula.saida !== 'isento' && aula.valorRepasse > 0) {
            const chave = 'repasse:' + aula.id;
            const l = lancamentoBase(chave, 'saida', aula.data, aula.competencia);
            Object.assign(l, { descritivo: 'Repasse · ' + aula.professor, origem: 'saida',
                status: aula.saida === 'baixado' ? 'pago' : 'aberto', criacao: aula.criado });
            incluir(l, { ...aula, valor: aula.valorRepasse, statusFinanceiro: l.status });
            mapa.set(chave, l);
        }
        const descoberta = aula.modalidade === 'prepago_sem_cobertura';
        if (aula.acompanhamento || aula.entrada === 'isento' || (!descoberta && aula.modelo !== 'pos_pago')) continue;
        const vencimento = avancarMes(aula.competencia, 1) + '-01';
        const data = descoberta ? aula.competencia + '-01' : vencimento;
        const chave = descoberta ? 'reserva' : 'boleto';
        const grupo = chave + ':' + (aula.alunoId ?? 'a' + aula.id) + ':' + aula.competencia;
        const status = aula.entrada === 'baixado' ? 'pago' : 'aberto';
        const l = mapa.get(grupo) ?? {
            ...lancamentoBase(grupo, 'entrada', data, aula.competencia),
            origem: descoberta ? 'sem_cobertura' as const : 'boleto' as const,
            metodo: descoberta ? 'sem_cobertura' as const : 'boleto' as const,
            alunoId: aula.alunoId, fonte: aula.alunoId ? 'Aluno' as const : 'Avulso' as const,
            descritivo: aula.descritivo, criacao: aula.criado, status,
        };
        if (status === 'aberto') l.status = 'aberto';
        incluir(l, { ...aula, statusFinanceiro: status });
        mapa.set(grupo, l);
    }
    for (const pacote of pacotes) {
        const competencia = pacote.competencia.slice(0, 7);
        const chave = 'pacote:' + pacote.id;
        const l = lancamentoBase(chave, 'entrada', pacote.data, competencia);
        Object.assign(l, { alunoId: pacote.alunoId, fonte: pacote.alunoId ? 'Aluno' : 'Avulso', status: 'pago',
            metodo: 'pacote', origem: 'antecipado', descritivo: pacote.descritivo });
        l.itensOrigem = [{ descricao: pacote.tipo === 'avulso' ? 'Aula avulsa antecipada' : 'Pacote de ' + pacote.aulas + ' aulas',
            quantidade: 1, valor: pacote.valor }];
        if (pacote.alunoId && pacote.tipo === 'pacote') {
            for (const aula of aulas) {
                if (aula.alunoId === pacote.alunoId && aula.competencia === competencia && aula.modalidade === 'pacote' &&
                    (aula.pagamentoId === pacote.id || pacote.primeiro && !aula.pagamentoId)) {
                    incluir(l, { ...aula, valor: 0 });
                }
            }
        }
        if (pacote.tipo === 'avulso') {
            for (const aula of aulas.filter(aula => aula.pagamentoId === pacote.id)) incluir(l, { ...aula, valor: 0 });
        }
        mapa.set(chave, l);
    }
    for (const pacote of pacotesPix) {
        const chave = 'pix:' + pacote.txid;
        const l = lancamentoBase(chave, 'entrada', pacote.data, pacote.competencia.slice(0, 7));
        Object.assign(l, { status: 'pago', metodo: 'pix', origem: 'antecipado', descritivo: pacote.descritivo });
        l.itensOrigem = [{ descricao: pacote.aulas === 1 ? 'Aula avulsa antecipada' : 'Pacote de ' + pacote.aulas + ' aulas',
            quantidade: 1, valor: pacote.valor }];
        mapa.set(chave, l);
    }
    const donos = new Map<string, string>();
    const vinculos = await sql`SELECT lancamento_id,tipo,aula_id::int FROM r4_fluxo_atendimentos
        WHERE aula_id = ANY(${aulas.map(aula => aula.id)}::bigint[])`;
    for (const l of vinculos) donos.set(l.tipo + ':' + l.aula_id, l.lancamento_id);
    for (const l of gravados) {
        for (const aulaId of l.ids) donos.set(l.tipo + ':' + aulaId, l.id);
    }
    for (const [chave, l] of mapa) {
        l.aulas = l.aulas.filter(aula => !donos.has(l.tipo + ':' + aula.id) || donos.get(l.tipo + ':' + aula.id) === chave);
    }
    for (const salvo of gravados) {
        const base = mapa.get(salvo.id);
        const l = { ...lancamentoBase(salvo.id, salvo.tipo, salvo.data, salvo.data.slice(0, 7)), ...salvo.dados,
            id: salvo.id, tipo: salvo.tipo, data: salvo.data, versao: salvo.versao, arquivos: salvo.arquivos,
            criacao: base?.criacao || salvo.criacao, itensOrigem: base?.itensOrigem ?? [],
            aulasOrigem: base?.aulasOrigem ?? [], aulas: base?.aulas.filter(aula => !salvo.dados.removidas.includes(aula.id)) ?? [],
        };
        for (const aulaId of salvo.ids) {
            const aula = porId.get(aulaId);
            if (!aula || l.aulas.some(item => item.id === aulaId) || base?.aulasOrigem.includes(aulaId)) continue;
            l.aulas.push({ ...aula, valor: l.tipo === 'saida' ? aula.valorRepasse : aula.modalidade === 'pacote' || aula.modalidade === 'avulsa_antecipada' ? 0 : aula.valor });
        }
        mapa.set(l.id, l);
    }
    return [...mapa.values()].filter(l => id ? l.id === id : l.data.startsWith(mes) &&
        (l.versao > 0 || l.aulas.length || l.itensOrigem.length));
}
