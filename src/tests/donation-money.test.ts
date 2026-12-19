import { describe, expect, it } from 'vitest';
import { EUROS, formatMoney, parseAmount, PRESETS, STEPS, toEuros } from '../components/donations/page/money';

const reais = { currency: 'BRL', rate: 6.15 } as const;

describe('valores dos donativos', () => {
  it('lê milhares e decimais nas duas escritas', () => {
    expect(['1.500', '1,500', '30.000', '12,50', '12.5', '0', ''].map(parseAmount)).toEqual([1500, 1500, 30000, 12.5, 12.5, 0, 0]);
  });

  it('cobra em euros, inteiros a partir de 50 €', () => {
    expect(toEuros(123.45, EUROS)).toBe(123.45);
    expect(toEuros(500, reais)).toBe(81);
    expect(toEuros(100, reais)).toBe(16.26);
    expect(toEuros(5, reais)).toBe(0);
  });

  it('mostra cada moeda à maneira dela', () => {
    expect(formatMoney(1500, 'BRL', false).replace(/\s/g, ' ')).toBe('R$ 1.500');
    expect(formatMoney(1000, 'USD', true)).toBe('$1,000');
    expect(formatMoney(16.2, 'EUR', true)).toBe('€16.20');
  });

  it('os valores mensais ficam dentro do máximo de 5000 € e os − e + sobem sempre', () => {
    expect(Math.max(...PRESETS.BRL.monthly.map((value) => toEuros(value, reais)))).toBeLessThanOrEqual(5000);
    for (const steps of Object.values(STEPS)) expect([...steps].sort((a, b) => a - b)).toEqual(steps);
  });
});
