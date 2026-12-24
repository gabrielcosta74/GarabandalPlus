// Percursos com mapa por satélite preparado. Uma peregrinação usa o mapa quando
// os lugares das paragens (admin) são exatamente estes, por esta ordem; se mudarem,
// a página volta sozinha ao desenho simples do caminho.
// As imagens têm cache de um ano: ao alterá-las, criar uma pasta nova (…-v2).

export type SatellitePlace = {
    name: string;
    days: [number] | [number, number];
    photo: string;
    caption: string;
    captionEn: string;
    /** Prioridade do nome quando dois chocam no ecrã (maior ganha). */
    weight: number;
    /** Lado preferido do nome: 0 direita, 1 esquerda, 2 cima, 3 baixo. */
    side: 0 | 1 | 2 | 3;
    /** Lado preferido na vista geral do telemóvel (4 a 7 são diagonais). */
    sideMobile?: number;
};

export type SatelliteCredit = { place: string; author: string; href: string; licence: string; licenceHref: string };

export type SatelliteRoute = {
    base: string;
    places: SatellitePlace[];
    /** Índice do lugar em destaque: a câmara desce mais e demora-se. */
    focus: number;
    /** Centro da vista geral e largura/altura a mostrar, em blocos do mapa. */
    overview: { x: number; y: number; width: number; height: number };
    credits: SatelliteCredit[];
};

const BY_SA = 'https://creativecommons.org/licenses/by-sa/';
const COMMONS = 'https://commons.wikimedia.org/wiki/File:';

const caminhoMariano: SatelliteRoute = {
    base: '/images/pilgrimages/caminho-mariano-v1',
    focus: 4,
    overview: { x: 3.4, y: 4.62, width: 6.1, height: 6.7 },
    places: [
        { name: 'Lisboa', days: [1], photo: 'lisboa', caption: 'Aeroporto de Lisboa', captionEn: 'Lisbon Airport', weight: 9, side: 1, sideMobile: 5 },
        { name: 'Santarém', days: [1], photo: 'santarem', caption: 'Igreja do Santíssimo Milagre', captionEn: 'Church of the Most Holy Miracle', weight: 1, side: 0 },
        { name: 'Fátima', days: [2, 3], photo: 'fatima', caption: 'Santuário de Fátima', captionEn: 'Shrine of Fátima', weight: 7, side: 1, sideMobile: 4 },
        { name: 'Ávila', days: [4], photo: 'avila', caption: 'Muralhas e Catedral', captionEn: 'City walls and Cathedral', weight: 6, side: 0 },
        { name: 'Garabandal', days: [5, 6], photo: 'garabandal', caption: 'Aldeia de Garabandal', captionEn: 'Village of Garabandal', weight: 10, side: 3 },
        { name: 'Loiola', days: [6], photo: 'loiola', caption: 'Santuário de Santo Inácio', captionEn: 'Shrine of Saint Ignatius', weight: 2, side: 3 },
        { name: 'Lourdes', days: [7], photo: 'lourdes', caption: 'Gruta das Aparições', captionEn: 'Grotto of the Apparitions', weight: 8, side: 3 },
        { name: 'La Salette', days: [8, 9], photo: 'lasalette', caption: 'Santuário de La Salette', captionEn: 'Shrine of La Salette', weight: 7.5, side: 0 },
        { name: 'Paray-le-Monial', days: [10], photo: 'paray', caption: 'Basílica do Sagrado Coração', captionEn: 'Basilica of the Sacred Heart', weight: 4, side: 0 },
        { name: 'Nevers', days: [11], photo: 'nevers', caption: 'Santa Bernadette', captionEn: 'Saint Bernadette', weight: 3, side: 1 },
        { name: 'Mont-Saint-Michel', days: [12], photo: 'msm', caption: 'Abadia de São Miguel', captionEn: 'Abbey of Saint Michael', weight: 6.5, side: 1 },
        { name: 'Lisieux', days: [13], photo: 'lisieux', caption: 'Basílica de Santa Teresinha', captionEn: 'Basilica of Saint Thérèse', weight: 5, side: 2 },
        { name: 'Paris', days: [14], photo: 'paris', caption: 'Catedral de Notre-Dame', captionEn: 'Notre-Dame Cathedral', weight: 9, side: 0 },
    ],
    credits: [
        { place: 'Fátima', author: 'Kent Wang', href: `${COMMONS}Panoramas_of_Santu%C3%A1rio_de_F%C3%A1tima_32.jpg`, licence: 'CC BY 4.0', licenceHref: 'https://creativecommons.org/licenses/by/4.0/' },
        { place: 'Santarém', author: 'Vitor Oliveira', href: `${COMMONS}Igreja_do_Sant%C3%ADssimo_Milagre_-_Santar%C3%A9m_-_Portugal_(53287770369).jpg`, licence: 'CC BY-SA 2.0', licenceHref: `${BY_SA}2.0/` },
        { place: 'Loiola', author: 'Txo', href: `${COMMONS}Santuario_de_loyola._Vista_general.JPG`, licence: 'CC BY-SA 3.0', licenceHref: `${BY_SA}3.0/` },
        { place: 'Paray-le-Monial', author: 'Tubamirum', href: `${COMMONS}Basilique_de_Paray_le_Monial.jpg`, licence: 'CC BY-SA 3.0', licenceHref: `${BY_SA}3.0/` },
        { place: 'Lisieux', author: 'Raimond Spekking', href: `${COMMONS}Basilique_Sainte-Th%C3%A9r%C3%A8se_de_Lisieux-2876.jpg`, licence: 'CC BY-SA 4.0', licenceHref: `${BY_SA}4.0/` },
        { place: 'Paris', author: 'AlSepPhoenix', href: `${COMMONS}Cathedrale_Notre-Dame_de_Paris_-_Parvis_Foule.jpg`, licence: 'CC BY-SA 4.0', licenceHref: `${BY_SA}4.0/` },
    ],
};

const ROUTES = [caminhoMariano];

const plain = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Percurso preparado para esta lista de lugares (nomes curtos, sem repetições seguidas), ou null. */
export function findSatelliteRoute(names: string[]): SatelliteRoute | null {
    return ROUTES.find((route) => route.places.length === names.length && route.places.every((p, i) => plain(p.name) === plain(names[i]))) ?? null;
}
