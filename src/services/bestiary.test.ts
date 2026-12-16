import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Random encounters and creature search read hexmap.bestiary (the bestiary the
 * tablet app edits), not Open5e. A fake Supabase returns fixed rows and records
 * the filters each query applied.
 */

let rows: unknown[] = [];
const calls: [string, ...unknown[]][] = [];

vi.mock('../supabase', () => {
  const builder = () => {
    const b: Record<string, unknown> = {};
    for (const m of ['select', 'order', 'gt', 'lte', 'ilike', 'limit']) {
      b[m] = (...args: unknown[]) => { calls.push([m, ...args]); return b; };
    }
    b.then = (resolve: (v: unknown) => void) => resolve({ data: rows, error: null });
    return b;
  };
  return { supabase: { schema: () => ({ from: builder }) } };
});

const { encounterPool, generateEncounter, searchCreatures } = await import('./bestiary');

const m = (name: string, cr: number, xp: number, terrains: string[]) =>
  ({ index: name.toLowerCase(), name, type: 'Beast', size: 'Medium', cr, xp, hp: 10, ac: 12, terrains });

beforeEach(() => { rows = []; calls.length = 0; });

describe('encounterPool', () => {
  const all = [
    m('Wolf', 0.25, 50, ['forest', 'plains']),
    m('Owlbear', 3, 700, ['forest']),
    m('Wanderer', 1, 200, ['any']),
    m('Hermit', 2, 450, []),
    m('Rat', 0, 10, ['forest']),
    m('Dragon', 17, 18000, ['forest']),
  ];

  it('keeps monsters tagged with the terrain or untagged, within the tier cap and above CR 0', () => {
    expect(encounterPool(all, 'forest', 1).map((c) => c.name)).toEqual(['Wolf', 'Owlbear', 'Wanderer', 'Hermit']);
    expect(encounterPool(all, 'desert', 1).map((c) => c.name)).toEqual(['Wanderer', 'Hermit']);
    expect(encounterPool(all, 'forest', 4).map((c) => c.name)).toContain('Dragon');
  });

  it('leaves out monsters tagged only with other terrains', () => {
    expect(encounterPool(all, 'swamp', 4).map((c) => c.name)).toEqual(['Wanderer', 'Hermit']);
  });

  it('uses XP as combat points and derives the tier from CR', () => {
    const [owlbear] = encounterPool([m('Owlbear', 3, 700, ['forest'])], 'forest', 1);
    expect(owlbear).toMatchObject({ challengeRating: 3, combatPoints: 700, tier: 1, hitPoints: 10, armorClass: 12 });
  });
});

describe('generateEncounter', () => {
  it('builds an encounter from bestiary rows, capped at the tier CR', async () => {
    rows = [m('Wolf', 0.25, 50, ['forest']), m('Owlbear', 3, 700, ['forest'])];
    const enc = await generateEncounter('forest', 1);
    expect(enc).not.toBeNull();
    expect(enc!.totalCreatures).toBeGreaterThanOrEqual(2);
    expect(calls).toContainEqual(['lte', 'cr', 5]);
  });

  it('has no CR cap at tier 4 and returns null when nothing fits', async () => {
    rows = [m('Wolf', 0.25, 50, ['forest'])];
    expect(await generateEncounter('desert', 4)).toBeNull();
    rows = [m('Hermit', 2, 450, [])];
    expect(await generateEncounter('desert', 4)).not.toBeNull();
    expect(calls.some(([c]) => c === 'lte')).toBe(false);
  });
});

describe('searchCreatures', () => {
  it('searches names case-insensitively and escapes LIKE wildcards', async () => {
    rows = [m('Wolf', 0.25, 50, ['forest'])];
    const res = await searchCreatures(' wo%lf ');
    expect(calls).toContainEqual(['ilike', 'name', '%wo\\%lf%']);
    expect(res).toEqual([{ index: 'wolf', name: 'Wolf', size: 'Medium', type: 'Beast', challengeRating: 0.25, hitPoints: 10, armorClass: 12 }]);
  });

  it('skips queries under 2 characters', async () => {
    expect(await searchCreatures('w')).toEqual([]);
    expect(calls).toEqual([]);
  });
});
