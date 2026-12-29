import { publicMetadata, sectionLanguages } from '../../../lib/content/public-seo';
export { default } from '../../peregrinacoes/page';

export const revalidate = 600;
export const metadata = publicMetadata('es', 'Peregrinaciones a Garabandal y otros santuarios marianos',
  'Consulta las fechas, los itinerarios y la disponibilidad de las peregrinaciones marianas del Apostolado de Garabandal.',
  '/es/peregrinaciones', sectionLanguages('pilgrimages'));
