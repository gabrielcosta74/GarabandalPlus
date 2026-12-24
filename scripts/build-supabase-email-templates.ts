/**
 * Gera supabase/templates/*.html com o mesmo desenho dos outros emails (src/lib/email/ui.ts).
 * O Supabase não os lê do repositório: depois de gerar, colar cada um no painel
 * (Authentication → Emails).
 *
 * Uso: npx tsx scripts/build-supabase-email-templates.ts
 */
import { writeFileSync } from 'node:fs';

const SITE = 'https://apostoladodegarabandal.com';
process.env.APP_URL = SITE;
process.env.NEXT_PUBLIC_APP_URL = SITE;

async function main() {
  const { Button, Header, Layout, LINK_STYLE, Note, Section, Text } = await import('../src/lib/email/ui');
  type Copy = { title: string; preview: string; text: string; button: string; fallback: string; ignore: string };

  const page = (locale: 'pt' | 'en', copy: Copy, url: string) => Layout({
    title: copy.title,
    preview: copy.preview,
    locale,
    children: `${Header({ title: copy.title })}${Section({
      children: `
        ${Text(copy.text)}
        ${Button({ label: copy.button, url })}
        ${Note(`${copy.fallback}<br><a href="${url}" style="${LINK_STYLE}word-break:break-all;">${url}</a>`)}
        ${Note(copy.ignore)}`,
    })}`,
  });
  const write = (file: string, en: string, pt: string) =>
    writeFileSync(`supabase/templates/${file}`, `{{ if eq .Data.language "en" }}\n${en}\n{{ else }}\n${pt}\n{{ end }}\n`.replace(/[ \t]+$/gm, ''));

  write(
    'confirmation.html',
    page('en', {
      title: 'Confirm your account',
      preview: 'One click and your account is active.',
      text: 'Welcome to the Garabandal Apostolate. To activate your account, use the button below.',
      button: 'Confirm account',
      fallback: 'If the button does not work, copy this link into your browser:',
      ignore: 'If you did not create this account, you can ignore this email.',
    }, '{{ .ConfirmationURL }}'),
    page('pt', {
      title: 'Confirme a sua conta',
      preview: 'Um clique e a sua conta fica ativa.',
      text: 'Bem-vindo(a) ao Apostolado de Garabandal. Para ativar a sua conta, use o botão abaixo.',
      button: 'Confirmar conta',
      fallback: 'Se o botão não funcionar, copie este link para o navegador:',
      ignore: 'Se não criou esta conta, pode ignorar este email.',
    }, '{{ .ConfirmationURL }}'),
  );

  const reset = 'auth/update-password?token_hash={{ .TokenHash }}&type=recovery';
  write(
    'recovery.html',
    page('en', {
      title: 'Reset your password',
      preview: 'Set a new password for your account.',
      text: 'We received a request to reset the password for your account. The link is valid for <strong>60 minutes</strong> and works only once.',
      button: 'Set new password',
      fallback: 'If the button does not work, copy this link into your browser:',
      ignore: 'Never share this link. If you did not ask for a new password, you can ignore this email.',
    }, `${SITE}/en/${reset}`),
    page('pt', {
      title: 'Recuperar password',
      preview: 'Defina uma nova password para a sua conta.',
      text: 'Recebemos um pedido para redefinir a password da sua conta. O link é válido por <strong>60 minutos</strong> e só funciona uma vez.',
      button: 'Definir nova password',
      fallback: 'Se o botão não funcionar, copie este link para o navegador:',
      ignore: 'Nunca partilhe este link. Se não pediu uma nova password, pode ignorar este email.',
    }, `${SITE}/${reset}`),
  );
}

main().catch((error) => { console.error(error); process.exit(1); });
