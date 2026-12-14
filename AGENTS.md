# REGRAS DO PROJETO — AGENDA FUNCIONAL R4 (R4 ENSINA)

Sistema de gestão escolar e agendamento (Next.js, TypeScript, Tailwind CSS, Framer Motion) inspirado no Clin.care, com suporte a Tema Claro e Tema Escuro (`#0B0F19`, `#151E32`, `#38BDF8`, `#0284C7`).

## 1. MODO DE EXECUÇÃO E CONTROLE GIT (OBRIGATÓRIO)
- Edite os arquivos diretamente na pasta local do projeto de forma cirúrgica (apenas os arquivos necessários para a tarefa).
- **NUNCA** execute comandos Git (`git add`, `git commit`, `git push`, `git checkout`, criação de branches) nem altere configurações de repositório. Eu mesmo reviso e faço o commit manualmente no IntelliJ.
- Ao concluir as alterações nos arquivos, informe quais arquivos foram modificados, sugira a mensagem de commit e liste resumidamente onde foram aplicadas microtransições e efeitos novos no design.

## 2. TRAVAS VISUAIS JÁ CONSOLIDADAS (NÃO REVERTER)
- **Cards do Mapa do Dia (Proibido Transparência):** Use **cores 100% sólidas e opacas** conforme o status cadastrado (ex: verde sólido `#9EE88B` para Confirmado, ciano sólido `#00E5FF` para Agendado) com texto escuro nítido (`text-slate-950`, `antialiased`, `tabular-nums`). É proibido usar fundos pastéis lavados ou com opacidade (`/95`, `/80`, `bg-emerald-100`, `bg-sky-100`).
- **Layout dos Cards na Grade:**
    - Colunas de professores com largura fixa uniforme (`272px`), dividindo o espaço internamente (`100% / N`) apenas em aulas simultâneas.
    - Aula individual de **100 min**: 4 linhas com ícones (Horário, Aluno · Colégio · Série, Matéria, Unidade).
    - Aula individual de **50 min**: 3 linhas nítidas sem linha de unidade (Horário, Aluno · Colégio · Série, Matéria).
    - Aulas simultâneas (`2` ou `3+`): layout compacto sem ícones internos, horário em 1 única linha (`HH:mm–HH:mm`), badge destacado (`100 X`, `50 X`, `100`, `50`) e tooltip completo no hover.
- **Comportamento do Mapa do Dia & Modais:**
    - **Nunca** abrir automaticamente o drawer `Histórico do atendimento` após excluir, transferir ou editar aulas (abrir somente ao clicar no botão de histórico dentro do modal da aula).
    - Exibir a notificação flutuante azul-marinho (`#0A3668`) no canto superior direito apenas ao transferir professor, excluir aula ou editar dados da aula (nunca ao mudar apenas o status).
    - Manter a trava contra reset automático por polling dentro do Modal de Novo Agendamento, ordenação alfabética A→Z dos alunos (`#` após Z), últimas 5 aulas do aluno, seleção de turma em grupo e controle de saldo de pacotes.
    - Matéria *Acompanhamento Escolar* excluída permanentemente.

## 3. MOTION DESIGN E MICROINTERAÇÕES
- Em novos componentes ou refatorações de interface, aplique transições fluidas com Framer Motion (`transform` e `opacity`, 60 FPS, `prefers-reduced-motion`, sem reexecutar animações de entrada a cada polling).
- Tons avermelhados são proibidos na identidade geral, sendo **permitidos exclusivamente** para bloqueios de agenda, exclusões e alertas de pacote esgotado.
- **Trava da Grade (Obrigatório):** NUNCA anime propriedades de geometria (`top`, `height`, `width` ou `position`) nos cards de aula dentro da grade do Mapa do Dia.
- **Preservação Funcional:** Nunca altere APIs, regras de negócio, cálculos de repasse (`100`, `100 X`, `50`, `50 X`), autenticação ou integrações ao aplicar ajustes visuais.