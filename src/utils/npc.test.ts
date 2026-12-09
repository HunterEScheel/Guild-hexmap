import { describe, expect, it } from 'vitest';
import { generateNpc, npcFullName, parseLines, pick, reroll } from './npc';
import type { NpcConfig } from '../types';

/** Cycles through the given values in [0, 1). */
function seq(...values: number[]) {
  let i = 0;
  return () => values[i++ % values.length];
}

const config: NpcConfig = {
  firstNames: ['Mira', 'Tobin'],
  lastNames: ['Ashdown', 'Vell'],
  categories: [
    { name: 'Temperament', options: ['Gruff', 'Kind', 'Nervous'] },
    { name: 'Occupation', options: ['Smith'] },
    { name: 'Quirk', options: [] },
  ],
};

describe('NPC generation', () => {
  it('rolls one name each and one value per category, in order', () => {
    const npc = generateNpc(config, seq(0, 0.99, 0.5, 0));
    expect(npc.firstName).toBe('Mira');
    expect(npc.lastName).toBe('Vell');
    expect(npc.traits).toEqual([
      { category: 'Temperament', value: 'Kind' },
      { category: 'Occupation', value: 'Smith' },
      { category: 'Quirk', value: '' },
    ]);
  });

  it('never indexes past the end of a list', () => {
    expect(pick(['a', 'b'], () => 0.9999999)).toBe('b');
    expect(pick([], () => 0.5)).toBe('');
  });

  it('re-rolls to something different when it can', () => {
    for (let r = 0; r < 1; r += 0.1) {
      expect(reroll(['Gruff', 'Kind'], 'Gruff', () => r)).toBe('Kind');
    }
    expect(reroll(['Smith'], 'Smith', () => 0.3)).toBe('Smith');
  });
});

describe('NPC helpers', () => {
  it('names an NPC, or calls it unnamed', () => {
    const npc = { firstName: ' Mira ', lastName: 'Ashdown', traits: [], notes: '' };
    expect(npcFullName(npc)).toBe('Mira Ashdown');
    expect(npcFullName({ ...npc, firstName: '', lastName: ' ' })).toBe('Unnamed NPC');
  });

  it('reads one entry per line', () => {
    expect(parseLines(' Mira \r\n\nTobin\n  ')).toEqual(['Mira', 'Tobin']);
  });
});
