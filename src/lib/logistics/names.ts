/**
 * Os nomes escritos à mão raramente batem certo com os da inscrição
 * ("Maria da Graça Teixeira" e "Maria das Graças Teixeira Chaves", ou "Victor"
 * e "Vitor"). Contamos palavras em comum, aceitando plurais e a troca de c por
 * ç, em vez de exigir igualdade.
 */
const STOP = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'del', 'la', 'van', 'von']);

const plain = (value: string) =>
    value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

const stem = (word: string) => word.replace(/(s|es)$/, '').replace(/c/g, 'k');

const wordsOf = (name: string) =>
    plain(name).split(/[^a-z0-9]+/).filter(word => word.length > 2 && !STOP.has(word)).map(stem);

/** Quantas palavras os dois nomes têm em comum. Duas ou mais já é a mesma pessoa. */
export function nameScore(a: string, b: string): number {
    const left = new Set(wordsOf(a));
    return wordsOf(b).filter(word => left.has(word)).length;
}

/** O campo pode trazer mais do que um nome ("Cynthia Londo, June Olson"). */
export const wantedNames = (text: string) =>
    text.split(/[,;]|\se\s/).map(name => name.trim()).filter(Boolean);
