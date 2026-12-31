import { describe, expect, it } from 'vitest';
import { BLANKS, TEMPLATES, designOf, findBlanks, greetingFor } from '../app/admin/email/_components/email-templates';

const all = TEMPLATES.flatMap((t) => (['rui', 'equipe'] as const).map((sender) => ({ id: `${t.id}/${sender}`, sender, content: t.build(sender) })));
const textOf = (c: (typeof all)[number]['content']) => [c.subject, c.title, ...c.body, c.closing].join(' ');

describe('modelos de email', () => {
    it('têm ids únicos, assunto, título e texto nas duas vozes', () => {
        expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length);
        for (const { id, content } of all) {
            expect(content.subject, id).toBeTruthy();
            expect(content.title, id).toBeTruthy();
            expect(content.body.length, id).toBeGreaterThan(0);
        }
    });
    it('cada modelo muda de voz entre o Rui e a Equipe', () => {
        for (const t of TEMPLATES) expect(textOf(t.build('rui')), t.id).not.toBe(textOf(t.build('equipe')));
    });
    it('a Equipe nunca fala na primeira pessoa do singular', () => {
        for (const { id, sender, content } of all) {
            if (sender === 'equipe') expect(textOf(content), id).not.toMatch(/\b(eu|meu|minha|comigo|recebi|vou|estou|escrevo|volto|fico|gostaria|preciso|aguardo|agradeço)\b/i);
        }
    });
    it('despedem-se com «Abraço fraterno,», menos com fornecedores', () => {
        for (const t of TEMPLATES) {
            expect(designOf(t.build('rui')).farewell, t.id).toBe(t.topic === 'Fornecedores' ? 'Com os melhores cumprimentos,' : 'Abraço fraterno,');
        }
    });
    it('usam «membro», nunca «sócio», e só ligações do nosso site', () => {
        for (const { id, content } of all) {
            expect(textOf(content), id).not.toMatch(/s[oó]ci[oa]/i);
            if (content.button) expect(content.button.url, id).toMatch(/^https:\/\/apostoladodegarabandal\.com\//);
        }
    });
    it('os espaços por preencher só aparecem no texto, onde o envio os verifica', () => {
        for (const { id, content } of all) expect(`${content.subject}${content.title}${content.closing}`, id).not.toMatch(/\[/);
        expect(BLANKS.size).toBeGreaterThan(0);
        expect(findBlanks('Até [dia da resposta] e [nota minha]').map((b) => b.text)).toEqual(['[dia da resposta]']);
    });
});

describe('greetingFor', () => {
    const hi = (name: string) => greetingFor({ name, address: 'x@exemplo.pt' });
    it('usa o primeiro nome', () => {
        expect(hi('Teresa Vasconcelos')).toBe('Olá Teresa,');
        expect(hi('TERESA VASCONCELOS')).toBe('Olá Teresa,');
        expect(hi('Vasconcelos, Teresa')).toBe('Olá Teresa,');
        expect(hi('Padre Joaquim Reis')).toBe('Olá Padre Joaquim,');
    });
    it('fica sem nome quando não é uma pessoa ou não se sabe', () => {
        for (const name of ['', 'Hotel Mirador', 'Paróquia de São Bento', 'ana@exemplo.pt', 'user123']) expect(hi(name), name).toBe('Olá,');
        expect(greetingFor(null)).toBe('Olá,');
    });
});
