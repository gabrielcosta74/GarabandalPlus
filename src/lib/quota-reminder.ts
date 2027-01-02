import { getAppUrl } from './config';

/** Onde a pessoa paga a quota, já com a entrada na conta pelo caminho. */
export const membershipUrl = (locale: 'pt' | 'en') => locale === 'en'
  ? `${getAppUrl()}/en/login?next=/en/member/quota`
  : `${getAppUrl()}/login?next=/member/quota`;
