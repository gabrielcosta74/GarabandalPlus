import { supabaseBrowser } from '../../lib/supabase-browser';

/** Lê uma API da loja com a sessão de quem entrou. */
export async function fetchWithSession(url: string) {
    const { data: { session } } = await supabaseBrowser.auth.getSession();
    if (!session) throw new Error('No session');
    const response = await fetch(url, { headers: { Authorization: `Bearer ${session.access_token}` } });
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    return response.json();
}
