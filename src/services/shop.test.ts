import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The shop restocks from the admin's own catalog (hexmap.magic_items), not from
 * Open5e. These tests stand in a fake Supabase that returns fixed rows per
 * table, and capture the writes restock sends through admin-action.
 */

const tables: Record<string, unknown[]> = {};
const adminCalls: { action: string; payload: Record<string, unknown> }[] = [];

vi.mock('../supabase', () => {
  // Every query-builder method returns the builder; awaiting it yields the rows.
  const builder = (table: string) => {
    const b: Record<string, unknown> = {};
    for (const m of ['select', 'order', 'gt', 'eq']) b[m] = () => b;
    b.then = (resolve: (v: unknown) => void) => resolve({ data: tables[table] ?? [], error: null });
    return b;
  };
  return { supabase: { schema: () => ({ from: builder }) } };
});

vi.mock('../hooks/useFirebase', () => ({
  callAdminAction: vi.fn(async (action: string, payload: Record<string, unknown>) => {
    adminCalls.push({ action, payload });
    return { ok: true };
  }),
}));

const { executeRestock, searchMagicItems } = await import('./shop');

const item = (slug: string, name: string, rarity: string, description = '') => ({
  id: `id-${slug}`,
  slug,
  name,
  rarity,
  description,
});

function inserted() {
  return adminCalls
    .filter((c) => c.action === 'shop_insert_items')
    .flatMap((c) => c.payload.items as { item_index: string; quantity: number; rarity: string; description: string; price: string }[]);
}

beforeEach(() => {
  for (const k of Object.keys(tables)) delete tables[k];
  adminCalls.length = 0;
  tables.magic_items = [
    item('bag-of-holding', 'Bag of Holding', 'Uncommon', 'A bag.'),
    item('cloak-of-elvenkind', 'Cloak of Elvenkind', 'Uncommon'),
    item('boots-of-speed', 'Boots of Speed', 'Rare'),
    item('potion-of-healing', 'Potion of Healing', 'Common', 'You regain 2d4 + 2 hit points.'),
  ];
  tables.shop_inventory = [];
  tables.shop_restock_rules = [];
  tables.shop_restock_settings = [];
});

describe('restock from the catalog', () => {
  it('draws up to the set count of each rarity, and only that rarity', async () => {
    tables.shop_restock_settings = [
      { rarity: 'uncommon', count: 5 },
      { rarity: 'rare', count: 0 },
    ];

    await executeRestock();

    const rows = inserted();
    // Only two uncommon items exist, so five asked for still stocks two.
    expect(rows.map((r) => r.item_index).sort()).toEqual(['bag-of-holding', 'cloak-of-elvenkind']);
    expect(rows.every((r) => r.rarity === 'Uncommon' && r.quantity === 1)).toBe(true);
    expect(rows.find((r) => r.item_index === 'bag-of-holding')?.description).toBe('A bag.');
    expect(rows.every((r) => r.price === '300 gp')).toBe(true);
  });

  it('adds to an item already in stock instead of listing it twice', async () => {
    tables.shop_restock_settings = [{ rarity: 'rare', count: 1 }];
    tables.shop_inventory = [
      { id: 'inv-1', item_index: 'boots-of-speed', item_name: 'Boots of Speed', rarity: 'Rare', description: '', quantity: 2, price: '' },
    ];

    await executeRestock();

    expect(inserted()).toEqual([]);
    expect(adminCalls).toContainEqual({
      action: 'shop_update_quantity',
      payload: { id: 'inv-1', quantity: 3 },
    });
  });

  it('stocks a rule by its dice, with the catalog description, and keeps it out of the random draw', async () => {
    tables.shop_restock_settings = [{ rarity: 'common', count: 10 }];
    tables.shop_restock_rules = [
      { id: 'r1', item_index: 'potion-of-healing', item_name: 'Potion of Healing', rarity: 'Common', dice: '3', price: '50 gp', enabled: true },
    ];

    await executeRestock();

    expect(inserted()).toEqual([
      {
        item_index: 'potion-of-healing',
        item_name: 'Potion of Healing',
        rarity: 'Common',
        description: 'You regain 2d4 + 2 hit points.',
        quantity: 3,
        price: '50 gp',
      },
    ]);
  });

  it('ignores disabled rules', async () => {
    tables.shop_restock_rules = [
      { id: 'r1', item_index: 'boots-of-speed', item_name: 'Boots of Speed', rarity: 'Rare', dice: '2', price: '', enabled: false },
    ];

    await executeRestock();

    expect(inserted()).toEqual([]);
  });
});

describe('restock-rule search', () => {
  it('finds catalog items by any part of the name', async () => {
    const results = await searchMagicItems('of');
    expect(results.map((i) => i.slug).sort()).toEqual([
      'bag-of-holding',
      'boots-of-speed',
      'cloak-of-elvenkind',
      'potion-of-healing',
    ]);
    expect((await searchMagicItems('BOOTS')).map((i) => i.name)).toEqual(['Boots of Speed']);
  });
});
