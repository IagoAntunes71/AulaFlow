export const ARQUIVOS_R4 = {
    alunos: { titulo: 'Alunos', tabela: 'alunos', colunas: 'id,nome_aluno,responsavel_id,responsavel_nome,telefone,contato_importado,nascimento,colegio_id,colegio_nome,serie,ativo,modelo_cobranca,criado_em' },
    responsaveis: { titulo: 'Responsáveis', tabela: 'responsaveis', colunas: 'id,nome,telefone,telefone_formatado,email,criado_em' },
    contatos: { titulo: 'Contatos de alunos', tabela: 'r4_contatos_aluno', colunas: 'id,aluno_id,nome,parentesco,telefone,email,observacoes' },
    escolas: { titulo: 'Colégios', tabela: 'colegios', colunas: 'id,nome,aprovado,criado_em' },
    professores: { titulo: 'Professores', tabela: 'professores', colunas: 'id,nome,clin_care_id,grupo_professor,unidade_id,materias,materias_series,ativo' },
    unidades: { titulo: 'Unidades e salas da agenda', tabela: 'unidades', colunas: 'id,nome,clin_care_id,sala,sala_id,unidade_presencial_id,ativa' },
    aulas: { titulo: 'Aulas, observações e feedback', tabela: 'agendamentos', colunas: 'id,aluno_id,aluno_nome,colegio_nome,serie,professor_id,unidade_id,sala,sala_id,materia,data,hora_inicio,horario,hora_fim,duracao_minutos,modalidade,status,observacoes,feedback_professor,modelo_cobranca,reserva_sem_cobertura_por,criado_por_nome,criado_em,excluido_em' },
    historico: { titulo: 'Histórico de atendimento', tabela: 'r4_agendamento_historico', colunas: 'id,agendamento_id,acao,responsavel,campos,criado_em' },
    auditoria: { titulo: 'Auditoria de alterações', tabela: 'r4_auditoria', colunas: 'id,entidade,registro_id,acao,ator,ocorrido_em,anterior,atual' },
    anexos: { titulo: 'Referências aos anexos', tabela: 'r4_agendamento_anexos', colunas: 'id,agendamento_id,nome,tamanho,criado_em' },
    bloqueios: { titulo: 'Bloqueios de agenda', tabela: 'r4_bloqueios_agenda', colunas: 'id,professor_id,unidade_id,data,hora_inicio,hora_fim,motivo,descricao,origem,criado_por_nome,atualizado_em' },
    excecoes: { titulo: 'Exceções de bloqueio', tabela: 'r4_excecoes_bloqueio', colunas: 'id,professor_id,solicitado_por,solicitado_em,datas,inicio,fim,motivo,descricao,estado,decidido_por,decidido_nome,decidido_em' },
    cobrancas: { titulo: 'Cobranças e baixas (centavos)', tabela: 'r4_cobrancas', colunas: 'id,aluno_id,modelo,competencia,vencimento,estado,total,referencia,pago_em,data_pagamento,operador' },
    itens: { titulo: 'Valores por aula (centavos)', tabela: 'r4_cobranca_aulas', colunas: 'cobranca_id,aula_id,avulso,valor' },
    creditos: { titulo: 'Movimentos de crédito (centavos)', tabela: 'r4_creditos_movimentos', colunas: 'id,aluno_id,tipo,delta,valor,aula_id,operador,referencia,nota,criado_em' },
    cobertura: { titulo: 'Cobertura financeira das aulas', tabela: 'r4_creditos_aula', colunas: 'aula_id,aluno_id,valor,estado' },
    reposicoes: { titulo: 'Autorizações de reposição', tabela: 'r4_creditos_reposicoes', colunas: 'movimento_id,aula_id,autorizado_por,criado_em' },
    recepcao: { titulo: 'Registros da recepção', tabela: 'r4_recepcao_registros', colunas: 'agendamento_id,categoria,convenio,evento,entrada,saida,atualizado_por,atualizado_em' },
} as const;

export function gerarCsvR4(colunas: string[], linhas: Record<string, unknown>[]) {
    const celula = (valor: unknown) => {
        if (valor == null) return '""';
        let texto = typeof valor === 'object' ? JSON.stringify(valor) : String(valor);
        if (typeof valor === 'string' && /^[\s\uFEFF]*[=+\-@\t\r\n]/u.test(texto)) texto = "'" + texto;
        return '"' + texto.replaceAll('"', '""') + '"';
    };
    return '\uFEFF' + [colunas.map(celula).join(';'), ...linhas.map((linha) =>
        colunas.map((coluna) => celula(linha[coluna])).join(';'))].join('\r\n') + '\r\n';
}
