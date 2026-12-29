import { formatMoney } from './money';

export type DonationProgress = {
    goal: number;
    raised: number;
    count: number | null;
};

export const COPY = {
    pt: {
        hero: {
            alt: 'A casa de pedra, perto de Garabandal, como está hoje',
            title: 'Precisamos da sua ajuda',
            text: 'Esta casa, perto de Garabandal, está em ruínas. Com o seu donativo, vai voltar a abrir as portas e acolher quem vem rezar a Nossa Senhora.',
        },
        give: {
            question: 'Quanto quer doar?',
            hint: 'Também pode escrever o valor.',
            less: 'Diminuir o valor',
            more: 'Aumentar o valor',
            button: 'Doar',
            about: 'cerca de',
            charged: (euros: string) => `O pagamento é feito em euros: ${euros}.`,
            use: { EUR: 'Usar euros', BRL: 'Usar reais', USD: 'Usar dólares' },
            float: (p: number) => `${p}% angariado`,
        },
        progress: {
            title: (p: number) => `Já chegámos a ${p}%. Falta a sua ajuda.`,
            text: 'À esquerda, a casa como está hoje. À direita, como queremos deixá-la. A linha está nos donativos já recebidos. Arraste para ver a casa completa.',
            today: 'Hoje',
            project: 'Projeto',
            slider: 'Comparar a casa hoje com o projeto',
            note: 'Fotografia real da casa e ilustração do projeto gerada por IA. O resultado final pode ser diferente.',
            raised: 'Angariado',
            goal: 'Meta',
            count: 'Donativos recebidos',
        },
        film: {
            title: 'Ajude-nos a reconstruir esta casa',
            text: 'O telhado está em ruínas e as paredes precisam de reforço. Sozinhos não conseguimos. Veja no vídeo como está a casa hoje.',
            play: 'Ver o vídeo',
            note: null,
            endTitle: 'Esta casa precisa de si',
            endText: 'Dê o que puder. Cada donativo ajuda a pôr-lhe um telhado novo.',
            again: 'Ver outra vez',
            close: 'Fechar o vídeo',
        },
        monthly: {
            title: 'Ajude todos os meses',
            text: 'As obras duram muitos meses. Com um donativo mensal, sabemos com o que podemos contar para continuar.',
            steps: [
                ['Escolhe o valor', 'Paga o primeiro mês com cartão, na página segura da Reduniq.'],
                ['Repete-se todos os meses', 'É cobrado no mesmo dia de cada mês. Recebe sempre um email com a confirmação.'],
                ['Cancela quando quiser', 'Basta abrir a ligação que vai em cada email. Não precisa de conta nem de telefonar.'],
            ],
            button: 'Doar todos os meses',
            already: 'Já ajuda todos os meses?',
            manage: 'Gerir ou cancelar',
            faq: [
                ['Posso doar todos os meses?', 'Sim, com cartão Visa ou Mastercard. Escolha «Todos os meses» quando carregar em doar. MB WAY, PIX, Multibanco e transferência servem só para donativos únicos.'],
                ['Como cancelo o donativo mensal?', 'Abra a ligação que vai em cada email, ou peça uma nova em «Gerir ou cancelar o donativo mensal». Também pode mudar o valor. Não há fidelização.'],
            ],
        },
        works: {
            title: 'Primeiro, é preciso salvar o telhado',
            text: 'É a obra mais urgente. É com a sua ajuda que vamos começar.',
            items: [
                ['Telhado e paredes', 'Um telhado novo e o reforço das fundações e das paredes de pedra.'],
                ['Água, luz e saneamento', 'Redes novas em toda a casa.'],
                ['Isolamento', 'Materiais que aguentem os invernos da montanha.'],
                ['Quartos, cozinha e convívio', 'Os espaços onde os peregrinos vão ser recebidos.'],
            ],
        },
        people: {
            title: 'Uma porta aberta para quem vem rezar',
            text: [
                'Numa primeira fase, a casa vai acolher o Apostolado. Depois, os sacerdotes e os peregrinos que chegam de todo o mundo.',
                'No futuro, queremos que seja também um refúgio para quem vier durante os acontecimentos anunciados por Nossa Senhora.',
            ],
            alt: 'A casa vista da rua, numa manhã de nevoeiro, com o telhado em parte caído',
        },
        auction: {
            title: 'Leilão solidário',
            text: 'Peças oferecidas para ajudar as obras da casa.',
            current: 'Lance atual',
            start: 'Valor mínimo',
            ends: 'Termina a',
        },
        faq: {
            title: 'Antes de doar',
            text: 'O Apostolado de Garabandal é uma associação sem fins lucrativos. Se tiver alguma dúvida, escreva-nos.',
            link: 'Transparência e recibos',
            href: '/transparencia',
            monthly: 'Gerir ou cancelar o donativo mensal',
            items: [
                ['Como posso pagar?', 'Com cartão, MB WAY, PIX, Multibanco ou transferência bancária. Os métodos disponíveis aparecem quando avança com o donativo.'],
                ['O pagamento é seguro?', 'Sim. Os pagamentos online são processados por parceiros certificados. Não guardamos os dados do seu cartão.'],
                ['Como funciona a transferência bancária?', 'Mostramos os dados da conta e pedimos que envie o comprovativo no próprio formulário. O donativo fica registado depois desse envio.'],
                ['Posso pedir recibo?', 'Sim. Enviamos a fatura por email depois de confirmarmos o pagamento. Se quiser, pode incluir o seu NIF ou CPF.'],
                ['Para que servem os donativos?', 'Para as obras da Casa de Acolhimento e para a missão do Apostolado: peregrinações, evangelização e projetos em curso.'],
            ],
        },
        closing: { title: 'Esta casa conta consigo', text: 'Dê o que puder. Grande ou pequeno, o seu donativo aproxima-a de abrir as portas. Deus lhe pague.' },
    },
    es: {
        hero: {
            alt: 'La casa de piedra cerca de Garabandal en su estado actual',
            title: 'Necesitamos tu ayuda',
            text: 'Esta casa, cerca de Garabandal, está en ruinas. Con tu donativo podrá volver a abrir sus puertas a quienes vienen a rezar a la Virgen.',
        },
        give: {
            question: '¿Cuánto quieres donar?',
            hint: 'También puedes escribir el importe.',
            less: 'Reducir el importe',
            more: 'Aumentar el importe',
            button: 'Donar',
            about: 'aprox.',
            charged: (euros: string) => `El pago se realiza en euros (${euros}).`,
            use: { EUR: 'Usar euros', BRL: 'Usar reales', USD: 'Usar dólares' },
            float: (p: number) => `${p} % recaudado`,
        },
        progress: {
            title: (p: number) => `Ya hemos alcanzado el ${p} %. ¿Nos ayudas?`,
            text: 'A la izquierda ves la casa hoy y a la derecha, el proyecto. La línea indica cuánto hemos recaudado. Deslízala para comparar las imágenes.',
            today: 'Hoy',
            project: 'Proyecto',
            slider: 'Comparar la casa actual con el proyecto',
            note: 'Fotografía real de la casa e ilustración del proyecto generada con IA. El resultado final puede variar.',
            raised: 'Recaudado',
            goal: 'Objetivo',
            count: 'Donativos recibidos',
        },
        film: {
            title: 'Ayúdanos a reconstruir esta casa',
            text: 'El tejado está en ruinas y hay que reforzar los muros. En el vídeo puedes ver el estado de la casa.',
            play: 'Ver el vídeo',
            note: null,
            endTitle: 'Esta casa te necesita',
            endText: 'Aporta lo que puedas. Cada donativo nos ayuda a poner un tejado nuevo.',
            again: 'Volver a ver',
            close: 'Cerrar el vídeo',
        },
        monthly: {
            title: 'Colabora cada mes',
            text: 'Las obras durarán muchos meses. Con un donativo mensual podremos planificar los trabajos.',
            steps: [
                ['Elige el importe', 'Paga el primer mes con tarjeta en la página segura de Reduniq.'],
                ['Se repite cada mes', 'El cargo se realiza el mismo día de cada mes. Recibirás un correo de confirmación.'],
                ['Cancela cuando quieras', 'Abre el enlace de cualquiera de los correos. No hace falta tener cuenta ni llamar.'],
            ],
            button: 'Donar cada mes',
            already: '¿Ya colaboras cada mes?',
            manage: 'Gestionar o cancelar',
            faq: [
                ['¿Puedo donar todos los meses?', 'Sí, con tarjeta Visa o Mastercard. Elige la opción mensual al donar. MB WAY, PIX, Multibanco y transferencia solo se admiten para donativos puntuales.'],
                ['¿Cómo cancelo mi donativo mensual?', 'Abre el enlace que recibes por correo o solicita otro en la página de gestión. También puedes cambiar el importe. No hay permanencia.'],
            ],
        },
        works: {
            title: 'Lo primero es reparar el tejado',
            text: 'Es la obra más urgente. Con tu ayuda podremos empezar.',
            items: [
                ['Tejado y muros', 'Un tejado nuevo y el refuerzo de los cimientos y los muros de piedra.'],
                ['Agua, luz y saneamiento', 'Instalaciones nuevas en toda la casa.'],
                ['Aislamiento', 'Materiales que resistan los inviernos de montaña.'],
                ['Dormitorios, cocina y zonas comunes', 'Los espacios donde recibiremos a los peregrinos.'],
            ],
        },
        people: {
            title: 'Una puerta abierta para quienes vienen a rezar',
            text: [
                'En una primera etapa la casa acogerá al Apostolado. Después recibiremos a sacerdotes y peregrinos de todo el mundo.',
                'En el futuro queremos que sirva también de refugio para quienes acudan durante los acontecimientos anunciados por la Virgen.',
            ],
            alt: 'La casa vista desde la calle una mañana de niebla, con parte del tejado hundido',
        },
        auction: {
            title: 'Subasta solidaria',
            text: 'Objetos donados para financiar las obras de la casa.',
            current: 'Puja actual',
            start: 'Puja mínima',
            ends: 'Finaliza el',
        },
        faq: {
            title: 'Antes de donar',
            text: 'El Apostolado de Garabandal es una asociación sin ánimo de lucro. Si tienes alguna duda, escríbenos.',
            link: 'Transparencia y recibos (PT)',
            href: '/transparencia',
            monthly: 'Gestionar o cancelar el donativo mensual',
            items: [
                ['¿Cómo puedo pagar?', 'Con tarjeta, MB WAY, PIX, Multibanco o transferencia bancaria. Verás los métodos disponibles al continuar.'],
                ['¿Es seguro el pago?', 'Sí. Los pagos en línea se realizan a través de proveedores certificados. No guardamos los datos de tu tarjeta.'],
                ['¿Cómo funciona la transferencia bancaria?', 'Te mostraremos los datos bancarios. Envía el justificante en el propio formulario para registrar tu donativo.'],
                ['¿Puedo pedir un recibo?', 'Sí. Te enviaremos la factura por correo electrónico al confirmar el pago. Si quieres, puedes incluir tu NIF o CPF.'],
                ['¿A qué se destinan los donativos?', 'A las obras de la casa de acogida y a la misión del Apostolado, que incluye peregrinaciones, evangelización y otros proyectos en curso.'],
            ],
        },
        closing: { title: 'Esta casa cuenta contigo', text: 'Aporta lo que puedas. Cada donativo nos acerca al día en que podamos abrir las puertas. Que Dios te lo pague.' },
    },
    en: {
        hero: {
            alt: 'The stone house near Garabandal as it is today',
            title: 'We need your help',
            text: 'This house near Garabandal is in ruins. With your gift, it will open its doors again and welcome those who come to pray to Our Lady.',
        },
        give: {
            question: 'How much would you like to give?',
            hint: 'You can also type an amount.',
            less: 'Decrease amount',
            more: 'Increase amount',
            button: 'Donate',
            about: 'about',
            charged: (euros: string) => `You will be charged in euros: ${euros}.`,
            use: { EUR: 'Use euros', BRL: 'Use reais', USD: 'Use US dollars' },
            float: (p: number) => `${p}% raised`,
        },
        progress: {
            title: (p: number) => `We have reached ${p}%. Now we need you.`,
            text: 'On the left, the house as it is today. On the right, how we want to leave it. The line marks the donations received so far. Drag it to see the whole house.',
            today: 'Today',
            project: 'Project',
            slider: 'Compare the house today with the project',
            note: 'Real photograph of the house and an AI-generated illustration of the project. The final result may differ.',
            raised: 'Raised',
            goal: 'Goal',
            count: 'Donations received',
        },
        film: {
            title: 'Help us rebuild this house',
            text: 'The roof is in ruins and the walls need reinforcing. We cannot do this alone. Watch the video to see the house as it is today.',
            play: 'Watch the video',
            note: 'The video is in Portuguese.',
            endTitle: 'This house needs you',
            endText: 'Give what you can. Every donation helps give it a new roof.',
            again: 'Watch again',
            close: 'Close the video',
        },
        monthly: {
            title: 'Help every month',
            text: 'The works will take many months. With monthly donations, we know what we can count on to keep going.',
            steps: [
                ['Choose the amount', 'Pay the first month by card, on Reduniq’s secure page.'],
                ['It repeats every month', 'You are charged on the same day each month, and always receive a confirmation by email.'],
                ['Cancel whenever you like', 'Just open the link in any of our emails. No account and no phone call needed.'],
            ],
            button: 'Donate every month',
            already: 'Already giving every month?',
            manage: 'Manage or cancel',
            faq: [
                ['Can I donate every month?', 'Yes, with a Visa or Mastercard. Choose “Every month” when you donate. MB WAY, PIX, Multibanco and bank transfer are for single donations only.'],
                ['How do I cancel a monthly donation?', 'Open the link in any of our emails, or request a new one under “Manage or cancel a monthly donation”. You can change the amount too. There is no commitment.'],
            ],
        },
        works: {
            title: 'First, we must save the roof',
            text: 'It is the most urgent work. With your help, this is where we begin.',
            items: [
                ['Roof and walls', 'A new roof, and reinforced foundations and stone walls.'],
                ['Water, power and sanitation', 'New systems throughout the house.'],
                ['Insulation', 'Materials that can stand the mountain winters.'],
                ['Bedrooms, kitchen and shared rooms', 'The spaces where pilgrims will be received.'],
            ],
        },
        people: {
            title: 'An open door for those who come to pray',
            text: [
                'At first, the house will be home to the Apostolate. Then it will receive priests and pilgrims arriving from all over the world.',
                'In the future, we want it to be a refuge too, for those who come during the events announced by Our Lady.',
            ],
            alt: 'The house seen from the street on a misty morning, with part of its roof fallen in',
        },
        auction: {
            title: 'Charity auction',
            text: 'Pieces donated to help fund the works.',
            current: 'Current bid',
            start: 'Starting price',
            ends: 'Ends',
        },
        faq: {
            title: 'Before you donate',
            text: 'The Garabandal Apostolate is a non-profit association. If you have any questions, please write to us.',
            link: null,
            href: null,
            monthly: 'Manage or cancel a monthly donation',
            items: [
                ['How can I pay?', 'By card, MB WAY, PIX, Multibanco or bank transfer. The available methods appear when you continue with your donation.'],
                ['Is the payment secure?', 'Yes. Online payments are processed by certified partners. We do not store your card details.'],
                ['How does bank transfer work?', 'We show you the account details and ask you to upload the proof of payment in the form. Your donation is registered once you send it.'],
                ['Can I request a receipt?', 'Yes. We email the invoice after confirming the payment. You can add your tax number if you wish.'],
                ['What are donations used for?', 'For the works on the Welcome House and for the mission of the Apostolate: pilgrimages, evangelisation and current projects.'],
            ],
        },
        closing: { title: 'This house is counting on you', text: 'Give what you can. Large or small, your donation brings it closer to opening its doors. May God reward you.' },
    },
};

export type DonationCopy = (typeof COPY)[keyof typeof COPY];

/** Euros sem casas decimais quando o valor é inteiro: «50 €», «€50». */
export const formatAmount = (value: number, isEn: boolean) => formatMoney(value, 'EUR', isEn);
