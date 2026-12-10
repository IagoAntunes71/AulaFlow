import PaginaModulo from '../[modulo]/page';

export const dynamic = 'force-dynamic';

export default function PaginaProfessores() {
    return <PaginaModulo params={Promise.resolve({ modulo: 'professores' })} />;
}
