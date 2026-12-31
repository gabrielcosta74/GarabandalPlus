import { describe, expect, it } from 'vitest';
import { photosByEmail } from '../lib/mailbox-photos';

describe('photosByEmail', () => {
    const google = { avatar_url: 'https://g/ana' };
    it('usa a fotografia da conta Google quando não há outra', () => {
        expect(photosByEmail([{ id: '1', email: 'Ana@Exemplo.pt', user_metadata: google }], [], []).get('ana@exemplo.pt')).toBe('https://g/ana');
    });
    it('prefere a que a pessoa escolheu: membro, depois comunidade, depois Google', () => {
        const accounts = [{ id: '1', email: 'ana@exemplo.pt', user_metadata: google }];
        const profiles = [{ user_id: '1', avatar_url: 'https://c/ana' }];
        expect(photosByEmail(accounts, [], profiles).get('ana@exemplo.pt')).toBe('https://c/ana');
        expect(photosByEmail(accounts, [{ id: '1', email: null, avatar_url: 'https://m/ana' }], profiles).get('ana@exemplo.pt')).toBe('https://m/ana');
    });
    it('o dono da conta ganha a uma ficha com o mesmo email', () => {
        const photos = photosByEmail([{ id: '1', email: 'ana@exemplo.pt', user_metadata: google }], [{ id: '2', email: 'ana@exemplo.pt', avatar_url: 'https://m/outra' }], []);
        expect(photos.get('ana@exemplo.pt')).toBe('https://g/ana');
    });
    it('ignora endereços vazios e ligações que não são https', () => {
        expect(photosByEmail([{ id: '1', email: null, user_metadata: google }, { id: '2', email: 'b@exemplo.pt', user_metadata: { picture: 'javascript:x' } }], [], []).size).toBe(0);
    });
});
