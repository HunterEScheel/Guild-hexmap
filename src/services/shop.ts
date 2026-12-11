import { supabase } from "../supabase";
import { callAdminAction } from "../hooks/useFirebase";

const OPEN5E_BASE = "https://api.open5e.com/v1";

// --- Types ---

export interface ShopItem {
  id: string;
  itemIndex: string;
  itemName: string;
  rarity: string;
  description: string;
  quantity: number;
  price: string;
}

export interface RestockRule {
  id: string;
  itemIndex: string;
  itemName: string;
  rarity: string;
  dice: string;
  price: string;
  enabled: boolean;
}

export interface RestockSettings {
  rarity: string;
  count: number;
}

export interface PurchasedItem {
  id: string;
  itemIndex: string;
  itemName: string;
  rarity: string;
  price: string;
  description: string;
  buyer: string | null;
  purchasedAt: string;
}

export interface EquipmentItem {
  index: string;
  name: string;
  category: string;
  cost: string;
  weight: string;
  damage?: string;
  armorClass?: string;
  properties?: string[];
  stealth?: string;
  strength?: string;
}

/** Rarities a catalog item can have, spelled as the shop shows them. */
export const MAGIC_ITEM_RARITIES = [
  "Common",
  "Uncommon",
  "Rare",
  "Very Rare",
  "Legendary",
  "Artifact",
] as const;
export type MagicItemRarity = (typeof MAGIC_ITEM_RARITIES)[number];

/**
 * One entry in the admin's magic-item catalog (hexmap.magic_items), which the
 * restock draws from. `slug` is what inventory rows and restock rules call
 * item_index.
 */
export interface MagicItem {
  id: string;
  slug: string;
  name: string;
  rarity: MagicItemRarity;
  description: string;
}

// --- Equipment (from Open5e) ---

let equipmentCache: EquipmentItem[] | null = null;

async function fetchPaginated<T>(baseUrl: string): Promise<T[]> {
  const results: T[] = [];
  let url: string | null = baseUrl;
  while (url) {
    const res = await fetch(url);
    const data = (await res.json()) as { next: string | null; results: T[] };
    results.push(...data.results);
    url = data.next;
  }
  return results;
}

export async function fetchEquipment(): Promise<EquipmentItem[]> {
  if (equipmentCache) return equipmentCache;

  const [weapons, armor] = await Promise.all([
    fetchPaginated<{
      slug: string; name: string; category: string; cost: string;
      weight: string; damage_dice: string; damage_type: string;
      properties: string[];
    }>(`${OPEN5E_BASE}/weapons/?format=json&limit=200`),
    fetchPaginated<{
      slug: string; name: string; category: string; cost: string;
      weight: string; ac_string: string; stealth_disadvantage: boolean;
      strength_requirement: number | null;
    }>(`${OPEN5E_BASE}/armor/?format=json&limit=200`),
  ]);

  const items: EquipmentItem[] = [];

  for (const w of weapons) {
    items.push({
      index: w.slug,
      name: w.name,
      category: w.category,
      cost: w.cost || "—",
      weight: w.weight || "—",
      damage: w.damage_dice ? `${w.damage_dice} ${w.damage_type}` : undefined,
      properties: w.properties?.length ? w.properties : undefined,
    });
  }

  for (const a of armor) {
    items.push({
      index: a.slug,
      name: a.name,
      category: a.category,
      cost: a.cost || "—",
      weight: a.weight || "—",
      armorClass: a.ac_string || undefined,
      stealth: a.stealth_disadvantage ? "Disadvantage" : undefined,
      strength: a.strength_requirement ? `Str ${a.strength_requirement}` : undefined,
    });
  }

  equipmentCache = items;
  return items;
}

// --- Shop Inventory (Supabase) ---

export async function fetchShopInventory(): Promise<ShopItem[]> {
  const { data, error } = await supabase
    .schema("hexmap").from("shop_inventory")
    .select("*")
    .gt("quantity", 0)
    .order("rarity")
    .order("item_name");

  if (error) {
    console.error("Shop inventory fetch error:", error);
    return [];
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    itemIndex: row.item_index,
    itemName: row.item_name,
    rarity: row.rarity,
    description: row.description,
    quantity: row.quantity,
    price: row.price ?? "",
  }));
}

// --- Restock Rules (Supabase) ---

export async function fetchRestockRules(): Promise<RestockRule[]> {
  const { data } = await supabase
    .schema("hexmap").from("shop_restock_rules")
    .select("*")
    .order("item_name");

  return (data ?? []).map((row) => ({
    id: row.id,
    itemIndex: row.item_index,
    itemName: row.item_name,
    rarity: row.rarity,
    dice: row.dice,
    price: row.price ?? "",
    enabled: row.enabled,
  }));
}

export async function addRestockRule(
  itemIndex: string,
  itemName: string,
  rarity: string,
  dice: string
): Promise<void> {
  await callAdminAction("restock_rule_upsert", {
    itemIndex,
    itemName,
    rarity,
    dice,
    price: "",
    enabled: true,
  });
}

export async function updateRestockRule(
  id: string,
  updates: Partial<{ dice: string; price: string; rarity: string; enabled: boolean }>
): Promise<void> {
  await callAdminAction("restock_rule_update", { id, ...updates });
}

export async function deleteRestockRule(id: string): Promise<void> {
  await callAdminAction("restock_rule_delete", { id });
}

// --- Restock Settings ---

export async function fetchRestockSettings(): Promise<RestockSettings[]> {
  const { data } = await supabase
    .schema("hexmap").from("shop_restock_settings")
    .select("*")
    .order("rarity");

  return (data ?? []).map((row) => ({
    rarity: row.rarity,
    count: row.count,
  }));
}

export async function updateRestockSetting(
  rarity: string,
  count: number
): Promise<void> {
  await callAdminAction("restock_setting_update", { rarity, count });
}

// --- Dice Rolling ---

export function rollDice(dice: string): number {
  // Supports: "1d4", "2d6+1", "1d4+2", "3", etc.
  const match = dice.match(/^(\d+)d(\d+)([+-]\d+)?$/);
  if (!match) return parseInt(dice, 10) || 0;

  const count = parseInt(match[1], 10);
  const sides = parseInt(match[2], 10);
  const modifier = parseInt(match[3] ?? "0", 10);

  let total = modifier;
  for (let i = 0; i < count; i++) {
    total += 1 + Math.floor(Math.random() * sides);
  }
  return Math.max(0, total);
}

// --- Magic-item catalog (Supabase) ---

function mapMagicItem(row: Record<string, unknown>): MagicItem {
  return {
    id: row.id as string,
    slug: row.slug as string,
    name: row.name as string,
    rarity: row.rarity as MagicItemRarity,
    description: (row.description as string) ?? "",
  };
}

/** Admin-only (row-level security): the whole catalog, by name. */
export async function fetchMagicItems(): Promise<MagicItem[]> {
  const { data, error } = await supabase
    .schema("hexmap").from("magic_items")
    .select("*")
    .order("name");
  if (error) throw new Error(error.message);
  return (data ?? []).map(mapMagicItem);
}

/** Adds an item (no id) or updates one. Returns it as stored. */
export async function saveMagicItem(item: {
  id?: string;
  name: string;
  rarity: MagicItemRarity;
  description: string;
}): Promise<MagicItem> {
  const data = await callAdminAction("magic_item_save", { ...item });
  return mapMagicItem(data.item as Record<string, unknown>);
}

export async function deleteMagicItem(id: string): Promise<void> {
  await callAdminAction("magic_item_delete", { id });
}

// --- Restock Execution ---

const DEFAULT_PRICES: Record<string, string> = {
  common: "75 gp",
  uncommon: "300 gp",
  rare: "2,500 gp",
  "very rare": "25,000 gp",
  legendary: "75,000 gp",
  artifact: "Priceless",
};

function defaultPrice(rarity: string): string {
  return DEFAULT_PRICES[rarity.toLowerCase()] ?? "Ask DM";
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Fill the shop from the catalog. For each rarity in the restock settings, that
 * many items are drawn at random from the catalog items of that rarity; then
 * each enabled restock rule adds its dice roll of its item. An item already in
 * stock has its quantity raised instead of getting a second row.
 */
export async function executeRestock(): Promise<{ added: number }> {
  const [settings, rules, catalog, currentInventory] = await Promise.all([
    fetchRestockSettings(),
    fetchRestockRules(),
    fetchMagicItems(),
    fetchShopInventory(),
  ]);

  const existingByIndex = new Map<string, ShopItem>();
  for (const item of currentInventory) {
    existingByIndex.set(item.itemIndex, item);
  }

  const inserts: {
    item_index: string;
    item_name: string;
    rarity: string;
    description: string;
    quantity: number;
    price: string;
  }[] = [];
  // New rows, by item_index, so a second draw of the same new item adds to it.
  const insertsByIndex = new Map<string, (typeof inserts)[number]>();

  // Track quantity bumps so we issue one update per existing row
  const bumps = new Map<string, number>(); // id -> delta

  const stock = (
    index: string,
    name: string,
    rarity: string,
    description: string,
    qty: number,
    price: string
  ) => {
    const existing = existingByIndex.get(index);
    if (existing) {
      bumps.set(existing.id, (bumps.get(existing.id) ?? 0) + qty);
      return;
    }
    const pending = insertsByIndex.get(index);
    if (pending) {
      pending.quantity += qty;
      return;
    }
    const row = { item_index: index, item_name: name, rarity, description, quantity: qty, price };
    inserts.push(row);
    insertsByIndex.set(index, row);
  };

  // Items with a rule are stocked by the rule, not the random draw.
  const ruleIndexes = new Set(
    rules.filter((r) => r.enabled).map((r) => r.itemIndex)
  );

  for (const setting of settings) {
    if (setting.count <= 0) continue;
    const pool = catalog.filter(
      (i) => i.rarity.toLowerCase() === setting.rarity.toLowerCase() && !ruleIndexes.has(i.slug)
    );
    for (const item of shuffle(pool).slice(0, setting.count)) {
      stock(item.slug, item.name, item.rarity, item.description, 1, defaultPrice(item.rarity));
    }
  }

  const catalogBySlug = new Map(catalog.map((i) => [i.slug, i]));
  for (const rule of rules) {
    if (!rule.enabled) continue;
    const qty = rollDice(rule.dice);
    if (qty <= 0) continue;
    // A rule written before the catalog existed may name an item that is not in
    // it; it still stocks, just without a description.
    const detail = catalogBySlug.get(rule.itemIndex);
    stock(
      rule.itemIndex,
      rule.itemName,
      rule.rarity,
      detail?.description ?? "",
      qty,
      rule.price || defaultPrice(rule.rarity)
    );
  }

  // Apply all writes via admin-action (one quantity-update per existing row,
  // one batch insert for new items).
  const currentQtyById = new Map<string, number>();
  for (const item of currentInventory) currentQtyById.set(item.id, item.quantity);
  await Promise.all(
    [...bumps.entries()].map(([id, delta]) =>
      callAdminAction("shop_update_quantity", {
        id,
        quantity: (currentQtyById.get(id) ?? 0) + delta,
      })
    )
  );
  if (inserts.length > 0) {
    await callAdminAction("shop_insert_items", { items: inserts });
  }

  return { added: inserts.length };
}

export async function purchaseItem(
  id: string,
  buyer?: string | null
): Promise<void> {
  // Player-facing: goes through a Postgres RPC that decrements or deletes
  // and logs the purchase into shop_purchases with the buyer's name.
  const { error } = await supabase.schema("hexmap").rpc("purchase_shop_item", {
    p_id: id,
    p_buyer: buyer ?? null,
  });
  if (error) throw new Error(`purchase_shop_item failed: ${error.message}`);
}

/**
 * Purchase a piece of equipment (weapon, armor, or other Open5e item).
 * Equipment isn't stocked in shop_inventory — it's fetched from Open5e — so
 * we route through a dedicated RPC that takes the item's snapshot fields
 * directly and logs the purchase into shop_purchases.
 */
export async function purchaseEquipment(
  buyer: string,
  item: EquipmentItem
): Promise<void> {
  const parts: string[] = [];
  if (item.damage) parts.push(`Damage: ${item.damage}`);
  if (item.armorClass) parts.push(`AC: ${item.armorClass}`);
  if (item.weight && item.weight !== "—") parts.push(`Weight: ${item.weight}`);
  if (item.properties?.length)
    parts.push(`Properties: ${item.properties.join(", ")}`);
  if (item.stealth) parts.push(item.stealth);
  if (item.strength) parts.push(item.strength);

  const { error } = await supabase.schema("hexmap").rpc("purchase_equipment", {
    p_buyer: buyer,
    p_item_index: item.index,
    p_item_name: item.name,
    p_category: item.category,
    p_cost: item.cost,
    p_description: parts.join("\n"),
  });
  if (error) throw new Error(error.message);
}

/**
 * Sell a purchased item back for 75% of its gp value. Credits the owner's
 * character gold and removes the item. Returns the gp credited.
 */
export async function sellPurchase(
  id: string,
  player: string
): Promise<number> {
  const { data, error } = await supabase.schema("hexmap").rpc("sell_purchase", {
    p_id: id,
    p_player: player,
  });
  if (error) throw new Error(`sell_purchase failed: ${error.message}`);
  return Number(data) || 0;
}

/** Dispose of a purchased item (removes it, no gold back). */
export async function disposePurchase(
  id: string,
  player: string
): Promise<void> {
  const { error } = await supabase.schema("hexmap").rpc("dispose_purchase", {
    p_id: id,
    p_player: player,
  });
  if (error) throw new Error(`dispose_purchase failed: ${error.message}`);
}

export async function fetchShopPurchases(): Promise<PurchasedItem[]> {
  const { data, error } = await supabase
    .schema("hexmap").from("shop_purchases")
    .select("*")
    .order("purchased_at", { ascending: false });
  if (error) {
    console.error("Shop purchases fetch error:", error);
    return [];
  }
  return (data ?? []).map((row) => ({
    id: row.id,
    itemIndex: row.item_index,
    itemName: row.item_name,
    rarity: row.rarity,
    price: row.price ?? "",
    description: row.description ?? "",
    buyer: row.buyer,
    purchasedAt: row.purchased_at,
  }));
}

export async function updateShopItemPrice(
  id: string,
  price: string
): Promise<void> {
  await callAdminAction("shop_update_price", { id, price });
}

// --- Magic Item Search (for adding restock rules) ---

/** Catalog items whose name contains `query`, at most 20. */
export async function searchMagicItems(query: string): Promise<MagicItem[]> {
  const q = query.trim().toLowerCase();
  const all = await fetchMagicItems();
  return all.filter((i) => i.name.toLowerCase().includes(q)).slice(0, 20);
}
