/** Pages under /admin that open without an admin session: the sign-in page and the accountant's page, which checks on its own. */
const OPEN_PATHS = ['/admin', '/admin/contabilista'];

export const isOpenAdminPath = (pathname: string | null) => OPEN_PATHS.includes((pathname || '').replace(/\/+$/, ''));

export type GateAnswer = 'admin' | 'refused' | 'unknown';

/** Only a clear refusal sends anyone away; a failed request can be tried again. */
export const gateAnswer = (status: number | null): GateAnswer =>
  status === 200 ? 'admin' : status === 401 || status === 403 ? 'refused' : 'unknown';
