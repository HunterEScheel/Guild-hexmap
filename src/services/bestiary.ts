import type { ChallengeTier, TerrainType } from "../types";
import type { Creature, GeneratedEncounter } from "../data/bestiary";
import { composeEncounter, crToTier, TIER_MAX_CR } from "../data/bestiary";
import { supabase } from "../supabase";

/**
 * Monsters come from `hexmap.bestiary`, the bestiary shared with the tablet app
 * (HunterEScheel/fire-tablet-DnD), where the admin keeps statblocks: the SRD 5.1
 * monsters plus custom ones. Its schema lives in the jaeg.click repo
 * (hexmap_0010_bestiary_statblocks.sql). Everyone can read it.
 *
 * `terrains` lists the hex terrains a monster turns up in. A random encounter
 * picks from monsters tagged with the hex's terrain and monsters with no
 * terrain tags at all ('any' still counts as every terrain).
 */
export interface BestiaryRow {
  index: string;
  name: string;
  type: string;
  size: string;
  cr: number;
  xp: number;
  hp: number;
  ac: number;
  terrains: string[];
}

const COLUMNS = "index,name,type,size,cr,xp,hp,ac,terrains";

function bestiary() {
  return supabase.schema("hexmap").from("bestiary");
}

// Untagged monsters fit every hex; tagged ones only their own terrains.
export function matchesTerrain(row: Pick<BestiaryRow, "terrains">, terrain: TerrainType): boolean {
  return row.terrains.length === 0 || row.terrains.includes(terrain) || row.terrains.includes("any");
}

export function toCreature(m: BestiaryRow): Creature {
  const cr = Number(m.cr);
  return {
    index: m.index,
    name: m.name,
    size: m.size,
    type: m.type,
    challengeRating: cr,
    xp: m.xp,
    hitPoints: m.hp,
    armorClass: m.ac,
    combatPoints: m.xp,
    tier: crToTier(cr),
  };
}

/** Every monster, sorted by name. */
export async function fetchBestiary(): Promise<BestiaryRow[]> {
  const { data, error } = await bestiary().select(COLUMNS).order("name");
  if (error) throw error;
  return (data ?? []) as BestiaryRow[];
}

export interface CreatureSearchResult {
  index: string;
  name: string;
  size: string;
  type: string;
  challengeRating: number;
  hitPoints: number;
  armorClass: number;
}

/**
 * Name search over the bestiary for the initiative tracker. Returns up to 20
 * matches, or [] for queries shorter than 2 characters.
 */
export async function searchCreatures(query: string): Promise<CreatureSearchResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const pattern = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const { data, error } = await bestiary().select(COLUMNS).ilike("name", pattern).order("name").limit(20);
  if (error) throw error;
  return ((data ?? []) as BestiaryRow[]).map((m) => ({
    index: m.index,
    name: m.name,
    size: m.size,
    type: m.type,
    challengeRating: Number(m.cr),
    hitPoints: m.hp,
    armorClass: m.ac,
  }));
}

/**
 * The candidates for a random encounter: monsters above CR 0, within the
 * tier's CR cap, tagged with the hex's terrain or with no terrain tags.
 */
export function encounterPool(rows: BestiaryRow[], terrain: TerrainType, tier: ChallengeTier): Creature[] {
  const maxCR = TIER_MAX_CR[tier];
  return rows
    .filter((m) => Number(m.cr) > 0 && Number(m.cr) <= maxCR && m.xp > 0 && matchesTerrain(m, terrain))
    .map(toCreature);
}

// Builds a random encounter from the bestiary monsters that fit the hex.
export async function generateEncounter(
  terrain: TerrainType,
  tier: ChallengeTier
): Promise<GeneratedEncounter | null> {
  if (terrain === "unknown") return null;
  let query = bestiary().select(COLUMNS).gt("cr", 0).gt("xp", 0);
  const maxCR = TIER_MAX_CR[tier];
  if (Number.isFinite(maxCR)) query = query.lte("cr", maxCR);
  const { data, error } = await query;
  if (error) throw error;
  const pool = encounterPool((data ?? []) as BestiaryRow[], terrain, tier);
  if (pool.length === 0) return null;
  return composeEncounter(pool, tier);
}
