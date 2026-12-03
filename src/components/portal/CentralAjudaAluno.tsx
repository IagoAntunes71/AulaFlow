import type { ReactNode } from 'react';
import { ChevronDown, ChevronLeft, Lightbulb, MessageCircle } from 'lucide-react';
import { acaoPortal } from './NavegacaoPortal';

const grupos = [
    { titulo: 'Créditos e pacotes', perguntas: [
        ['Como compro créditos?', 'Na Carteira, toque em Comprar Pacote, confira o mês de validade e gere o Pix. Depois de pagar, envie o comprovante à secretaria pelo WhatsApp usando o botão da cobrança. O crédito entra após a conferência da equipe.'],
        ['Meus filhos usam a mesma carteira?', 'Sim. Os créditos são compartilhados entre os alunos vinculados ao mesmo responsável. Confira o aluno selecionado antes de agendar.'],
        ['Até quando posso usar os créditos?', 'Os créditos valem para o mês indicado na Carteira. A data da aula determina qual saldo será usado, mesmo que você agende em outro mês.'],
        ['O que significa crédito comprometido?', 'É o crédito reservado para uma aula já marcada. O saldo disponível mostra o que ainda pode ser usado para novas aulas.'],
        ['Por que o valor pago é diferente do saldo em créditos?', 'Um pacote com desconto pode custar menos que a soma das aulas avulsas. O saldo representa o valor das aulas que você pode agendar. Para saber quantas aulas completas ele cobre, consulte o cartão de Créditos Disponíveis.'],
    ]},
    { titulo: 'Pós-pago e Pix', perguntas: [
        ['O que são aulas pós-pagas?', 'Aulas marcadas diretamente pela secretaria podem entrar como pós-pagas. Na Carteira, escolha a competência para consultar as aulas em aberto de todos os filhos, inclusive as que ainda estão agendadas.'],
        ['Como funciona o desconto no pós-pago?', 'Entre as aulas em aberto da mesma competência, 1 a 3 aulas têm valor integral, 4 a 7 têm 10% de desconto e 8 ou mais têm 15%. Em Pagar Pendências você confere o subtotal e o valor final antes de gerar o Pix.'],
        ['Como sei se meu Pix foi aprovado?', 'Abra Carteira → Acompanhar Pix e selecione a cobrança. Aguardando conferência indica que a equipe ainda precisa validar o recebimento. Aprovada indica que a conferência foi concluída.'],
        ['Fechei o QR Code ou já paguei. O que faço?', 'Volte a Acompanhar Pix e abra a cobrança pelo mesmo código. Se já pagou, use Reenviar comprovante pelo WhatsApp e anexe o comprovante à mensagem. O QR original fica disponível quando tiver sido armazenado na emissão.'],
    ]},
    { titulo: 'Agendamento e cancelamento', perguntas: [
        ['Como marco uma aula?', 'Escolha o aluno, a unidade, a data e um horário livre na aba Início. Confira a modalidade e confirme a reserva. O portal exige saldo no mês da aula.'],
        ['Por que não consigo marcar outra aula?', 'O portal pode estar fechado, o saldo do mês pode ser insuficiente ou uma aula da família pode estar aguardando confirmação. Confira o aviso do portal e, se houver uma aula pendente, abra a Agenda para confirmá-la.'],
        ['Como confirmo, remarco ou cancelo?', 'Abra o card da aula na Agenda. Use Confirmar aula, Remarcar ou Cancelar conforme as ações disponíveis. Antes de cancelar, confira no aviso se haverá cobrança.'],
        ['Quando o cancelamento é gratuito?', 'Confira o prazo nas regras abaixo e o resumo antes de cancelar. Se o portal indicar cancelamento gratuito e a aula tiver crédito reservado, ele volta ao mês da aula. Se houver cobrança, o portal pede sua confirmação antes de concluir.'],
        ['Onde vejo a localização ou o link da aula online?', 'Abra Detalhes no card da Agenda. Para aulas presenciais, consulte a unidade e a localização quando disponível. Para aulas online, confira o WhatsApp informado na marcação.'],
    ]},
    { titulo: 'Conta, alunos e feedbacks', perguntas: [
        ['Como alterno ou cadastro outro filho?', 'Toque no nome do aluno no topo para alternar. Para cadastrar outro, abra Perfil → Alunos / Filhos Cadastrados. Se já houver uma ficha vinculada ao seu WhatsApp, confira os dados antes de criar um cadastro.'],
        ['Esqueci o PIN ou preciso corrigir um nome. E agora?', 'Use a opção de recuperação na tela de acesso e confirme seu WhatsApp. Para corrigir o nome registrado, fale com a equipe R4.'],
        ['Onde encontro o feedback do professor?', 'Abra a aba Feedbacks na barra inferior ou toque no aviso do sino. O registro mostra o que o professor escreveu sobre a aula e as orientações que ele incluiu.'],
    ]},
];

export default function CentralAjudaAluno({ escuro, horario, regras, voltar }: {
    escuro: boolean; horario?: string; regras: ReactNode; voltar: () => void;
}) {
    const numero = process.env.NEXT_PUBLIC_R4_WHATSAPP?.replace(/\D/g, '');
    const card = escuro ? 'bg-[#151E32]' : 'bg-white';
    return <section aria-labelledby="central-ajuda-aluno" className="grid gap-5">
        <header className="flex items-center gap-3 border-b border-slate-500/30 pb-3">
            <button type="button" aria-label="Voltar ao perfil" onClick={voltar} className={acaoPortal + ' grid size-11 place-items-center rounded-full p-0'}><ChevronLeft size={21} aria-hidden="true" /></button>
            <h2 id="central-ajuda-aluno" className="text-lg font-bold">Central de Ajuda</h2>
        </header>
        {grupos.map(({ titulo, perguntas }) => <section key={titulo} className="grid gap-2">
            <h3 className="font-bold">{titulo}</h3>
            <div className={`divide-y divide-slate-500/25 overflow-hidden rounded-2xl border border-slate-500/25 ${card}`}>
                {perguntas.map(([pergunta, resposta]) => <details key={pergunta} className="group">
                    <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold transition-colors duration-200 hover:bg-sky-500/10 active:bg-sky-500/15 [&::-webkit-details-marker]:hidden">
                        {pergunta}<ChevronDown size={17} aria-hidden="true" className="shrink-0 text-[#0284C7] transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" />
                    </summary>
                    <p className="px-4 pb-4 text-sm leading-relaxed opacity-90 transition-opacity duration-200 starting:opacity-0 motion-reduce:transition-none">{resposta}</p>
                </details>)}
            </div>
        </section>)}
        <section className="grid gap-2 rounded-2xl border border-sky-500/25 bg-sky-500/10 p-4">
            <h3 className="flex items-center gap-2 font-bold"><Lightbulb size={18} className="text-[#0284C7]" aria-hidden="true" /> Dicas rápidas</h3>
            <ul className="list-disc space-y-1 pl-5 text-sm">
                <li>Confira o mês da Carteira antes de comprar um pacote ou pagar pendências.</li>
                <li>Ao falar com a secretaria sobre Pix, informe o código que aparece em Acompanhar Pix.</li>
            </ul>
        </section>
        <details className={`rounded-2xl border border-slate-500/25 p-4 ${card}`}>
            <summary className="cursor-pointer text-sm font-bold">Regras de horário e cancelamento</summary>
            <div className="mt-2">{regras}</div>
        </details>
        <div className="grid gap-2 text-sm">
            {horario && <p>{horario}</p>}
            {numero && <a target="_blank" rel="noopener noreferrer" href={`https://wa.me/${numero}?text=${encodeURIComponent('Olá! Preciso de ajuda com o Portal do Aluno da R4.')}`}
                className={acaoPortal + ' flex items-center justify-center gap-2 bg-[#38BDF8] text-slate-950 hover:brightness-110'}><MessageCircle size={18} aria-hidden="true" /> Falar com a secretaria pelo WhatsApp</a>}
        </div>
    </section>;
}
