import { notFound, redirect } from 'next/navigation';
import { lerSessaoAdmin } from '@/lib/admin-auth';
import PainelAdmin from '@/components/admin/PainelAdmin';

import { tituloAbaR4 } from '@/lib/titulos-abas-r4';

export const metadata = { title: tituloAbaR4('Perfil de professor') };

export const dynamic = 'force-dynamic';

export default async function PaginaProfessor({ params }: { params: Promise<{ id: string }> }) {
    const id = Number((await params).id);
    if (!Number.isSafeInteger(id) || id < 1) notFound();
    const sessao = await lerSessaoAdmin();
    if (!sessao || sessao.role === 'professor') redirect('/admin/professores');
    return <PainelAdmin sessaoInicial={sessao} pagina="professores" professorId={id} />;
}
