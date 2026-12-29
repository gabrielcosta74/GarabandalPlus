import { publicMetadata, sectionLanguages } from '../../../lib/content/public-seo';
import MembershipClient from '../../tornar-membro/MembershipClient';

export const revalidate = 600;
export const metadata = publicMetadata('es', 'Hazte miembro del Apostolado de Garabandal',
  'Conoce la cuota anual y las ventajas de ser miembro del Apostolado de Garabandal. Colabora con la acogida de peregrinos y la difusión de los mensajes.',
  '/es/hazte-miembro', sectionLanguages('becomeMember'));

export default function HazteMiembroPage() {
  return <MembershipClient />;
}
