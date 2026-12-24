/**
 * Tokens visuais dos emails — espelham o tema do site (src/app/globals.css, @theme):
 * a escala brand, ink, paper e line, e a letra Inter da página inicial.
 * As peças que os usam estão em ./ui.ts.
 *
 * Os clientes de email não suportam variáveis CSS nem oklch, por isso os valores são hex.
 */
export const EMAIL_THEME = {
  // Azul da marca (site: --color-brand e escala). Só para o botão principal e ligações.
  brand: '#3563e9',
  brand700: '#2b51c7',

  // Neutros (site: ink, ink-soft, muted, line, paper)
  ink: '#0f1b33',
  inkSoft: '#1b2a4a',
  muted: '#5b6475',
  line: '#e2e7f0',
  paper: '#f4f6fa',
  white: '#ffffff',

  // Estados: só na cor do texto, nunca em caixas coloridas.
  success: '#15803d',
  error: '#c81e1e',
} as const;

// Inter chega por webfont (Apple Mail, iPhone, Thunderbird). O Gmail e o Outlook
// ignoram webfonts e usam a letra de sistema mais próxima.
export const EMAIL_FONT_STACK =
  "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
export const EMAIL_FONT_URL =
  'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap';
