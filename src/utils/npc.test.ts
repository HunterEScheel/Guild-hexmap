import { describe, expect, it } from 'vitest';
import {
  canRoll,
  formatOptionLine,
  generateNpc,
  npcFullName,
  optionOdds,
  parseLines,
  parseOptionLine,
  pick,
  pickWeighted,
  reroll,
  rerollWeighted,
} from './npc';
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
    {
      name: 'Temperament',
      options: ['Gruff', 'Kind', 'Nervous'].map((value) => ({ value, weight: 1 })),
    },
    { name: 'Occupation', options: [{ value: 'Smith', weight: 1 }] },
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

describe('weighted characteristics', () => {
  const opts = [
    { value: 'Human', weight: 3 },
    { value: 'Elf', weight: 1 },
    { value: 'Golem', weight: 0 },
  ];

  it('splits the roll in proportion to the weights', () => {
    // total 4: [0, 3) is Human, [3, 4) is Elf
    expect(pickWeighted(opts, () => 0)).toBe('Human');
    expect(pickWeighted(opts, () => 0.74)).toBe('Human');
    expect(pickWeighted(opts, () => 0.75)).toBe('Elf');
    expect(pickWeighted(opts, () => 0.9999999)).toBe('Elf');
  });

  it('never rolls a weight-0 option, and rolls nothing when all are 0', () => {
    for (let r = 0; r < 1; r += 0.01) expect(pickWeighted(opts, () => r)).not.toBe('Golem');
    expect(pickWeighted([{ value: 'Golem', weight: 0 }], () => 0.5)).toBe('');
    expect(canRoll([{ value: 'Golem', weight: 0 }])).toBe(false);
  });

  it('re-rolls to a different rollable option', () => {
    for (let r = 0; r < 1; r += 0.1) expect(rerollWeighted(opts, 'Human', () => r)).toBe('Elf');
    expect(rerollWeighted([{ value: 'Solo', weight: 2 }], 'Solo', () => 0.5)).toBe('Solo');
  });

  it('reads and writes weights on Setup lines', () => {
    expect(parseOptionLine('Human x10')).toEqual({ value: 'Human', weight: 10 });
    expect(parseOptionLine(' Half-orc ×0.5 ')).toEqual({ value: 'Half-orc', weight: 0.5 });
    expect(parseOptionLine('Golem *0')).toEqual({ value: 'Golem', weight: 0 });
    expect(parseOptionLine('Elf')).toEqual({ value: 'Elf', weight: 1 });
    expect(parseOptionLine('Max x')).toEqual({ value: 'Max x', weight: 1 });
    expect(parseOptionLine('x10')).toEqual({ value: 'x10', weight: 1 });
    for (const o of [...opts, { value: 'Half-orc', weight: 0.5 }]) {
      expect(parseOptionLine(formatOptionLine(o))).toEqual(o);
    }
    expect(formatOptionLine({ value: 'Elf', weight: 1 })).toBe('Elf');
  });

  it('gives each option its share of the odds', () => {
    expect(optionOdds(opts)).toEqual([75, 25, 0]);
  });
});
