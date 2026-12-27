/**
 * O banco de fotografias dos emails. Todas no nosso site, em JPG (o Outlook não
 * mostra WebP), a 3:2 e abaixo de ~200 KB. Só fotografias reais e pinturas.
 *
 * Cada email escolhe uma imagem ligada ao assunto; evitar repetir a mesma em
 * emails que a mesma pessoa recebe em sequência.
 */
import { ASSETS_URL } from '../config';
import type { EmailLocale } from './ui';

const PHOTOS = {
  'aldeia-verao': { pt: 'A aldeia de Garabandal entre as montanhas', en: 'The village of Garabandal among the mountains' },
  'aldeia-nevoeiro': { pt: 'Garabandal sob o nevoeiro da serra', en: 'Garabandal under the mountain mist' },
  'aldeia-por-do-sol': { pt: 'Rua de Garabandal ao pôr do sol', en: 'A street in Garabandal at sunset' },
  'fatima-velas': { pt: 'Procissão das velas em Fátima', en: 'Candlelight procession in Fátima' },
  'lourdes-gruta': { pt: 'Santa Missa na gruta de Lourdes', en: 'Holy Mass at the Lourdes grotto' },
  'grupo-pinheiros': { pt: 'Peregrinos do Apostolado nos Pinheiros de Garabandal', en: 'Our pilgrims at the Pines of Garabandal' },
  'grupo-pinheiros-brasil': { pt: 'Peregrinos com a bandeira do Brasil nos Pinheiros', en: 'Pilgrims with the Brazilian flag at the Pines' },
  'grupo-burgos': { pt: 'Peregrinos diante da catedral de Burgos', en: 'Pilgrims in front of Burgos Cathedral' },
  'grupo-capela': { pt: 'Peregrinos reunidos numa capela', en: 'Pilgrims gathered in a chapel' },
  'irmas-pinheiros': { pt: 'Religiosas nos Pinheiros de Garabandal', en: 'Religious sisters at the Pines of Garabandal' },
  'nossa-senhora': { pt: 'Pintura de Nossa Senhora em oração', en: 'Painting of Our Lady in prayer' },
  meninas: { pt: 'As meninas de Garabandal nos anos 60', en: 'The girls of Garabandal in the 1960s' },
  'casa-hoje': { pt: 'A Casa de Acolhimento hoje, por restaurar', en: 'The Welcome House today, awaiting restoration' },
  /** A desfazer-se em azul-noite (#0f1833), com o visto: só para o topo do donativo mensal. */
  'casa-noite': { pt: 'A Casa de Acolhimento hoje, por restaurar', en: 'The Welcome House today, awaiting restoration' },
  /** Simulação: mostrar sempre com a legenda «projeto». */
  'casa-projeto': { pt: 'Projeto da Casa de Acolhimento depois das obras', en: 'Project of the Welcome House after the works' },
  'casa-ruina': { pt: 'A casa antes do início das obras', en: 'The house before the works began' },
  'rosario-murillo': { pt: 'Nossa Senhora do Rosário, de Murillo', en: 'Our Lady of the Rosary, by Murillo' },
  'novenas-restout': { pt: 'Pentecostes, de Jean Restout', en: 'Pentecost, by Jean Restout' },
  'biblia-van-gogh': { pt: 'Natureza-morta com Bíblia, de Van Gogh', en: 'Still Life with Bible, by Van Gogh' },
} as const;

export type EmailPhotoName = keyof typeof PHOTOS;
export type EmailPhoto = { src: string; alt: string };

export const emailPhoto = (name: EmailPhotoName, locale: EmailLocale = 'pt'): EmailPhoto => ({
  src: `${ASSETS_URL}/images/email/fotos/${name}.jpg`,
  alt: PHOTOS[name][locale === 'en' ? 'en' : 'pt'],
});
