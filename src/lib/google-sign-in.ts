import { supabaseBrowser } from './supabase-browser';

/** Abre a entrada com a conta Google e volta pelo /auth-callback. */
export async function signInWithGoogle({ referralCode, locale, next }: { referralCode?: string; locale?: string; next?: string }) {
    const params = new URLSearchParams();
    if (referralCode) params.set('ref', referralCode);
    if (locale) params.set('locale', locale);
    if (next) params.set('next', next);
    const qs = params.toString();
    const { error } = await supabaseBrowser.auth.signInWithOAuth({
        provider: 'google',
        options: {
            redirectTo: `${window.location.origin}/auth-callback${qs ? `?${qs}` : ''}`,
            queryParams: { access_type: 'offline', prompt: 'consent' },
        },
    });
    if (error) throw error;
}
