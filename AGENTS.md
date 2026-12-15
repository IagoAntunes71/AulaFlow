# MODO DE EXECUÇÃO E ENTREGA (OBRIGATÓRIO)

**Controle Git:** Nunca execute comandos Git (`git add`, `git commit`, `git push`, `git checkout`, criação de branches) nem altere configurações do repositório. Eu mesmo testo localmente e faço o commit manualmente no IntelliJ.

**Como aplicar as alterações:**
1. **Quando houver acesso à pasta local (`Agenda R4 Oficial`):** Edite os arquivos **diretamente no disco** de forma cirúrgica (apenas os arquivos necessários para a tarefa). **NÃO gere arquivo `.zip`** quando puder alterar os arquivos locais diretamente.
2. **Apenas em chats na nuvem (sem acesso direto à pasta local):**
  - Mudanças minúsculas (até 15 linhas): envie APENAS o trecho exato alterado direto no chat, indicando onde substituir, sem reescrever o arquivo inteiro e sem gerar `.zip`.
  - Mudanças maiores (várias partes de um arquivo, múltiplos arquivos ou novos componentes): gere um arquivo `.zip` contendo APENAS os arquivos modificados/criados na estrutura exata de pastas (`src/...`).

---

# TRAVAS VISUAIS E DE NEGÓCIO JÁ CONSOLIDADAS (NÃO REVERTER)

Ao modificar qualquer arquivo do sistema (AulaFlow / Agenda Funcional R4), preserve rigorosamente o que já está consolidado, salvo pedido explícito em contrário:

- **Cores 100% Sólidas nos Cards do Mapa do Dia (Proibido Transparência):** Todos os cards de aula na grade DEVEM usar cores sólidas e opacas conforme o status cadastrado (ex: verde sólido `#9EE88B` para Confirmado, ciano sólido `#00E5FF` para Agendado) com texto escuro de alto contraste (`text-slate-950`, `antialiased`, `tabular-nums`). É proibido usar fundos pastéis lavados ou com opacidade (`/95`, `/80`, `bg-emerald-100`, `bg-sky-100`).
- **Layout dos Cards na Grade:**
  - Colunas de professores com largura fixa uniforme (`272px`), dividindo o espaço internamente (`100% / N`) apenas em aulas simultâneas.
  - Aula individual de **100 min**: 4 linhas com ícones (Horário, Aluno · Colégio · Série, Matéria, Unidade).
  - Aula individual de **50 min**: 3 linhas nítidas sem linha de unidade (Horário, Aluno · Colégio · Série, Matéria).
  - Aulas simultâneas (`2` ou `3+`): layout compacto sem ícones internos, horário em 1 única linha (`HH:mm–HH:mm`), badge destacado para `100 X` / `50 X` / `100` / `50` e tooltip completo no hover.
  - Pré-visualização (ghost card) ao arrastar aula recalcula o horário inicial e final em tempo real (`início + duração`) em incrementos de 10 minutos.
- **Regras Operacionais & Financeiras:**
  - **Histórico do atendimento:** Nunca abrir automaticamente após excluir, transferir ou editar aulas (abrir somente ao clicar no botão de histórico dentro do modal da aula).
  - **Notificação flutuante (`#0A3668`):** Exibir no canto superior direito apenas ao transferir professor, excluir aula ou editar dados da aula (nunca ao mudar apenas o status).
  - **Pacotes de aulas:** Equivalência proporcional à duração (`1 aula do pacote = 100 min`; aula de `50 min = 0,5 aula`), exibindo saldo no Modal de Novo Agendamento, nos cards de Alunos e no Fechamento por Aluno.
  - **Modal de Novo Agendamento:** Manter trava contra reset por polling, ordenação alfabética A→Z dos alunos (`#` após Z), últimas 5 aulas do aluno e seleção de turma em grupo. Matéria *Acompanhamento Escolar* excluída permanentemente.

---

# DIRETRIZ GLOBAL — MOTION DESIGN, ANIMAÇÕES E MICROINTERAÇÕES

Sempre que criar, modificar ou refatorar qualquer arquivo relacionado ao front-end do AulaFlow / Agenda Funcional R4, implemente transições, animações e microinterações modernas, fluidas e naturais. As animações fazem parte da identidade visual do sistema, não são opcionais.

## 1. Tecnologias
- Utilizar Motion (Framer Motion) para animações complexas, transições de layout e gerenciamento de entrada e saída de componentes (`AnimatePresence`, `layoutId`).
- Utilizar Tailwind CSS e CSS nativo para transições simples.
- Centralizar configurações de animação em componentes e presets reutilizáveis, evitando dependências redundantes.

## 2. Animações obrigatórias (quando pertinente)
- **Transições entre páginas e abas:** entrada e saída suave com fade, deslocamento e transições de layout.
- **Cards:** aparecimento progressivo, expansão fluida e respostas sutis ao passar o mouse.
- **Botões:** feedback visual ao clicar, pequenas alterações de escala e transições suaves de cores.
- **Modais e Bottom Sheets:** abertura com fade e escala progressiva / deslize natural com escurecimento suave do fundo.
- **Menus, dropdowns e Sidebar:** expansão, recolhimento e transições suaves de largura/visibilidade.
- **Navegação inferior:** movimentação fluida do indicador da aba selecionada.
- **Listagens e Filtros:** entrada escalonada (`stagger`) e reorganização animada sem mudanças bruscas.
- **Indicadores numéricos, gráficos e Skeleton loading:** transição progressiva entre valores e carregamento suave.
- **Notificações e Alternância de tema:** entrada/saída animadas e transição harmoniosa entre Tema Claro e Tema Escuro (`#0B0F19`, `#151E32`, `#38BDF8`, `#0284C7`).

## 3. Padrão de movimento e Duração
- Inspirado em Apple, Linear e Stripe: priorizar spring physics, layout animations, shared layout transitions, stagger animations e curvas naturais de aceleração/desaceleração.
- Referências de duração: microinterações (`100–200 ms`), botões (`150–250 ms`), cards/menus (`200–350 ms`), modais/bottom sheets (`250–400 ms`), páginas (`250–450 ms`), stagger (`30–60 ms`).

## 4. Performance e acessibilidade
- Priorizar `transform` e `opacity` (60 FPS), evitar reflow desnecessário e respeitar `prefers-reduced-motion`.
- Garantir compatibilidade mobile, desktop, Safari e iOS, sem comprometer SSR/hidratação do Next.js, sem atrasar ações do usuário e sem reexecutar animações de entrada a cada polling.

## 5. Identidade visual e Preservação funcional
- Respeitar a paleta azul e ciano oficial nos temas claro e escuro. Tons marrons ou avermelhados são proibidos como identidade visual geral, sendo **permitidos exclusivamente** para bloqueios de agenda, exclusões/cancelamentos e alertas de pacote esgotado.
- **Trava de Segurança da Grade (Obrigatório):** NUNCA anime propriedades de geometria (`top`, `height`, `width` ou `position`) nos cards de aula dentro da grade do Mapa do Dia, para não interferir nem atrasar o cálculo exato de duração e encaixe dos horários.
- **Preservação das funcionalidades:** É terminantemente proibido alterar, remover ou comprometer APIs, regras de negócio, cálculos de repasse (`100`, `100 X`, `50`, `50 X`), estados, permissões, autenticação ou integrações existentes ao implementar melhorias visuais.

## 6. Finalização (Obrigatório)
- Após cada implementação, informe os arquivos alterados, apresente a sugestão dos comandos `git add`, `git commit` e `git push` e, logo abaixo, explique resumidamente em tópicos onde você aplicou microtransições e efeitos novos no design do sistema para eu validar se condiz com o que quero para o projeto.