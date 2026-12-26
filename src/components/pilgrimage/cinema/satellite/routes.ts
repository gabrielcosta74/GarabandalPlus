// Percursos com mapa por satélite preparado. Uma peregrinação usa o mapa quando
// os lugares das paragens (admin) são exatamente estes, por esta ordem; se mudarem,
// a página volta sozinha ao desenho simples do caminho.
// As imagens têm cache de um ano: ao alterá-las, criar uma pasta nova (…-v2).

export type SatellitePlace = {
    name: string;
    /** Nome em inglês, quando é diferente. */
    nameEn?: string;
    days: number[];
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
    /** Títulos das paragens no admin, por ordem, quando não são os nomes dos lugares. */
    stages?: string[];
    places: SatellitePlace[];
    /** Índice do lugar em destaque: a câmara desce mais e demora-se. */
    focus: number;
    /** Centro da vista geral e largura/altura a mostrar, em blocos do mapa. */
    overview: { x: number; y: number; width: number; height: number };
    credits: SatelliteCredit[];
};

const BY_SA = 'https://creativecommons.org/licenses/by-sa/';
const COMMONS = 'https://commons.wikimedia.org/wiki/File:';

export const caminhoMariano: SatelliteRoute = {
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

export const italiaMedjugorje: SatelliteRoute = {
    base: '/images/pilgrimages/italia-medjugorje-v1',
    // o aeroporto e a cidade de Roma são um só lugar no mapa
    stages: [
        'Rome–Fiumicino Airport', 'Roma', 'Basilica of Santa Rita da Cascia', 'Perugia', 'Assisi', 'Visita à Catedral de Loreto',
        'Visita à Igreja do Santissímo Milagre Eucarístico de Lanciano', 'San Giovanni Rotondo', 'Gargano', 'Pompeia', 'Međugorje',
    ],
    focus: 9,
    overview: { x: 3.72, y: 3.9, width: 5, height: 3.7 },
    places: [
        { name: 'Roma', nameEn: 'Rome', days: [1, 2, 3], photo: 'roma', caption: 'Basílica de São Pedro', captionEn: "St Peter's Basilica", weight: 9, side: 1 },
        { name: 'Cássia', nameEn: 'Cascia', days: [4], photo: 'cascia', caption: 'Basílica de Santa Rita', captionEn: 'Basilica of Saint Rita', weight: 4, side: 0 },
        { name: 'Perúgia', nameEn: 'Perugia', days: [5], photo: 'perugia', caption: 'Catedral de São Lourenço', captionEn: 'Cathedral of Saint Lawrence', weight: 3, side: 1, sideMobile: 2 },
        { name: 'Assis', nameEn: 'Assisi', days: [5], photo: 'assis', caption: 'Basílica de São Francisco', captionEn: 'Basilica of Saint Francis', weight: 8, side: 2, sideMobile: 0 },
        { name: 'Loreto', days: [6], photo: 'loreto', caption: 'Santuário da Santa Casa', captionEn: 'Shrine of the Holy House', weight: 7, side: 0 },
        { name: 'Lanciano', days: [6], photo: 'lanciano', caption: 'Igreja do Milagre Eucarístico', captionEn: 'Church of the Eucharistic Miracle', weight: 6, side: 0 },
        { name: 'San Giovanni Rotondo', days: [7], photo: 'sgr', caption: 'Santuário do Padre Pio', captionEn: 'Shrine of Padre Pio', weight: 5, side: 3 },
        { name: 'Monte Gargano', days: [8], photo: 'gargano', caption: 'Santuário de São Miguel Arcanjo', captionEn: 'Shrine of Saint Michael the Archangel', weight: 6.5, side: 0 },
        { name: 'Pompeia', nameEn: 'Pompeii', days: [9], photo: 'pompeia', caption: 'Santuário de Nossa Senhora do Rosário', captionEn: 'Shrine of Our Lady of the Rosary', weight: 7.5, side: 3 },
        { name: 'Medjugorje', days: [10, 11, 12], photo: 'medjugorje', caption: 'Igreja de São Tiago', captionEn: "Saint James' Church", weight: 10, side: 0 },
    ],
    credits: [
        { place: 'Roma', author: 'Chris06', href: "https://commons.wikimedia.org/wiki/File:2022_Petersdom_Saint_Peter%27s_Basilica_(4).jpg", licence: 'CC BY-SA 4.0', licenceHref: 'https://creativecommons.org/licenses/by-sa/4.0/' },
        { place: 'Cássia', author: 'LigaDue', href: "https://commons.wikimedia.org/wiki/File:CasciaBasilicaSantaRita3.jpg", licence: 'CC BY-SA 4.0', licenceHref: 'https://creativecommons.org/licenses/by-sa/4.0/' },
        { place: 'Perúgia', author: 'Sottobosco90', href: "https://commons.wikimedia.org/wiki/File:Perugia_-_Cattedrale_di_San_Lorenzo_-_2023-09-21_16-58-13_009.jpg", licence: 'CC BY-SA 4.0', licenceHref: 'https://creativecommons.org/licenses/by-sa/4.0/' },
        { place: 'Assis', author: 'Terragio67', href: "https://commons.wikimedia.org/wiki/File:Assisi_-_Basilica_di_San_Francesco_-_2026-09-30_21-27-45_001.jpg", licence: 'CC BY-SA 4.0', licenceHref: 'https://creativecommons.org/licenses/by-sa/4.0/' },
        { place: 'Loreto', author: 'Parsifall', href: "https://commons.wikimedia.org/wiki/File:Loreto_-_Basilica_della_Santa_Casa_di_Loreto_-_2024-09-26_13-00-21_002.JPG", licence: 'CC BY-SA 4.0', licenceHref: 'https://creativecommons.org/licenses/by-sa/4.0/' },
        { place: 'Lanciano', author: 'Pietro', href: "https://commons.wikimedia.org/wiki/File:Lanciano_-_Chiesa_di_San_Francesco_24.jpg", licence: 'CC BY-SA 4.0', licenceHref: 'https://creativecommons.org/licenses/by-sa/4.0/' },
        { place: 'San Giovanni Rotondo', author: 'Pejrò1', href: "https://commons.wikimedia.org/wiki/File:Convento_Chiesa_Madonna_delle_Grazie_-_San_Giovanni_Rotondo_(Fg).jpg", licence: 'CC BY-SA 4.0', licenceHref: 'https://creativecommons.org/licenses/by-sa/4.0/' },
        { place: 'Monte Gargano', author: 'Patrick Nouhailler', href: "https://commons.wikimedia.org/wiki/File:Monte_Sant%27Angelo_-_panoramio_(41).jpg", licence: 'CC BY-SA 3.0', licenceHref: 'https://creativecommons.org/licenses/by-sa/3.0/' },
        { place: 'Pompeia', author: 'Pellegrinospagnuolo', href: "https://commons.wikimedia.org/wiki/File:Pompei_-_Santuario_della_Beata_Vergine_del_Rosario_di_Pompei_-_2025-09-25_22-16-37_001.JPG", licence: 'CC BY-SA 4.0', licenceHref: 'https://creativecommons.org/licenses/by-sa/4.0/' },
        { place: 'Medjugorje', author: 'gnuckx', href: "https://commons.wikimedia.org/wiki/File:Saint_James_Church_(St._Jakov)_Medjugorje_-_Hotel_Pansion_Porta_-_Bosnia_Herzegovina_-_Creative_Commons_by_gnuckx_(4694605523).jpg", licence: 'CC BY 2.0', licenceHref: 'https://creativecommons.org/licenses/by/2.0/' },
    ],
};

const ROUTES = [caminhoMariano, italiaMedjugorje];

const plain = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Percurso preparado para estas paragens (nomes curtos, sem repetições seguidas), ou null. */
export function findSatelliteRoute(names: string[]): SatelliteRoute | null {
    return ROUTES.find((route) => {
        const stages = route.stages ?? route.places.map((p) => p.name);
        return stages.length === names.length && stages.every((s, i) => plain(s) === plain(names[i]));
    }) ?? null;
}
