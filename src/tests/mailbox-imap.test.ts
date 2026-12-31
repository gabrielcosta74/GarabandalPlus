import { describe, expect, it } from 'vitest';
import { folderPath, folderUse, searchAttributes, searchWords, uidRanges } from '../lib/mailbox-imap';

const folder = (path: string, specialUse: string | undefined, ...flags: string[]) => ({ path, specialUse, flags: new Set(flags) });

describe('pastas do Zoho', () => {
    const all = [
        folder('Caixa de ‘A receber’', '\\Inbox', '\\HasNoChildren'),
        folder('Enviado', '\\Sent', '\\Noinferiors', '\\Sent'),
        folder('Archive', '\\Archive', '\\HasNoChildren'),
        folder('Junk', '\\Junk', '\\HasNoChildren'),
        folder('Spam', undefined, '\\Noinferiors', '\\Spam', '\\Junk'),
        folder('Modelos', undefined, '\\Noinferiors', '\\Templates'),
    ];
    const uses = Object.fromEntries(all.map((entry) => [entry.path, folderUse(entry, all)]));

    it('o spam é a pasta que o servidor declara, não a que tem o nome', () => {
        expect(uses.Spam).toBe('\\Junk');
        expect(uses.Junk).toBeNull();
    });
    it('sem pasta declarada fica o palpite pelo nome', () => {
        expect(uses.Archive).toBe('\\Archive');
        expect(uses.Enviado).toBe('\\Sent');
        expect(uses.Modelos).toBeNull();
    });
    it('a caixa de entrada é sempre INBOX', () => {
        expect(folderPath(all[0])).toBe('INBOX');
        expect(folderPath(all[1])).toBe('Enviado');
    });
});

describe('pesquisa', () => {
    it('palavras com * e endereços sem', () => {
        expect(searchWords('  inscrição  ana@exemplo.pt ')).toEqual([['inscrição*', 'inscrição'], ['ana@exemplo.pt']]);
        expect(searchWords('"*"')).toEqual([]);
    });
    it('envia as palavras como literal e um OR a menos do que os testes', () => {
        const tokens = searchAttributes('inscrição', true);
        expect(tokens.filter((t) => t.value === 'OR')).toHaveLength(5);
        expect(tokens.filter((t) => t.type === 'LITERAL')).toHaveLength(6);
        expect(tokens.some((t) => t.value === 'UNSEEN')).toBe(true);
    });
    it('junta uids seguidos', () => {
        expect(uidRanges([7, 3, 1, 2])).toBe('1:3,7');
        expect(uidRanges([])).toBe('');
    });
});
