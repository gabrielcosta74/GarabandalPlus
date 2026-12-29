import { publicMetadata, sectionLanguages } from '../../../lib/content/public-seo';
import IntentionsClient from '../../intencoes/IntentionsClient';

export const metadata = publicMetadata('es', 'Peticiones de oración a la Virgen de Garabandal',
  'Enciende una vela virtual y envía tu intención de oración para que se presente en la iglesia de Garabandal.',
  '/es/intenciones', sectionLanguages('intentions'));

export default function Page() {
  return <IntentionsClient />;
}
