/**
 * Links universais (iOS) e App Links (Android) da app Garabandal+: os convites
 * `/rezar/CODIGO` abrem a app diretamente quando ela está instalada, sem passar
 * por esta página. Quem não a tem continua a ver a página do convite.
 *
 * A app declara só o domínio principal: o `www` redireciona e a Apple não segue
 * redirecionamentos.
 */
export const IOS_APP_ID = '4QNFKRVY89.com.apostoladodegarabandal.membros';
export const ANDROID_PACKAGE = 'com.apostoladodegarabandal.membros';

/**
 * Impressões digitais SHA-256 do certificado que assina a app no Google Play
 * (Play Console › Integridade da app › Assinatura da app). Sem elas o Android
 * não confirma o domínio e abre o link no navegador.
 */
export const ANDROID_CERT_SHA256: string[] = [
  'D4:B7:58:67:87:99:D0:E5:D7:B8:0A:12:3C:BF:6E:71:90:DA:FA:25:AB:9E:CE:1A:CF:FD:E4:64:15:92:7B:D5',
];

/** Os caminhos que a app abre. */
export const APP_LINK_PATHS = ['/rezar/*', '/p/*'];
