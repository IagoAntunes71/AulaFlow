import PaginaModulo from '../[modulo]/page';

import { tituloAbaR4 } from '@/lib/titulos-abas-r4';

export const metadata = { title: tituloAbaR4('Professores') };

export const dynamic = 'force-dynamic';

export default function PaginaProfessores() {
    return <PaginaModulo params={Promise.resolve({ modulo: 'professores' })} />;
}
