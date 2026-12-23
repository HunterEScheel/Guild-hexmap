export type TerrainType =
  | "forest"
  | "plains"
  | "mountain"
  | "swamp"
  | "desert"
  | "snow"
  | "water"
  | "unknown";

export type QuestLevel =
  | "explore"
  | "recurring"
  | "wolf"
  | "demon"
  | "dragon"
  | "terrasque"
  | "god";

export type QuestStatus =
  | "available"
  | "in_progress"
  | "completed"
  | "paid_out";

export type ChallengeTier = 0 | 1 | 2 | 3 | 4;

export type Landmark =
  | "dungeon"
  | "village"
  | "ruins"
  | "tower"
  | "major_threat"
  | "allied_city"
  | "unallied_city";

export interface HexData {
  col: number;
  row: number;
  terrain: TerrainType;
  challengeTier: ChallengeTier | null;
  landmark: Landmark | null;
  landmarkName: string | null;
}

export interface InitiativeEntry {
  id: string;
  name: string;
  initiative: number;
  isCreature: boolean;
  hp: number | null;
  maxHp: number | null;
  ac: number | null;
  cr: number | null;
}

/**
 * A custom item an admin attaches to a quest as loot. Each item may be
 * assigned to a party member (assignedTo = player name) or left unassigned
 * (null). Assigned items surface in that player's "My Items" inventory.
 */
export interface FoundItem {
  id: string;
  name: string;
  description: string;
  /** Gold-piece value of the item. */
  value: number;
  assignedTo: string | null;
}

export interface Quest {
  id: string;
  title: string;
  description: string;
  reward: string;
  level: QuestLevel;
  status: QuestStatus;
  hexCol: number;
  hexRow: number;
  endHexCol: number | null;
  endHexRow: number | null;
  /**
   * How many hexes from the centre (end hex, or the quest's own) players must
   * search for a hidden objective. Null for an ordinary quest. The hidden hex
   * itself is never on the quest: see useQuestObjectives.
   */
  searchRadius: number | null;
  /** The objective's hex, only once the admin has revealed it to the players. */
  revealedCol: number | null;
  revealedRow: number | null;
  players: string[];
  scheduledDate: string | null;
  completedAt: string | null;
  foundItems: FoundItem[];
}

export interface Character {
  playerName: string;
  hitPoints: number | null;
  armorClass: number | null;
  gold: number;
}

export interface QuestFinding {
  id: string;
  questId: string;
  author: string;
  hexCol: number;
  hexRow: number;
  description: string;
  createdAt: string;
}

/**
 * AI-generated quest suggestion derived from a player report.
 * Lightweight version of Quest — admin reviews/edits before persisting.
 */
export interface QuestSuggestion {
  title: string;
  description: string;
  reward: string;
  level: QuestLevel;
  hexCol: number;
  hexRow: number;
  endHexCol: number | null;
  endHexRow: number | null;
  rationale: string;
}

/**
 * One characteristic a category can roll. `weight` is its relative odds: an
 * option with weight 10 comes up ten times as often as one with weight 1, and
 * weight 0 never rolls (it is still offered when typing).
 */
export interface NpcOption {
  value: string;
  weight: number;
}

/** A trait category for the NPC generator, e.g. "Temperament" with its options. */
export interface NpcCategory {
  name: string;
  options: NpcOption[];
}

/** Everything the NPC generator draws from. Admin-only; one row in hexmap.npc_config. */
export interface NpcConfig {
  categories: NpcCategory[];
  firstNames: string[];
  lastNames: string[];
}

/** A rolled NPC. Every field can be edited before (and after) it is saved. */
export interface GeneratedNpc {
  firstName: string;
  lastName: string;
  /** One rolled characteristic per category, in the configured category order. */
  traits: { category: string; value: string }[];
  notes: string;
}

/** An NPC the admin kept. One row in hexmap.npcs. */
export interface SavedNpc extends GeneratedNpc {
  id: string;
  createdAt: string;
  updatedAt: string;
}
