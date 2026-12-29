import { describe, expect, it } from 'vitest';

import { demoMovements } from '../components/admin/contabilidade/demo-data';
import { matches } from '../components/admin/contabilidade/PorTratarTab';
import { groupFor, isFound, needsWork, proposalFor, workGroup } from '../components/admin/contabilidade/proposal';
import { missingDocument } from '../components/admin/contabilidade/ui';

const pending = demoMovements().filter(needsWork);

describe('what each movement asks of the admin', () => {
  it('only offers one click where nothing is left to decide', () => {
    expect(pending.length).toBeGreaterThan(0);
    for (const movement of pending) {
      const { action } = proposalFor(movement);
      expect(['confirm', 'link'].includes(action)).toBe(isFound(movement));
    }
  });

  it('never offers one click for a split or an uncertain invoice', () => {
    for (const movement of pending) {
      if (movement.split || ['ambiguous', 'manual_likely', 'likely'].includes(movement.suggestion?.confidence || '')) {
        if (groupFor(movement) !== 'linked') expect(proposalFor(movement).action).not.toBe('confirm');
      }
    }
  });

  it('always says what it is and why', () => {
    for (const movement of pending) {
      const { what, why } = proposalFor(movement);
      expect(what.trim()).not.toBe('');
      expect(why.trim()).not.toBe('');
    }
  });

  it('puts each one in a single group: yes, a paper, or a question', () => {
    const groups = pending.map(workGroup);
    expect(new Set(groups)).toEqual(new Set(['confirm', 'attach', 'choose']));
    pending.forEach((movement, index) => {
      expect(groups[index] === 'confirm').toBe(isFound(movement));
      if (groups[index] === 'attach') expect(missingDocument(movement)).toBe(true);
    });
  });

  it('keeps an approved expense without its invoice in the list', () => {
    const base = pending.find(missingDocument);
    expect(base).toBeDefined();
    expect(needsWork({ ...base!, status: 'reconciled' })).toBe(true);
  });
});

describe('search', () => {
  it('finds by amount with a comma and ignores accents', () => {
    const movement = { ...pending[0], amount: -23.5, description: 'LIMPEZA JOSÉ' };
    expect(matches(movement, '23,50')).toBe(true);
    expect(matches(movement, 'jose limpeza')).toBe(true);
    expect(matches(movement, '99,99')).toBe(false);
  });
});
