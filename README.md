This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Atualização para a agenda nativa do R4

1. Faça um backup do banco atual e teste a atualização em uma cópia do banco.
2. Antes de publicar o código, execute `migrations/001-agenda-nativa.sql` no banco PostgreSQL usado pelo R4, pelo editor SQL do Neon ou com `psql -v ON_ERROR_STOP=1 -f migrations/001-agenda-nativa.sql`, usando a conexão do ambiente de destino.
3. Aponte `DATABASE_URL` para o banco migrado e suba a aplicação. Para homologar, use `npm run dev` e confirme criação, remarcação e cancelamento com um aluno de teste no Portal. Confira a mesma aula no Mapa do Dia, na Recepção e no resumo semanal.
4. Revise se o GitHub mostra apenas execução manual para os quatro workflows históricos. Deixe o robô histórico fora da operação diária.

A migração preserva os históricos, converte o agrupamento de professores entre unidades em uma chave interna e copia apenas os bloqueios manuais para a agenda nativa. Os registros externos anteriores permanecem no banco de origem. A aplicação continua usando o WhatsApp configurado para notificações e verificação do Portal.

A remarcação altera a aula existente após validar a titularidade, o prazo e o novo horário. A agenda original é liberada quando a transação confirma o novo horário. Abas administrativas abertas em primeiro plano atualizam os dados a cada cinco segundos.

Mantenha o `.env.local` original e as exportações históricas em armazenamento privado. Os scripts antigos estão arquivados e excluídos da compilação da aplicação.

## Modalidade online por unidade e resposta por WhatsApp

Aplique `migrations/002-modalidade-e-confirmacao.sql` no Neon antes de publicar esta versão. Ela pressupõe a migração 001. As cinco unidades derivadas usam o cadastro de professores da unidade presencial de origem.

Configure `R4_URL_PUBLICA` no servidor com a URL pública HTTPS do Portal se o endereço de produção detectado pelo Vercel não for o endereço desejado. O WhatsApp precisa estar ativo e o provedor configurado para mensagens individuais. Para webhook, valide os eventos `aula_agendada`, `responder_aula` e `aula_confirmada`, com o destino em `telefone`. O link recebido pelo responsável abre as ações no R4.

## Lembretes e cancelamentos via DataCrazy

1. Aplique `migrations/005-whatsapp-aulas.sql` antes de publicar os arquivos da etapa 3.
2. Configure no DataCrazy a automação do evento `lembrete_aula`. O destino está em `telefone`, os detalhes em `agendamento` e a chave de deduplicação em `lembreteId`. Se a automação tiver um webhook próprio, salve sua URL em **WhatsApp / Webhook → 4ª URL do Webhook — Lembretes de Aula**. Com o campo vazio, a Agenda tenta a variável `R4_DATACRAZY_LEMBRETE_URL` e depois o webhook principal.
3. Aponte um agendador para `GET /api/interno/lembretes-whatsapp` a cada 5 minutos com `Authorization: Bearer <CRON_SECRET>`. A Agenda busca aulas entre 23 e 24 horas à frente, com um disparo automático por versão da aula. Desative o lembrete antigo de 24 horas no DataCrazy ao ativar este agendamento.
4. Para exibir **Entregue**, configure `R4_DATACRAZY_RETORNO_SECRET` no servidor e envie `POST /api/interno/lembretes-whatsapp` com `Authorization: Bearer <R4_DATACRAZY_RETORNO_SECRET>` e JSON `{"lembreteId":"<id recebido no envio>","status":"entregue"}` quando o CRM confirmar a entrega. Resposta HTTP de sucesso ao disparo significa **Enviado ao CRM**.
5. Os botões existentes continuam chamando `POST /responder-aula`. O retorno de cancelamento mantém `status: "cancelado"` para compatibilidade e traz a classificação em `statusAplicado`. Use `mensagem` na resposta automática e informe no botão ou na mensagem que cancelamentos abaixo do prazo têm cobrança. O comprovante continua em `POST /responder-aula/comprovante`.

O limite exato fica reservado à secretaria até a definição da regra. Em homologação, teste cancelamento antes e depois do prazo, clique repetido, comprovante da confirmação e clique em mensagem anterior à remarcação. Para lembretes, use um contato de teste e confira os estados no detalhe da aula e o disparo no histórico. Uma tentativa de resultado desconhecido permanece registrada sem reenvio automático, pois o CRM pode ter recebido a solicitação.

## Push no Portal do Professor

O envio de novas aulas para hoje ou amanhã começa depois que o Mapa do Dia ou o Portal do Aluno grava o agendamento. A fila também é processada pelo agendador para novas tentativas e para o lembrete da primeira aula do dia.

- O banco precisa ter as migrações `003-push-equipe.sql` e `004-push-aulas-proximas.sql` aplicadas nessa ordem. Se ambas já foram aplicadas, esta atualização dispensa uma nova migração.
- Configure `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` e `VAPID_SUBJECT` no ambiente da Agenda. O professor precisa ativar o push no próprio dispositivo e usar uma conta vinculada ao professor da aula ou ao mesmo grupo de professores.
- Para as novas tentativas e o lembrete diário, chame `GET /api/interno/push` a cada cinco minutos com `Authorization: Bearer <CRON_SECRET>`. O retorno indica quantos avisos foram processados e quantos tiveram pelo menos um aceite do serviço de push.

## Etapa 4 — Área do professor

- Aplique `migrations/006-jornada-professor.sql` antes de publicar. Ela usa as migrações 003, 004 e 005.
- Para receber evoluções, configure no DataCrazy o evento `evolucao_aula`. O destino vem em `telefone`, o texto com os cinco tópicos em `mensagem` e o identificador para deduplicação em `evolucaoId`. Use `R4_DATACRAZY_EVOLUCAO_URL` se o fluxo tiver um webhook próprio. Quando essa variável estiver vazia, a Agenda usa o webhook principal se o provedor estiver em modo Webhook.
- Para registrar a entrega, use `POST /api/interno/evolucoes-whatsapp` com `Authorization: Bearer <R4_DATACRAZY_RETORNO_SECRET>` e JSON `{"evolucaoId":"<id recebido no envio>","status":"entregue"}`. Se o CRM não confirmar a entrega, a Agenda exibe o resultado do envio ao CRM.
- O agendador de push em `GET /api/interno/push` envia o resumo por volta de uma hora antes da primeira aula. Com a migração 008, o professor recebe avisos de inclusão somente na criação de aulas para hoje e amanhã (Mapa ou Portal). Cancelamentos geram push somente pelo botão do DataCrazy; o cron de push processa a fila. Trocas de professor e outras alterações manuais ficam sem aviso. A variável `R4_PUSH_MUDANCAS_AULA` deixou de ser usada.
- Em **Regras e automação**, a antecedência para bloqueio pelo professor vem em **Regra atual**. Depois que o R4 escolher **72 horas** ou **Uma semana**, o professor poderá solicitar exceção dentro do prazo. A equipe autorizada analisa os pedidos e as aulas afetadas em **Mapa do Dia → Solicitações de bloqueio**. Autorizar insere o bloqueio, e as aulas existentes continuam agendadas até a equipe tratá-las.

## Automações de WhatsApp no painel

1. Extraia o ZIP sobre a versão atual (etapa 4). No Neon, aplique `migrations/007-automacoes-whatsapp.sql` no banco usado pela Agenda. A tabela começa vazia e o padrão preserva o fluxo existente. Publique a atualização e entre com uma conta de administrador.
2. Em **Visão Geral → Automações**, abra **Confirmação de agendamento**, edite o texto e confira a prévia. Selecione **Testar com um número**, informe o WhatsApp de teste com DDD (o mesmo vinculado ao responsável do aluno de teste) e salve. Essa opção personaliza a confirmação com botões do DataCrazy (`R4_DATACRAZY_BOTOES=true`). Se o Portal usa o fluxo de link sem botões, ele continua enviando a confirmação anterior.
3. No fluxo que recebe `novo_agendamento` no DataCrazy, configure um caminho de mensagem para a condição booleana `mensagemPersonalizada = true`, mantendo o bloco atual no caminho padrão. Na condição verdadeira, use o campo `mensagem` recebido da Agenda como corpo e mantenha as mesmas ações e variáveis dos botões ou reutilize-as se o editor permitir. O objeto `resposta` e o token continuam no mesmo lugar. Se a conexão exige um modelo aprovado com corpo fixo, mantenha o texto atual até validar um modelo compatível com o texto dinâmico.
4. Agende pelo Portal com o número de teste e confira o texto e os botões no WhatsApp. Em aulas de teste separadas, confirme e abra o comprovante, faça um cancelamento e teste **Enviar confirmação** pelo Mapa do Dia. Confira também o fluxo padrão com outro número de teste. Depois, mantenha o piloto ou mude para **Usar texto do painel**. Para reverter, salve como **Fluxo atual**.
5. Para o lembrete, o mesmo campo `mensagemPersonalizada` identifica o texto de teste no evento `lembrete_aula`. Use `mensagem` quando a condição for verdadeira e mantenha a mensagem anterior no caminho padrão. Teste primeiro com **Enviar lembrete**. A antecedência e a pausa se aplicam a todo o lembrete automático. O cron existente continua chamando a mesma rota e a janela de busca é a hora anterior ao limite configurado (23–24 h com o padrão de 24 h).
6. Na evolução, o campo `mensagem` já existe. Se o fluxo consome esse campo, teste com o número piloto sem editar o bloco do DataCrazy. Mantenha `{{evolucao}}` no modelo para enviar os tópicos preenchidos pelo professor. O processamento do retorno de entrega continua igual.
7. Na homologação, verifique o push do professor e confira a mesma aula no Portal e no Mapa. O editor usa as integrações existentes e as configurações de cron, push e sincronização seguem sendo administradas nos seus pontos atuais.

## Etapa 5 — Pix, créditos e fechamento

1. Execute `migrations/009-pix-e-fechamento.sql` depois da migração 008 e antes do deploy. Alunos e aulas existentes começam no pós-pago. Em **Recepção → Pix e fechamento**, escolha o aluno e use **Alterar modelo** para definir a cobrança das próximas aulas. As aulas existentes conservam o modelo registrado quando foram criadas.
2. No pré-pago, escolha a competência e as aulas sem cobertura. Uma aula de 50/100 minutos custa R$ 100/R$ 200 no avulso, R$ 90/R$ 180 a partir de 4 aulas, e R$ 85/R$ 170 a partir de 8. A quantidade é a das aulas selecionadas na cobrança da mesma competência. Cada solicitação tem vencimento próprio. No Portal do Aluno, a solicitação inicial vence no mesmo dia. O atendimento informa o vencimento quando cria a cobrança.
3. Se a R4 quiser exibir uma chave de recebimento no Portal, configure `R4_PIX_CHAVE` na Vercel e publique. A solicitação fica pendente. A Agenda registra a cobrança e exibe a chave configurada. A família paga fora da Agenda e o atendimento confere o recebimento. **Dar baixa** exige valor, data efetiva do pagamento e referência da transação. Atraso recalcula para o avulso. Pagamento no vencimento mantém o desconto, mesmo se a baixa for posterior. A Agenda registra o Pix confirmado uma vez e cobre as aulas elegíveis da compra. Saldo livre pode ser vinculado a outras aulas com **Usar saldo**.
4. A agenda recorrente preserva as vagas futuras. O portal sinaliza as aulas sem cobertura. Agendamento avulso pré-pago com saldo insuficiente requer que o atendimento use a opção de autorizar a reserva sem cobertura. A cobertura fica comprometida após confirmar o Pix ou vincular saldo disponível. O crédito só passa a consumido quando a aula é realizada ou desmarcada com cobrança.
5. Quando o responsável desmarca sem cobrança pelo botão do DataCrazy, o crédito reservado volta ao disponível e é criado um aviso na Recepção. Em cancelamentos da equipe, a cobertura fica em revisão. A ação **Autorizar reposição** pede um motivo e estorna o crédito ao saldo. Em **Usar saldo**, a equipe pode vincular o crédito liberado à reposição de mesma duração pelo valor pago na aula original. Se a família encerrar o pacote, primeiro trate as reservas que ainda têm valor comprometido. Faça a devolução pelo banco e então use **Registrar reembolso** para baixar somente o valor devolvido do saldo disponível. Informe o motivo e a referência da devolução. **Corrigir saldo** registra um ajuste positivo ou negativo com motivo e referência, sem apagar o extrato.
6. Para alunos pós-pagos, selecione uma competência encerrada e clique em **Fechar mês**. Por exemplo, selecione dezembro em janeiro. Informe o vencimento. O fechamento reúne aulas pós-pagas realizadas e desmarcadas com cobrança conforme os valores-base do financeiro e exclui aulas já baixadas ou isentas. A Agenda registra um fechamento por aluno e competência. Emita o boleto fora da Agenda, se usado, e dê baixa após conferência. Pré-pago e pós-pago ficam separados por aula.
7. Na homologação, use um aluno pré-pago e outro pós-pago. Confira os descontos com uma compra mista, faça uma baixa de teste, teste desmarcação com e sem cobrança, verifique o aviso do DataCrazy e confira que a aula pré-paga não aparece no fechamento mensal. Use apenas dados e pagamentos de teste até concluir a conferência.

## Etapa 6 — Auditoria, exportação e recuperação

1. Com as etapas anteriores instaladas, execute `migrations/010-auditoria-r4.sql` no SQL Editor do Neon de homologação. A nova trilha começa nesse momento. O histórico de atendimento já gravado continua disponível no Mapa e na exportação **Histórico de atendimento**.
2. Rode `npm run dev` com o banco de homologação. Em **Visão geral → Exportação e auditoria**, escolha um CSV para baixar. Abra com UTF-8 e separador ponto e vírgula. Valores da etapa 5 estão em centavos. Use o ID da aula ou do aluno para cruzar arquivos. **Referências aos anexos** lista ID, nome, data e tamanho dos arquivos. Os binários ficam no backup do banco. Restrinja o acesso às cópias porque elas contêm dados de alunos.
3. Crie e remaneje uma aula pelo Mapa, cancele uma aula de teste pelo WhatsApp, decida uma exceção de bloqueio e registre uma baixa ou reposição. Baixe **Auditoria de alterações** e confira o ator, a data e os campos que mudaram. Confira também o fluxo de confirmação, os avisos push de agendamento e a consulta da aula no Portal do Aluno.
4. Entre como administrador, atendente e professor. Com cada perfil, confirme o que a equipe já usa no dia a dia. O administrador acessa os CSVs. O atendente consulta a operação conforme as permissões configuradas e recebe HTTP 403 ao acessar `/api/admin/exportacao-r4?tipo=aulas`. O professor usa a própria agenda, vê o histórico de alunos para os quais tem acesso e edita o feedback da sua aula conforme o prazo. Deve receber HTTP 403 na exportação e tentar abrir também uma aula de um aluno sem vínculo para confirmar o bloqueio.
5. Depois da homologação, aplique a migração 010 no banco de produção e suba o código. A rotina manual do ClinCare continua usando os scripts e workflows existentes.

### Conferência de aulas do ClinCare

Monte um JSON com as aulas de referência exportadas ou conferidas no ClinCare. Use a unidade presencial em `unidade` e o nome da sala em `sala` (por exemplo, `Online Itaigara`). Use `""` para campos realmente vazios e acrescente `"aulaId": 123` quando o vínculo com o ID da Agenda já estiver identificado.

```json
[
  {
    "referencia": "aula-teste-001",
    "data": "2026-12-09",
    "horario": "14:00",
    "aluno": "Aluno de teste",
    "colegio": "CAV",
    "serie": "1º ano",
    "professor": "Professor de teste",
    "unidade": "Itaigara",
    "sala": "Online Itaigara"
  }
]
```

No PowerShell, com a conexão de homologação no ambiente do processo, rode:

```powershell
npx tsx scripts/conferir-migracao-clincare.ts .\referencias-clincare.json
```

O relatório mostra a referência, o ID localizado e os nomes dos campos divergentes. Correspondências ambíguas ou ausentes ficam para revisão manual. O script roda consultas de leitura e termina com código 1 se houver pendências. A conferência depende das informações que vierem no arquivo de origem e da representação da sala na Agenda.

### Exercício de recuperação com dados fictícios

Use dois bancos de teste, um com o cenário fictício e outro vazio, e conexões diretas do Postgres. Tenha `pg_dump` e `pg_restore` disponíveis no PowerShell. Defina `R4_ORIGEM_TESTE_URL` e `R4_RESTAURACAO_TESTE_URL` na sessão, cada uma apontando para seu banco. Use uma aplicação local conectada ao banco restaurado com agendadores desligados e sem credenciais de envio.

1. Na origem de teste, crie um aluno, uma aula com feedback, um lançamento financeiro e anexe um arquivo pequeno de conteúdo conhecido. Guarde os respectivos IDs.
2. Faça o backup e restaure no banco vazio. O dump inclui os arquivos das aulas armazenados em `r4_agendamento_anexos.conteudo`. Use `--exit-on-error` para detectar falha na restauração.

   ```powershell
   pg_dump --format=custom --no-owner --no-privileges --file=r4-homologacao.dump "$env:R4_ORIGEM_TESTE_URL"
   if ($LASTEXITCODE -ne 0) { throw "Falha no backup" }

   Measure-Command {
       pg_restore --exit-on-error --no-owner --no-privileges --dbname="$env:R4_RESTAURACAO_TESTE_URL" r4-homologacao.dump
       if ($LASTEXITCODE -ne 0) { throw "Falha na restauração" }
   }
   ```

3. Consulte os mesmos IDs nos dois bancos e compare o feedback, a situação financeira e a auditoria. Compare também o tamanho e o hash do anexo com `SELECT id, agendamento_id, tamanho, md5(conteudo) FROM r4_agendamento_anexos ORDER BY id;`. Abra a aula no ambiente restaurado, baixe o anexo e confira o arquivo. Registre o tempo medido e o ID do backup usado.
4. A agenda depende também da configuração do ambiente, como segredos de sessão, CRM e push. Registre onde essas configurações são administradas para recriá-las durante a recuperação em ambiente autorizado. O CSV serve para consulta e portabilidade. Use o dump para reconstruir o banco.

## Mapa do Dia — exibição, pagamentos e recorrência

1. Execute `migrations/011-mapa-do-dia.sql` depois da migração 010 e antes do deploy. Depois de extrair o pacote, use `npm ci` para instalar a dependência usada para copiar a imagem da grade.
2. Em **Exibição**, alterne entre nomes completos e resumidos e entre cor do status e cor do aluno. Configure a cor pela ficha do aluno em **Alunos → Perfil**. Se o aluno não tiver cor própria, a cor de status será usada. **Copiar print da agenda** copia as colunas exibidas, inclusive as que estiverem fora da área visível por rolagem. Use HTTPS ou localhost em um navegador que aceite copiar imagens e permita acesso à área de transferência.
3. Em **Editar agendamento → Valores e financeiro**, uma baixa de cobrança usa o mesmo fluxo de Pix e fechamento. Confira as aulas listadas e informe referência e data do pagamento. Para aula pós-paga avulsa, a baixa entra na Recepção e a aula fica fora do próximo fechamento. Aulas pré-pagas sem cobrança usam o fluxo de Pix e créditos. Valores e repasses exibidos seguem a regra vigente.
4. Ao criar uma recorrência, escolha a frequência e o final, ou preencha até as próximas 52 semanas. Revise as datas livres e os conflitos e confirme as datas disponíveis. A Agenda revalida os horários no momento do salvamento. Para novos períodos, crie e revise outra série.
