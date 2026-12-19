import type { ProofProblem } from './api';

export const FLOW_COPY = {
    pt: {
        dialog: 'Fazer um donativo',
        back: 'Voltar',
        close: 'Fechar',
        house: 'Casa de Acolhimento',
        change: 'Alterar',
        next: 'Continuar',
        perMonth: 'por mês',
        amount: {
            title: 'Quanto quer doar?',
            text: 'Precisamos de si. Dê o que puder: cada donativo ajuda a reerguer esta casa.',
            frequency: 'Com que frequência?',
            once: 'Uma vez',
            monthly: 'Todos os meses',
            hints: { once: 'Um só donativo', monthly: 'Ajuda o ano inteiro' },
            year: (total: string) => `${total} para a casa, ao fim de um ano`,
            monthlyNote: 'Só com cartão. Cancela quando quiser.',
            missing: 'Escreva um valor a partir de 1 €.',
        },
        person: {
            title: 'Quem está a ajudar?',
            text: 'Enviamos a confirmação do donativo para o seu email.',
            name: 'Nome completo',
            email: 'Email',
        },
        address: {
            title: 'Qual é a sua morada?',
            text: 'É obrigatória para emitirmos a fatura do seu donativo.',
            country: 'País',
            postalCode: 'Código postal',
            city: 'Cidade',
            address: 'Rua, número e andar',
            taxToggle: (label: string) => `Quero o meu ${label} na fatura`,
            taxLabel: 'NIF',
        },
        payment: {
            title: 'Como prefere pagar?',
            more: 'Outras formas de pagamento',
            invoice: 'Fatura em nome de',
            donate: 'Doar',
            opening: 'A abrir a página segura…',
            monthlyTitle: 'Confirme o donativo mensal',
            monthlyNote: (amount: string, day: string) => `Paga ${amount} hoje. Depois, cobramos ${amount} no seu cartão ${day}, até cancelar. Para cancelar, basta a ligação que vai em todos os emails.`,
            /** [nome, pista curta, o que acontece a seguir] */
            methods: {
                reduniq_mbway: ['MB WAY', 'Confirma no telemóvel', 'Último passo. A seguir escreve o seu número na página segura da Reduniq e confirma na app MB WAY.'],
                reduniq_multibanco: ['Multibanco', 'Paga com uma referência', 'Último passo. A seguir a Reduniq mostra a entidade e a referência para pagar.'],
                reduniq_card: ['Cartão', 'Visa ou Mastercard', 'Último passo. A seguir escreve os dados do cartão na página segura da Reduniq.'],
                reduniq_apple_pay: ['Apple Pay', 'Com o seu iPhone, iPad ou Mac', 'Último passo. A seguir confirma o pagamento na página segura da Reduniq.'],
                reduniq_pix: ['PIX', 'Para contas no Brasil', 'Último passo. A seguir aparece o QR Code da Reduniq com o total em reais. Inclui uma taxa de processamento e o IOF.'],
                bank_transfer: ['Transferência', 'Para o nosso IBAN', 'A seguir mostramos os dados da nossa conta.'],
            },
        },
        transfer: {
            title: 'Faça a transferência',
            text: 'Copie os dados para a aplicação do seu banco. Depois volte aqui para enviar o comprovativo.',
            amount: 'Valor',
            holder: 'Titular',
            bank: 'Banco',
            reference: 'Referência',
            copy: 'Copiar',
            copied: 'Copiado',
            next: 'Já fiz a transferência',
        },
        proof: {
            title: 'Envie o comprovativo',
            text: 'É com ele que confirmamos o seu donativo e emitimos a fatura.',
            choose: 'Escolher fotografia ou PDF',
            uploading: 'A enviar…',
            ready: 'Comprovativo recebido',
            replace: 'Escolher outro',
            limit: 'Até 10 MB',
            submit: 'Concluir donativo',
            missing: 'Escolha primeiro o comprovativo.',
        },
        done: {
            title: 'Deus lhe pague',
            text: 'Recebemos o seu comprovativo. Assim que confirmarmos a transferência, enviamos a fatura para',
            close: 'Voltar à página',
        },
        errors: {
            name: 'Escreva o seu nome.',
            email: 'Confirme o email. Exemplo: maria@gmail.com',
            country: 'Escolha o país.',
            postalCode: 'Confirme o código postal.',
            city: 'Escreva a cidade.',
            address: 'Escreva a morada.',
            nif: (label: string) => `Confirme os números do seu ${label}.`,
            checkout: 'Não foi possível abrir o pagamento. Nada foi cobrado. Tente outra vez.',
            transfer: 'Não foi possível registar o donativo. Tente outra vez.',
            proof: {
                type: 'Este ficheiro não serve. Envie uma fotografia ou um PDF.',
                size: 'O ficheiro é demasiado grande. O máximo são 10 MB.',
                failed: 'O envio falhou. Confirme a ligação à internet e tente outra vez.',
            } as Record<ProofProblem, string>,
        },
    },
    en: {
        dialog: 'Make a donation',
        back: 'Back',
        close: 'Close',
        house: 'Welcome House',
        change: 'Change',
        next: 'Continue',
        perMonth: 'a month',
        amount: {
            title: 'How much would you like to give?',
            text: 'We need you. Give what you can: every donation helps rebuild this house.',
            frequency: 'How often?',
            once: 'Once',
            monthly: 'Every month',
            hints: { once: 'A single gift', monthly: 'Help all year round' },
            year: (total: string) => `${total} for the house after one year`,
            monthlyNote: 'By card only. Cancel whenever you like.',
            missing: 'Enter an amount of €1 or more.',
        },
        person: {
            title: 'Who is helping?',
            text: 'We will send the confirmation to your email.',
            name: 'Full name',
            email: 'Email',
        },
        address: {
            title: 'What is your address?',
            text: 'We are required to have it to issue the invoice for your donation.',
            country: 'Country',
            postalCode: 'Postal code',
            city: 'City',
            address: 'Street, number and floor',
            taxToggle: (label: string) => `Add my ${label} to the invoice`,
            taxLabel: 'tax number',
        },
        payment: {
            title: 'How would you like to pay?',
            more: 'Other ways to pay',
            invoice: 'Invoice for',
            donate: 'Donate',
            opening: 'Opening the secure page…',
            monthlyTitle: 'Confirm your monthly donation',
            monthlyNote: (amount: string, day: string) => `You pay ${amount} today. After that, we charge ${amount} to your card ${day}, until you cancel. To cancel, just use the link in any of our emails.`,
            methods: {
                reduniq_mbway: ['MB WAY', 'Confirm on your phone', 'Last step. Next, you enter your number on the secure Reduniq page and confirm in the MB WAY app.'],
                reduniq_multibanco: ['Multibanco', 'Pay with a reference', 'Last step. Next, Reduniq shows you the entity and reference to pay.'],
                reduniq_card: ['Card', 'Visa or Mastercard', 'Last step. Next, you enter your card details on the secure Reduniq page.'],
                reduniq_apple_pay: ['Apple Pay', 'With your iPhone, iPad or Mac', 'Last step. Next, you confirm the payment on the secure Reduniq page.'],
                reduniq_pix: ['PIX', 'For accounts in Brazil', 'Last step. Next, you see the Reduniq QR code with the total in reais. It includes a processing fee and the IOF tax.'],
                bank_transfer: ['Bank transfer', 'To our IBAN', 'Next, we show you our account details.'],
            },
        },
        transfer: {
            title: 'Make the transfer',
            text: 'Copy these details into your bank’s app. Then come back here to send the proof of payment.',
            amount: 'Amount',
            holder: 'Account holder',
            bank: 'Bank',
            reference: 'Reference',
            copy: 'Copy',
            copied: 'Copied',
            next: 'I have made the transfer',
        },
        proof: {
            title: 'Send the proof of payment',
            text: 'We use it to confirm your donation and issue the invoice.',
            choose: 'Choose a photo or PDF',
            uploading: 'Uploading…',
            ready: 'Proof received',
            replace: 'Choose another',
            limit: 'Up to 10 MB',
            submit: 'Complete donation',
            missing: 'Choose the proof of payment first.',
        },
        done: {
            title: 'May God reward you',
            text: 'We have received your proof of payment. Once we confirm the transfer, we will send the invoice to',
            close: 'Back to the page',
        },
        errors: {
            name: 'Enter your name.',
            email: 'Check the email. Example: mary@gmail.com',
            country: 'Choose a country.',
            postalCode: 'Check the postal code.',
            city: 'Enter the city.',
            address: 'Enter the address.',
            nif: (label: string) => `Check the digits of your ${label}.`,
            checkout: 'We could not open the payment page. Nothing was charged. Please try again.',
            transfer: 'We could not register the donation. Please try again.',
            proof: {
                type: 'This file cannot be used. Send a photo or a PDF.',
                size: 'The file is too large. The maximum is 10 MB.',
                failed: 'The upload failed. Check your connection and try again.',
            } as Record<ProofProblem, string>,
        },
    },
};

export type FlowCopy = (typeof FLOW_COPY)['pt'] | (typeof FLOW_COPY)['en'];
export type MethodId = keyof (typeof FLOW_COPY)['pt']['payment']['methods'];

/**
 * Página da Reduniq de cada método (`payment.solution`). Testados na conta do
 * Apostolado em 2026-12-16. Se um for recusado, o servidor abre a lista geral.
 */
export const REDUNIQ_SOLUTIONS: Partial<Record<MethodId, number>> = {
    reduniq_mbway: 110,
    reduniq_multibanco: 111,
    reduniq_apple_pay: 115,
    reduniq_pix: 116,
    reduniq_card: 117,
};

type Methods = { main: MethodId[]; more: MethodId[]; usual: MethodId };

const BY_COUNTRY: Record<string, Methods> = {
    PT: { main: ['reduniq_pix', 'reduniq_mbway', 'reduniq_multibanco', 'reduniq_card', 'bank_transfer'], more: [], usual: 'reduniq_mbway' },
    BR: { main: ['reduniq_pix', 'reduniq_card'], more: ['bank_transfer', 'reduniq_mbway', 'reduniq_multibanco'], usual: 'reduniq_pix' },
};
const ELSEWHERE: Methods = { main: ['reduniq_pix', 'reduniq_card', 'bank_transfer'], more: ['reduniq_mbway', 'reduniq_multibanco'], usual: 'reduniq_card' };

/**
 * O PIX está sempre em primeiro: é o método com mais donativos. `usual` é o que
 * vem escolhido, conforme o país. O Apple Pay aparece logo a seguir ao cartão,
 * só onde funciona.
 */
export function methodsFor(country: string, applePay: boolean): Methods {
    const { main, more, usual } = BY_COUNTRY[country] ?? ELSEWHERE;
    return { main: applePay ? main.flatMap((id) => (id === 'reduniq_card' ? [id, 'reduniq_apple_pay' as const] : [id])) : main, more, usual };
}
