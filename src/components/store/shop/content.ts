import type { Product } from '../../../app/loja-online/data';

export const EDITIONS = ['pt', 'en', 'es'] as const;
export type Edition = typeof EDITIONS[number];

/** Uma obra pode ter edições noutra língua, que na loja são produtos à parte. */
type Work = { key: string; ids: Partial<Record<Edition, string>>; featured?: boolean };

const WORKS: Work[] = [
    { key: 'livro', ids: { pt: '200000048' }, featured: true },
    { key: 'diario', ids: { pt: '978-989-33-8094--9', en: '200000059', es: '200000061' } },
    { key: 'guia', ids: { pt: '200000057', en: '200000058' } },
    { key: 'criancas', ids: { pt: '200000056', en: '200000060' } },
];

/** Capas sem margem na imagem: precisam de espaço à volta para ficarem do tamanho das outras. */
export const BARE_COVERS = new Set(['978-989-33-8094--9', '200000061']);

type WorkText = { title: string; text: string };

/** O que cada livro traz, para a página do livro. */
type Inside = Record<string, string[]>;

export const COPY = {
    pt: {
        title: 'Livros sobre Garabandal',
        printed: 'Livro em papel',
        inStock: 'Em stock',
        countries: { pt: 'Portugal', br: 'Brasil' },
        digital: 'Livros digitais',
        everywhere: 'Disponíveis em todos os países',
        add: 'Adicionar ao carrinho',
        addShort: 'Adicionar',
        added: 'Adicionado',
        soldOut: 'Esgotado',
        options: 'Escolher opção',
        see: 'Ver o livro',
        payWith: 'Pode pagar com',
        featuredNote: 'Livro em papel, o mais pedido da loja',
        featuredFacts: ['360 páginas, em português', 'Portes grátis', '30 dias para devolver'],
        digitalTitle: 'Livros digitais',
        digitalText: 'O PDF fica disponível logo após o pagamento, para ler no telemóvel, no tablet ou no computador.',
        language: 'Língua do livro',
        editions: { pt: 'Português', en: 'Inglês', es: 'Espanhol' } as Record<Edition, string>,
        pages: 'páginas',
        vat: 'IVA incluído',
        charged: 'O pagamento é feito em euros, ao câmbio do dia.',
        moreTitle: 'Mais na loja',
        payTitle: 'Pagar e receber',
        payText: 'O método escolhe-se no fim da encomenda, e o pagamento é feito em ambiente seguro.',
        rows: {
            portugal: ['Em Portugal', 'MB WAY, Multibanco ou cartão.'],
            brazil: ['No Brasil', 'Pix ou cartão.'],
            elsewhere: ['Noutros países', 'Cartão Visa ou Mastercard.'],
            shipping: ['Livro em papel', 'Enviamos para Portugal e para o Brasil, com portes grátis.'],
            digital: ['Livros digitais', 'Disponíveis em todos os países, logo após o pagamento.'],
            returns: ['Devoluções', 'Tem 30 dias para devolver o livro em papel.'],
            help: ['Precisa de ajuda?', 'Fale connosco pelo WhatsApp.'],
        },
        returnsLink: 'Política de devolução',
        helpLink: '+351 915 206 815',
        page: {
            store: 'Loja',
            printed: 'Livro em papel',
            digital: 'Livro digital em PDF',
            by: 'Por',
            quantity: 'Quantidade',
            less: 'Menos um',
            more: 'Mais um',
            option: 'Opção',
            everywhere: 'Disponível em todos os países',
            samples: 'Veja algumas páginas',
            cover: 'Ver a capa',
            sample: 'Ver a página de amostra',
            sampleAlt: 'página de amostra',
            enlarge: 'Ampliar',
            close: 'Fechar',
            previous: 'Anterior',
            next: 'Seguinte',
            printedFacts: ['Portes grátis', '30 dias para devolver'],
            digitalFacts: ['Acesso logo após o pagamento', 'Para telemóvel, tablet ou computador'],
            about: 'Sobre o livro',
            inside: 'O que vai encontrar',
            details: 'Ficha do livro',
            labels: { author: 'Autor', publisher: 'Editora', pages: 'Páginas', language: 'Língua', format: 'Formato', isbn: 'ISBN' },
            formats: { printed: 'Papel, capa mole', digital: 'PDF' },
            bilingual: 'Português e espanhol',
            others: 'Outros livros',
            payment: 'Pagamento',
            delivery: ['Entrega', 'Enviamos para Portugal e para o Brasil, com portes grátis. Avisamos por email quando a encomenda for expedida.'],
            access: ['Como recebe', 'Depois do pagamento, enviamos por email o acesso ao PDF. O livro fica também na Biblioteca Digital da sua área pessoal.'],
            digitalReturns: ['Devoluções', 'Os livros digitais têm condições próprias.'],
            addedCount: (count: number) => (count === 1 ? '1 artigo no carrinho' : `${count} artigos no carrinho`),
            addedTitle: 'Adicionado ao carrinho',
            checkout: 'Finalizar compra',
            keep: 'Continuar a ver',
        },
        inside: {
            livro: ['A história das aparições', 'As mensagens de Nossa Senhora', 'As profecias', 'Testemunhos de Garabandal'],
            diario: ['O relato de Conchita, na primeira pessoa', 'Notas dos editores, para compreender cada passagem', 'Cartas e locuções', 'As mensagens de 1961 e de 1965', 'Páginas do manuscrito original'],
            guia: ['A história e as mensagens', 'O mapa da aldeia', 'Os locais a visitar', 'O caminho até aos Pinos', 'Como chegar, onde ficar e onde comer'],
            criancas: ['A história verdadeira, em palavras simples', 'Imagens ao longo de todo o livro', 'Para ler em família ou na catequese'],
        } as Inside,
        works: {
            livro: { title: 'Garabandal, um chamamento urgente à conversão', text: 'A história das aparições, as mensagens de Nossa Senhora e as profecias, num só livro. O melhor para começar a conhecer Garabandal.' },
            diario: { title: 'Diário de Conchita', text: 'As aparições contadas por quem as viveu.' },
            guia: { title: 'Guia do Peregrino de Garabandal', text: 'O mapa da aldeia e o que visitar, para preparar a viagem.' },
            criancas: { title: 'Garabandal para crianças', text: 'A história em palavras simples, para ler em família.' },
        } as Record<string, WorkText>,
    },
    en: {
        title: 'Books on Garabandal',
        printed: 'Printed book',
        inStock: 'In stock',
        countries: { pt: 'Portugal', br: 'Brazil' },
        digital: 'Digital books',
        everywhere: 'Available in every country',
        add: 'Add to cart',
        addShort: 'Add',
        added: 'Added',
        soldOut: 'Out of stock',
        options: 'Choose option',
        see: 'See the book',
        payWith: 'You can pay with',
        featuredNote: 'Printed book, our most ordered',
        featuredFacts: ['360 pages, in Portuguese', 'Free delivery', '30 days to return it'],
        digitalTitle: 'Digital books',
        digitalText: 'You receive the PDF as soon as you pay, to read on your phone, tablet or computer.',
        language: 'Book language',
        editions: { pt: 'Portuguese', en: 'English', es: 'Spanish' } as Record<Edition, string>,
        pages: 'pages',
        vat: 'VAT included',
        charged: 'You are charged in euros, at the day’s exchange rate.',
        moreTitle: 'More in the store',
        payTitle: 'Payment and delivery',
        payText: 'You choose the method at the end of your order. Payment takes place in a secure environment.',
        rows: {
            portugal: ['In Portugal', 'MB WAY, Multibanco or card.'],
            brazil: ['In Brazil', 'Pix or card.'],
            elsewhere: ['Other countries', 'Visa or Mastercard.'],
            shipping: ['Printed book', 'We deliver to Portugal and Brazil, free of charge.'],
            digital: ['Digital books', 'Available in every country, as soon as you pay.'],
            returns: ['Returns', 'You have 30 days to return the printed book.'],
            help: ['Need help?', 'Talk to us on WhatsApp.'],
        },
        returnsLink: 'Return policy',
        helpLink: '+351 915 206 815',
        page: {
            store: 'Store',
            printed: 'Printed book',
            digital: 'Digital book, PDF',
            by: 'By',
            quantity: 'Quantity',
            less: 'One less',
            more: 'One more',
            option: 'Option',
            everywhere: 'Available in every country',
            samples: 'Look inside',
            cover: 'See the cover',
            sample: 'See sample page',
            sampleAlt: 'sample page',
            enlarge: 'Enlarge',
            close: 'Close',
            previous: 'Previous',
            next: 'Next',
            printedFacts: ['Free delivery', '30 days to return it'],
            digitalFacts: ['Access as soon as you pay', 'For phone, tablet or computer'],
            about: 'About the book',
            inside: 'What you will find',
            details: 'Book details',
            labels: { author: 'Author', publisher: 'Publisher', pages: 'Pages', language: 'Language', format: 'Format', isbn: 'ISBN' },
            formats: { printed: 'Paperback', digital: 'PDF' },
            bilingual: 'Portuguese and Spanish',
            others: 'Other books',
            payment: 'Payment',
            delivery: ['Delivery', 'We deliver to Portugal and Brazil, free of charge. We email you when your order is on its way.'],
            access: ['How you receive it', 'Once you pay, we email you access to the PDF. The book is also kept in the Digital Library of your account.'],
            digitalReturns: ['Returns', 'Digital books have their own conditions.'],
            addedCount: (count: number) => (count === 1 ? '1 item in your cart' : `${count} items in your cart`),
            addedTitle: 'Added to cart',
            checkout: 'Checkout',
            keep: 'Keep browsing',
        },
        inside: {
            livro: ['The story of the apparitions', 'The messages of Our Lady', 'The prophecies', 'Testimonies of Garabandal'],
            diario: ['Conchita’s account, in her own words', 'Editors’ notes, to understand each passage', 'Letters and locutions', 'The messages of 1961 and 1965', 'Pages from the original manuscript'],
            guia: ['The story and the messages', 'The village map', 'The places to visit', 'The way up to the Pines', 'Directions, where to stay and where to eat'],
            criancas: ['The true story, in simple words', 'Pictures throughout the book', 'To read as a family or in catechesis'],
        } as Inside,
        works: {
            livro: { title: 'Garabandal, an urgent call to conversion', text: 'The story of the apparitions, the messages of Our Lady and the prophecies, in one book. Available in Portuguese only.' },
            diario: { title: 'Conchita’s Diary', text: 'The apparitions, told by one of the girls who lived them.' },
            guia: { title: 'Pilgrim’s Guide to Garabandal', text: 'The village map and the places to visit, to prepare your journey.' },
            criancas: { title: 'Garabandal for children', text: 'The story in simple words, to read together as a family.' },
        } as Record<string, WorkText>,
    },
};

export type ShelfWork = { key: string; editions: Partial<Record<Edition, Product>> };

/**
 * Arruma os produtos por obra. O que o admin criar e não estiver em WORKS
 * aparece em `others`: nenhum produto ativo fica escondido.
 */
export function arrangeProducts(products: Product[]) {
    const byId = new Map(products.map((product) => [product.id, product]));
    const known = new Set(WORKS.flatMap((work) => Object.values(work.ids)));
    const works = WORKS.map((work) => ({
        ...work,
        editions: Object.fromEntries(
            Object.entries(work.ids).flatMap(([edition, id]) => {
                const product = byId.get(id);
                return product ? [[edition, product]] : [];
            }),
        ) as Partial<Record<Edition, Product>>,
    })).filter((work) => Object.keys(work.editions).length > 0);

    return {
        featured: works.find((work) => work.featured)?.editions.pt ?? null,
        digital: works.filter((work) => !work.featured) as ShelfWork[],
        others: products.filter((product) => !known.has(product.id)),
    };
}

/** A obra a que um produto pertence e a língua desta edição; null se não for uma das conhecidas. */
export function workOf(id: string) {
    for (const work of WORKS) {
        for (const [edition, productId] of Object.entries(work.ids)) {
            if (productId === id) return { key: work.key, edition: edition as Edition };
        }
    }
    return null;
}

// Public shelf only. Edition and checkout locale still identify the actual product.
export const spanishShelf = {
    title: 'Libros sobre Garabandal', printed: 'Libro en papel', inStock: 'Disponible', countries: { pt: 'Portugal', br: 'Brasil' },
    digital: 'Libros digitales', everywhere: 'Disponibles en todos los países', add: 'Añadir a la cesta', addShort: 'Añadir',
    added: 'Añadido', soldOut: 'Agotado', options: 'Elegir opción', see: 'Ver el libro', payWith: 'Puedes pagar con',
    featuredNote: 'Nuestro libro en papel más solicitado', featuredFacts: ['360 páginas en portugués', 'Envío gratuito a Portugal y Brasil', '30 días para devolverlo'],
    digitalTitle: 'Libros digitales', digitalText: 'Tras el pago podrás leer el PDF en el móvil, la tableta o el ordenador. Comprueba el idioma de la edición antes de comprar.',
    language: 'Idioma del libro', editions: { pt: 'Portugués', en: 'Inglés', es: 'Español' } as Record<Edition, string>,
    pages: 'páginas', vat: 'IVA incluido', charged: 'El pago se realiza en euros al cambio del día.', moreTitle: 'Más en la tienda',
    payTitle: 'Pago y entrega', payText: 'Elige el método de pago al finalizar el pedido.',
    rows: {
        portugal: ['En Portugal', 'MB WAY, Multibanco o tarjeta.'], brazil: ['En Brasil', 'Pix o tarjeta.'],
        elsewhere: ['En otros países', 'Tarjeta Visa o Mastercard.'],
        shipping: ['Libro en papel', 'Solo hacemos envíos a Portugal y Brasil, sin gastos de envío.'],
        digital: ['Libros digitales', 'Disponibles en todos los países desde el momento del pago.'],
        returns: ['Devoluciones', 'Tienes 30 días para devolver el libro en papel.'], help: ['¿Necesitas ayuda?', 'Escríbenos por WhatsApp.'],
    },
    returnsLink: 'Política de devoluciones (PT)', helpLink: COPY.pt.helpLink,
    inside: {
        livro: ['Historia de las apariciones', 'Mensajes de la Virgen', 'Profecías y testimonios'],
        diario: ['El relato de Conchita en primera persona', 'Notas de los editores', 'Cartas y documentos'],
        guia: ['Historia y mensajes', 'Mapa del pueblo', 'Lugares que visitar', 'El camino a los Pinos'],
        criancas: ['La historia en palabras sencillas', 'Ilustraciones', 'Lectura en familia'],
    } as Inside,
    page: {
        store: 'Tienda', printed: 'Libro en papel', digital: 'Libro digital en PDF', by: 'Por', quantity: 'Cantidad',
        less: 'Quitar uno', more: 'Añadir uno', option: 'Opción', everywhere: 'Disponible en todos los países',
        samples: 'Ver algunas páginas', cover: 'Ver la portada', sample: 'Ver la página de muestra', sampleAlt: 'página de muestra',
        enlarge: 'Ampliar', previous: 'Anterior', next: 'Siguiente', printedFacts: ['Envío gratuito a Portugal y Brasil', '30 días para devolverlo'],
        digitalFacts: ['Acceso inmediato tras el pago', 'Para móvil, tableta u ordenador'], about: 'Sobre el libro',
        inside: 'Qué encontrarás', details: 'Ficha del libro',
        labels: { author: 'Autor', publisher: 'Editorial', pages: 'Páginas', language: 'Idioma', format: 'Formato', isbn: 'ISBN' },
        formats: { printed: 'Papel, tapa blanda', digital: 'PDF' }, bilingual: 'Portugués y español', others: 'Otros libros', payment: 'Pago',
        delivery: ['Entrega', 'Enviamos a Portugal y Brasil sin gastos de envío. Recibirás un correo cuando salga tu pedido.'],
        access: ['Cómo recibirlo', 'Tras el pago recibirás el acceso al PDF por correo electrónico y en tu biblioteca digital.'],
        digitalReturns: ['Devoluciones', 'Los libros digitales tienen condiciones específicas.'],
        addedCount: (count: number) => count === 1 ? '1 artículo en la cesta' : count + ' artículos en la cesta',
        addedTitle: 'Añadido a la cesta', checkout: 'Finalizar compra', keep: 'Seguir viendo', close: 'Cerrar',
    },
    works: {
        livro: { title: 'Garabandal, una llamada urgente a la conversión', text: 'Historia de las apariciones, mensajes de la Virgen, profecías y testimonios. Edición en portugués.' },
        diario: { title: 'Diario de Conchita', text: 'Las apariciones contadas por Conchita en primera persona.' },
        guia: { title: 'Guía del peregrino de Garabandal', text: 'Mapa del pueblo y lugares que visitar. La edición en portugués incluye también el texto en español.' },
        criancas: { title: 'Garabandal para niños', text: 'La historia de Garabandal contada con ilustraciones para leer en familia.' },
    } as Record<string, WorkText>,
};

export const spanishDiaryDescription = 'Conchita González relata las apariciones de Garabandal en primera persona. El PDF de 148 páginas incluye fotografías, cartas, notas y páginas de su manuscrito.\n\nEsta traducción automática de la edición portuguesa se ha revisado parcialmente.';

export function spanishProductPath(id: string) {
    const work = workOf(id);
    const names: Record<string, string> = { libro: 'garabandal', diario: 'diario-de-conchita', guia: 'guia-del-peregrino', criancas: 'garabandal-para-ninos' };
    return '/es/tienda/' + id + (work ? '-' + names[work.key] : '');
}
