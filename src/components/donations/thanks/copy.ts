export const THANKS_COPY = {
    pt: {
        close: 'Fechar',
        back: 'Voltar à página',
        retry: 'Tentar outra vez',
        recheck: 'Verificar outra vez',
        notPaid: 'Não cheguei a pagar',
        receipt: (email: string) => `A confirmação e a fatura chegam a ${email}.`,
        receiptSoon: 'A confirmação e a fatura chegam por email dentro de minutos.',
        checking: {
            title: 'A confirmar o seu donativo…',
            text: 'Demora só uns segundos. Não feche esta página.',
            slow: 'O banco está a demorar um pouco mais. É normal: não feche a página nem pague outra vez.',
        },
        paid: {
            title: (name: string) => (name ? `Deus lhe pague, ${name}` : 'Deus lhe pague'),
            text: 'O seu donativo chegou. Com ele, esta casa está mais perto de voltar a abrir as portas.',
        },
        pending: { title: 'Ainda falta a confirmação', text: 'Se já pagou, não pague outra vez. Enviamos um email assim que o pagamento for confirmado.' },
        failed: { title: 'O pagamento não foi concluído', text: 'O donativo não ficou registado. Pode tentar outra vez, com o mesmo método ou com outro.' },
        unknown: { title: 'Não conseguimos confirmar agora', text: 'Se já pagou, não pague outra vez. Enviamos um email assim que o pagamento for confirmado.' },
        monthly: {
            text: 'O seu donativo mensal começou. Vai ajudar esta casa todos os meses.',
            note: (email: string) => `Enviámos a confirmação para ${email}, com a ligação para mudar ou cancelar.`,
            button: 'Ver o meu donativo',
        },
    },
    en: {
        close: 'Close',
        back: 'Back to the page',
        retry: 'Try again',
        recheck: 'Check again',
        notPaid: 'I did not pay',
        receipt: (email: string) => `Your confirmation and invoice are on their way to ${email}.`,
        receiptSoon: 'Your confirmation and invoice are on their way by email.',
        checking: {
            title: 'Confirming your donation…',
            text: 'It only takes a few seconds. Please keep this page open.',
            slow: 'The bank is taking a little longer. This is normal: please keep the page open and do not pay again.',
        },
        paid: {
            title: (name: string) => (name ? `May God reward you, ${name}` : 'May God reward you'),
            text: 'Your donation has arrived. It brings this house closer to opening its doors again.',
        },
        pending: { title: 'Still waiting for confirmation', text: 'If you have already paid, do not pay again. We will email you as soon as the payment is confirmed.' },
        failed: { title: 'The payment was not completed', text: 'Your donation was not registered. You can try again, with the same method or another one.' },
        unknown: { title: 'We could not confirm it right now', text: 'If you have already paid, do not pay again. We will email you as soon as the payment is confirmed.' },
        monthly: {
            text: 'Your monthly donation has started. Every month, you will help rebuild this house.',
            note: (email: string) => `We sent the confirmation to ${email}, with the link to change or cancel.`,
            button: 'See my donation',
        },
    },
};
