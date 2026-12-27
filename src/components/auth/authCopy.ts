/** O mesmo mínimo da página que define uma nova password. */
export const MIN_PASSWORD = 8;

export type AuthErrorKey = 'credentials' | 'unconfirmed' | 'exists' | 'weak' | 'wait' | 'network' | 'callback' | 'generic';

/** Traduz os erros do Supabase, que chegam em inglês técnico. */
export function authErrorKey(error: unknown): AuthErrorKey {
    const { code = '', message = '', status = 0 } = (error ?? {}) as { code?: string; message?: string; status?: number };
    const text = `${code} ${message}`.toLowerCase();
    if (/invalid_credentials|invalid login/.test(text)) return 'credentials';
    if (/email_not_confirmed|not confirmed/.test(text)) return 'unconfirmed';
    if (/already_exists|email_exists|already registered/.test(text)) return 'exists';
    if (/weak_password|password should/.test(text)) return 'weak';
    if (status === 429 || /rate limit|rate_limit|security purposes/.test(text)) return 'wait';
    if (/failed to fetch|network|load failed/.test(text)) return 'network';
    return 'generic';
}

export const AUTH_COPY = {
    pt: {
        modes: 'Entrar ou criar conta',
        login: 'Entrar',
        create: 'Criar conta',
        loginTitle: 'Entre na sua conta',
        loginText: 'Veja as suas inscrições, encomendas e livros digitais.',
        createTitle: 'Crie a sua conta',
        createText: 'É grátis. Guarda num só lugar as suas inscrições, encomendas e livros digitais.',
        google: 'Continuar com Google',
        or: 'ou com o seu email',
        email: 'Email',
        password: 'Password',
        newPassword: 'Escolha uma password',
        passwordHint: 'Pelo menos 8 caracteres.',
        reveal: { show: 'Mostrar', hide: 'Ocultar' },
        forgot: 'Esqueceu-se?',
        accept: 'Li e aceito os',
        terms: 'Termos e Condições',
        and: 'e a',
        privacy: 'Política de Privacidade',
        createButton: 'Criar conta',
        entering: 'A entrar',
        creating: 'A criar a conta',
        help: 'Precisa de ajuda?',
        helpLink: 'Fale connosco pelo WhatsApp',
        fieldErrors: {
            email: 'Confirme o email. Exemplo: maria@gmail.com',
            password: 'Escreva a sua password.',
            newPassword: 'A password precisa de pelo menos 8 caracteres.',
            terms: 'Para criar a conta, é preciso aceitar os termos.',
        },
        failures: {
            credentials: 'O email ou a password não estão certos. Confirme os dois e tente de novo.',
            unconfirmed: 'Falta confirmar o seu email. Abra a mensagem que lhe enviámos ou peça outra.',
            exists: 'Já existe uma conta com este email.',
            weak: 'Esta password é fácil de adivinhar. Escolha outra.',
            wait: 'Foram feitas muitas tentativas. Aguarde um minuto e tente de novo.',
            network: 'Não foi possível ligar. Confirme a internet e tente de novo.',
            callback: 'Não foi possível concluir a entrada. Tente de novo.',
            generic: 'Algo correu mal. Tente de novo.',
        } as Record<AuthErrorKey, string>,
        goLogin: 'Entrar na conta',
        resendConfirm: 'Pedir novo email',
        sentTitle: 'Confirme o seu email',
        sentText: 'Enviámos uma mensagem para',
        sentAction: 'Abra-a e toque na ligação para ativar a conta.',
        spam: 'Se não a encontrar, veja também a pasta de spam ou lixo.',
        resend: 'Enviar de novo',
        resendIn: (seconds: number) => `Enviar de novo em ${seconds} s`,
        resent: 'Email enviado.',
        resendFailed: 'Não foi possível enviar. Tente de novo daqui a pouco.',
        code: {
            title: 'Código do telemóvel',
            text: 'Introduza o código.',
            label: 'Código de seis dígitos',
            confirm: 'Confirmar',
            confirming: 'A confirmar',
            leave: 'Entrar com outra conta',
            failures: {
                wrong: 'Esse código não está certo. Espere pelo próximo e tente de novo.',
                'slow-down': 'Foram feitas muitas tentativas. Aguarde um minuto e tente de novo.',
                offline: 'Não foi possível ligar. Confirme a internet e tente de novo.',
            },
        },
    },
    en: {
        modes: 'Sign in or create an account',
        login: 'Sign in',
        create: 'Create account',
        loginTitle: 'Sign in to your account',
        loginText: 'See your registrations, orders and digital books.',
        createTitle: 'Create your account',
        createText: 'It is free, and keeps your registrations, orders and digital books in one place.',
        google: 'Continue with Google',
        or: 'or with your email',
        email: 'Email',
        password: 'Password',
        newPassword: 'Choose a password',
        passwordHint: 'At least 8 characters.',
        reveal: { show: 'Show', hide: 'Hide' },
        forgot: 'Forgot it?',
        accept: 'I have read and accept the',
        terms: 'Terms and Conditions',
        and: 'and the',
        privacy: 'Privacy Policy',
        createButton: 'Create account',
        entering: 'Signing in',
        creating: 'Creating your account',
        help: 'Need help?',
        helpLink: 'Talk to us on WhatsApp',
        fieldErrors: {
            email: 'Check the email. Example: mary@gmail.com',
            password: 'Enter your password.',
            newPassword: 'The password needs at least 8 characters.',
            terms: 'Please accept the terms to create your account.',
        },
        failures: {
            credentials: 'The email or password is not right. Check both and try again.',
            unconfirmed: 'Your email is not confirmed yet. Open the message we sent you or ask for another.',
            exists: 'There is already an account with this email.',
            weak: 'This password is easy to guess. Please choose another.',
            wait: 'Too many attempts. Wait a minute and try again.',
            network: 'We could not connect. Check your internet and try again.',
            callback: 'We could not finish signing you in. Please try again.',
            generic: 'Something went wrong. Please try again.',
        } as Record<AuthErrorKey, string>,
        goLogin: 'Sign in',
        resendConfirm: 'Send a new email',
        sentTitle: 'Confirm your email',
        sentText: 'We sent a message to',
        sentAction: 'Open it and tap the link to activate your account.',
        spam: 'If you cannot find it, check your spam or junk folder too.',
        resend: 'Send again',
        resendIn: (seconds: number) => `Send again in ${seconds}s`,
        resent: 'Email sent.',
        resendFailed: 'We could not send it. Please try again shortly.',
        code: {
            title: 'Code from your phone',
            text: 'Enter the code.',
            label: 'Six-digit code',
            confirm: 'Confirm',
            confirming: 'Confirming',
            leave: 'Use another account',
            failures: {
                wrong: 'That code is not right. Wait for the next one and try again.',
                'slow-down': 'Too many attempts. Wait a minute and try again.',
                offline: 'We could not connect. Check your internet and try again.',
            },
        },
    },
};
