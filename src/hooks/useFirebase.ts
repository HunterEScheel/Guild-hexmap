import { useState, useEffect, useCallback } from "react";
import { supabase } from "../supabase";
import type {
  ChallengeTier,
  Character,
  FoundItem,
  HexData,
  Quest,
  TerrainType,
  InitiativeEntry,
  QuestFinding,
  QuestSuggestion,
  Landmark,
  NpcCategory,
  NpcConfig,
  GeneratedNpc,
  SavedNpc,
} from "../types/index";
import { edgeKey, type Hex, type HexEdge } from "../utils/hexMath";

export function useHexData(): Map<string, HexData> {
  const [hexes, setHexes] = useState<Map<string, HexData>>(new Map());

  useEffect(() => {
    // Initial fetch
    supabase
      .schema("hexmap").from("hexes")
      .select("*")
      .then(({ data }) => {
        if (data) {
          const map = new Map<string, HexData>();
          for (const row of data) {
            map.set(`${row.col}_${row.row}`, {
              col: row.col,
              row: row.row,
              terrain: row.terrain as TerrainType,
              challengeTier: (row.challenge_tier as ChallengeTier) ?? null,
              landmark: (row.landmark as Landmark) ?? null,
              landmarkName: (row.landmark_name as string) ?? null,
            });
          }
          setHexes(map);
        }
      });

    // Real-time subscription
    const channel = supabase
      .channel("hexes-changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "hexmap", table: "hexes" },
        (payload) => {
          setHexes((prev) => {
            const next = new Map(prev);
            if (payload.eventType === "DELETE") {
              const old = payload.old as { col: number; row: number };
              next.delete(`${old.col}_${old.row}`);
            } else {
              const row = payload.new as {
                col: number;
                row: number;
                terrain: string;
                challenge_tier: number | null;
                landmark: string | null;
                landmark_name: string | null;
              };
              next.set(`${row.col}_${row.row}`, {
                col: row.col,
                row: row.row,
                terrain: row.terrain as TerrainType,
                challengeTier: (row.challenge_tier as ChallengeTier) ?? null,
                landmark: (row.landmark as Landmark) ?? null,
                landmarkName: (row.landmark_name as string) ?? null,
              });
            }
            return next;
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  return hexes;
}

/**
 * Rivers along tile borders, keyed by edgeKey(). Each border is stored once, in
 * its canonical form (see canonicalEdge), so a key here names exactly one edge.
 */
export function useRivers(): Map<string, HexEdge> {
  const [rivers, setRivers] = useState<Map<string, HexEdge>>(new Map());

  useEffect(() => {
    const toEdge = (row: { col: number; row: number; side: number }): HexEdge => ({
      col: row.col,
      row: row.row,
      side: row.side as HexEdge["side"],
    });

    supabase
      .schema("hexmap").from("rivers")
      .select("col, row, side")
      .then(({ data, error }) => {
        if (error) {
          console.warn("Loading rivers failed:", error.message);
          return;
        }
        if (data) {
          setRivers(new Map(data.map((r) => {
            const edge = toEdge(r);
            return [edgeKey(edge), edge];
          })));
        }
      });

    const channel = supabase
      .channel("rivers-changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "hexmap", table: "rivers" },
        (payload) => {
          setRivers((prev) => {
            const next = new Map(prev);
            if (payload.eventType === "DELETE") {
              const edge = toEdge(payload.old as { col: number; row: number; side: number });
              next.delete(edgeKey(edge));
            } else {
              const edge = toEdge(payload.new as { col: number; row: number; side: number });
              next.set(edgeKey(edge), edge);
            }
            return next;
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  return rivers;
}

export function useQuests(): Quest[] {
  const [quests, setQuests] = useState<Quest[]>([]);

  useEffect(() => {
    // Initial fetch — order by completed_at DESC so the newest completions
    // arrive first. Non-completed quests (completed_at is null) sort to
    // the end and are re-grouped client-side by status.
    supabase
      .schema("hexmap").from("quests")
      .select("*")
      .order("completed_at", { ascending: false, nullsFirst: false })
      .then(({ data }) => {
        if (data) {
          setQuests(data.map(mapQuest));
        }
      });

    // Real-time subscription
    const channel = supabase
      .channel("quests-changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "hexmap", table: "quests" },
        (payload) => {
          setQuests((prev) => {
            if (payload.eventType === "DELETE") {
              const old = payload.old as { id: string };
              return prev.filter((q) => q.id !== old.id);
            }
            if (payload.eventType === "INSERT") {
              return [...prev, mapQuest(payload.new)];
            }
            // UPDATE
            return prev.map((q) =>
              q.id === (payload.new as { id: string }).id
                ? mapQuest(payload.new)
                : q
            );
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  return quests;
}

function mapQuest(row: Record<string, unknown>): Quest {
  return {
    id: row.id as string,
    title: row.title as string,
    description: (row.description as string) ?? "",
    reward: (row.reward as string) ?? "",
    level: row.level as Quest["level"],
    status: row.status as Quest["status"],
    hexCol: row.hex_col as number,
    hexRow: row.hex_row as number,
    endHexCol: (row.end_hex_col as number) ?? null,
    endHexRow: (row.end_hex_row as number) ?? null,
    searchRadius: (row.search_radius as number) ?? null,
    revealedCol: (row.revealed_col as number) ?? null,
    revealedRow: (row.revealed_row as number) ?? null,
    players: (row.players as string[]) ?? [],
    scheduledDate: (row.scheduled_date as string) ?? null,
    completedAt: (row.completed_at as string) ?? null,
    foundItems: Array.isArray(row.found_items)
      ? (row.found_items as FoundItem[])
      : [],
  };
}

/**
 * Admin-only. Where each hidden objective really is, by quest id. Row-level
 * security gives everyone else nothing, and the table is deliberately left out of
 * Realtime, so this reads it again whenever `quests` changes instead of
 * subscribing: every write to an objective also touches its quest.
 */
export function useQuestObjectives(
  isAdmin: boolean,
  quests: Quest[]
): { objectives: Map<string, Hex>; refresh: () => void } {
  const [objectives, setObjectives] = useState<Map<string, Hex>>(new Map());
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    supabase
      .schema("hexmap").from("quest_objectives")
      .select("quest_id, hex_col, hex_row")
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          console.warn("Loading quest objectives failed:", error.message);
          return;
        }
        setObjectives(
          new Map(
            data.map((r) => [r.quest_id as string, { col: r.hex_col as number, row: r.hex_row as number }])
          )
        );
      });
    return () => {
      cancelled = true;
    };
  }, [isAdmin, quests, version]);

  return { objectives: isAdmin ? objectives : NO_OBJECTIVES, refresh };
}

const NO_OBJECTIVES: Map<string, Hex> = new Map();

/**
 * All hex writes go through the `admin-action` Edge Function. The browser
 * has no direct write access to the hexes table — RLS enforces that.
 */
/**
 * Fire-and-forget Discord sync for a quest. Errors are logged but never
 * thrown — the Discord side is best-effort, the local DB write is the
 * source of truth.
 */
function syncQuestToDiscord(questId: string): void {
  supabase.functions
    .invoke("discord-quest-sync", { body: { questId } })
    .then(({ error }) => {
      if (error) {
        console.warn("discord-quest-sync failed:", error.message);
      }
    })
    .catch((err) => {
      console.warn("discord-quest-sync threw:", err);
    });
}

/**
 * Fire-and-forget Discord post to the "mission reports" channel.
 * The function reads the canonical finding + quest from the DB, so
 * the caller passes only the new finding's id — no arbitrary content
 * can be smuggled through this path.
 */
function postFindingToDiscord(findingId: string): void {
  supabase.functions
    .invoke("discord-finding-post", { body: { findingId } })
    .then(({ error }) => {
      if (error) {
        console.warn("discord-finding-post failed:", error.message);
      }
    })
    .catch((err) => {
      console.warn("discord-finding-post threw:", err);
    });
}

/**
 * An Edge Function that answers with a non-2xx status (401 "Sign in as the
 * admin first", 403 "Not the admin", or a failed action) puts its reason in the
 * JSON body. supabase-js only reports "non-2xx status code", so read the body
 * to surface the reason the function gave.
 */
async function edgeFunctionErrorMessage(error: {
  message: string;
  context?: unknown;
}): Promise<string> {
  const response = error.context;
  if (response instanceof Response) {
    try {
      const body = (await response.clone().json()) as { error?: unknown };
      if (typeof body?.error === "string" && body.error) return body.error;
    } catch {
      // Not JSON; fall back to the client's message.
    }
  }
  return error.message;
}

export async function callAdminAction(
  action: string,
  payload: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const { data, error } = await supabase.functions.invoke("admin-action", {
    body: { action, payload },
  });
  if (error) {
    throw new Error(await edgeFunctionErrorMessage(error));
  }
  if (!data || (data as { ok?: boolean }).ok !== true) {
    const msg = (data as { error?: string })?.error || "unknown error";
    throw new Error(msg);
  }
  return data as Record<string, unknown>;
}

export async function setHexTerrain(
  col: number,
  row: number,
  terrain: TerrainType
): Promise<void> {
  await callAdminAction("set_hex_terrain", { col, row, terrain });
}

export async function setHexChallengeTier(
  col: number,
  row: number,
  tier: ChallengeTier | null
): Promise<void> {
  await callAdminAction("set_hex_challenge_tier", { col, row, tier });
}

export async function setHexLandmark(
  col: number,
  row: number,
  landmark: Landmark | null
): Promise<void> {
  await callAdminAction("set_hex_landmark", { col, row, landmark });
}

export async function setHexLandmarkName(
  col: number,
  row: number,
  name: string | null
): Promise<void> {
  await callAdminAction("set_hex_landmark_name", { col, row, name });
}

/** Admin-only. Puts a river on a border, or takes it off. `edge` must be canonical. */
export async function setRiver(edge: HexEdge, present: boolean): Promise<void> {
  await callAdminAction("set_river", { ...edge, present });
}

/**
 * Options were saved as plain strings before they had weights; read those as
 * weight 1 so older configurations keep working.
 */
function normalizeCategory(raw: { name?: unknown; options?: unknown }): NpcCategory {
  const options = Array.isArray(raw.options) ? raw.options : [];
  return {
    name: String(raw.name ?? ""),
    options: options.map((o) =>
      typeof o === "string"
        ? { value: o, weight: 1 }
        : {
            value: String((o as { value?: unknown })?.value ?? ""),
            weight: Number((o as { weight?: unknown })?.weight ?? 1),
          }
    ),
  };
}

/**
 * Admin-only. The NPC generator's lists. Row-level security only lets the
 * signed-in admin read the row, so anyone else gets an empty configuration.
 */
export async function fetchNpcConfig(): Promise<NpcConfig> {
  const { data, error } = await supabase
    .schema("hexmap").from("npc_config")
    .select("categories, first_names, last_names")
    .eq("id", 1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return {
    categories: Array.isArray(data?.categories) ? data.categories.map(normalizeCategory) : [],
    firstNames: (data?.first_names as string[] | null) ?? [],
    lastNames: (data?.last_names as string[] | null) ?? [],
  };
}

/** Admin-only. Saves the whole NPC configuration and returns it as stored (cleaned). */
export async function saveNpcConfig(config: NpcConfig): Promise<NpcConfig> {
  const data = await callAdminAction("set_npc_config", { ...config });
  const saved = data.config as NpcConfig;
  return { ...saved, categories: saved.categories.map(normalizeCategory) };
}

function mapNpc(row: Record<string, unknown>): SavedNpc {
  return {
    id: row.id as string,
    firstName: (row.first_name as string) ?? "",
    lastName: (row.last_name as string) ?? "",
    traits: Array.isArray(row.traits) ? (row.traits as SavedNpc["traits"]) : [],
    notes: (row.notes as string) ?? "",
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

/** Admin-only. Saved NPCs, newest first. */
export async function fetchNpcs(): Promise<SavedNpc[]> {
  const { data, error } = await supabase
    .schema("hexmap").from("npcs")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map(mapNpc);
}

/** Admin-only. Inserts a new NPC (no id) or updates one; returns the stored row. */
export async function saveNpc(npc: GeneratedNpc & { id?: string }): Promise<SavedNpc> {
  const data = await callAdminAction("save_npc", { ...npc });
  return mapNpc(data.npc as Record<string, unknown>);
}

export async function deleteNpc(id: string): Promise<void> {
  await callAdminAction("delete_npc", { id });
}

/**
 * An admin-action that predates search areas ignores them and saves an ordinary
 * quest. Say so rather than letting the admin think the objective is hidden.
 */
function requireSearchAreaSaved(
  requested: number | null | undefined,
  result: Record<string, unknown>
): void {
  if (requested != null && result.searchArea !== true) {
    throw new Error(
      "only the search area. The rest of the quest was saved, but the deployed admin-action is out of date: update it from jaeg.click"
    );
  }
}

/** `objectiveHex` is the secret hex of a quest with a searchRadius. */
export async function createQuest(
  quest: Omit<Quest, "id">,
  objectiveHex: Hex | null = null
): Promise<void> {
  const result = await callAdminAction("create_quest", { ...quest, objectiveHex });
  requireSearchAreaSaved(quest.searchRadius, result);
  // No id to sync yet — Discord post happens on the first join.
}

export async function updateQuest(
  id: string,
  updates: Partial<Quest>,
  /** The secret hex. Null keeps the one already stored. */
  objectiveHex: Hex | null = null
): Promise<void> {
  const result = await callAdminAction("update_quest", { id, ...updates, objectiveHex });
  syncQuestToDiscord(id);
  requireSearchAreaSaved(updates.searchRadius, result);
}

/** Admin-only. Shows players a quest's hidden objective, or hides it again. */
export async function setQuestObjectiveRevealed(
  id: string,
  revealed: boolean
): Promise<void> {
  await callAdminAction("reveal_quest_objective", { id, revealed });
  syncQuestToDiscord(id);
}

export async function deleteQuest(id: string): Promise<void> {
  // delete_quest action handles the Discord message deletion server-side.
  await callAdminAction("delete_quest", { id });
}

/**
 * Admin-only. Replaces a quest's entire found-items loot list. The list is
 * the single source of truth: assigned items surface in the assignee's
 * "My Items" (derived from the live quests), so reassigning never desyncs.
 */
export async function setQuestFoundItems(
  questId: string,
  items: FoundItem[]
): Promise<void> {
  await callAdminAction("set_quest_found_items", { id: questId, items });
  syncQuestToDiscord(questId);
}

export interface PayoutResult {
  /** Total gp paid out across the party (reward × multiplier + beast bonus). */
  total: number;
  /** Even per-player share (before uneven-split remainder). */
  perPlayer: number;
  /** Players who received gold, with their exact share. */
  paid: { player: string; amount: number }[];
  /** Party members with no character row — gold could not be credited. */
  skipped: { player: string; amount: number }[];
}

/**
 * Admin-only. Pays out a quest: multiplies its gp reward by `multiplier`,
 * adds the flat `beastBonus`, splits the sum evenly among the party, credits
 * each player's character gold, and flips the quest to "paid_out". All
 * computation happens server-side in the admin-action Edge Function.
 */
export async function payOutQuest(
  questId: string,
  multiplier: number,
  beastBonus: number
): Promise<PayoutResult> {
  const data = await callAdminAction("pay_out_quest", {
    id: questId,
    multiplier,
    beastBonus,
  });
  return {
    total: Number(data.total) || 0,
    perPlayer: Number(data.perPlayer) || 0,
    paid: (data.paid as PayoutResult["paid"]) ?? [],
    skipped: (data.skipped as PayoutResult["skipped"]) ?? [],
  };
}

export async function joinQuest(
  questId: string,
  playerName: string,
  scheduledDate?: string
): Promise<void> {
  const { error } = await supabase.schema("hexmap").rpc("join_quest", {
    p_quest_id: questId,
    p_player_name: playerName,
    p_scheduled_date: scheduledDate ?? null,
  });
  if (error) throw new Error(`join_quest failed: ${error.message}`);
  syncQuestToDiscord(questId);
}

export async function leaveQuest(
  questId: string,
  playerName: string
): Promise<void> {
  const { error } = await supabase.schema("hexmap").rpc("leave_quest", {
    p_quest_id: questId,
    p_player_name: playerName,
  });
  if (error) throw new Error(`leave_quest failed: ${error.message}`);
  syncQuestToDiscord(questId);
}

export async function setQuestActive(
  questId: string,
  playerName: string
): Promise<void> {
  const { error } = await supabase.schema("hexmap").rpc("set_quest_active", {
    p_quest_id: questId,
    p_player_name: playerName,
  });
  if (error) throw new Error(`set_quest_active failed: ${error.message}`);
  syncQuestToDiscord(questId);
}

export interface NpcReportSummary {
  questId: string;
  questTitle: string;
  party: string[];
  findingCount: number;
}

/**
 * Admin-only. Asks the AI to roleplay a rival NPC party that quietly
 * completed 1-2 currently-available (unclaimed) quests. Marks them
 * completed and populates their findings. Pass a questId to have the
 * NPCs complete that one quest instead of letting the AI pick.
 */
export async function generateNpcQuestReport(questId?: string): Promise<{
  applied: NpcReportSummary[];
  message: string;
}> {
  const { data, error } = await supabase.functions.invoke("npc-quest-report", {
    body: questId ? { questId } : {},
  });
  if (error) throw new Error(await edgeFunctionErrorMessage(error));
  if (!data || (data as { ok?: boolean }).ok !== true) {
    throw new Error(
      (data as { error?: string })?.error || "unknown NPC report error"
    );
  }
  const d = data as {
    applied?: NpcReportSummary[];
    message?: string;
  };
  return {
    applied: d.applied ?? [],
    message: d.message ?? "",
  };
}

// --- Initiative Tracker ---

function mapInitiativeEntry(row: Record<string, unknown>): InitiativeEntry {
  return {
    id: row.id as string,
    name: row.name as string,
    initiative: row.initiative as number,
    isCreature: row.is_creature as boolean,
    hp: (row.hp as number) ?? null,
    maxHp: (row.max_hp as number) ?? null,
    ac: (row.ac as number) ?? null,
    cr: (row.cr as number) ?? null,
  };
}

export function useInitiative(): InitiativeEntry[] {
  const [entries, setEntries] = useState<InitiativeEntry[]>([]);

  useEffect(() => {
    supabase
      .schema("hexmap").from("initiative_tracker")
      .select("*")
      .order("initiative", { ascending: false })
      .then(({ data }) => {
        if (data) setEntries(data.map(mapInitiativeEntry));
      });

    const channel = supabase
      .channel("initiative-changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "hexmap", table: "initiative_tracker" },
        (payload) => {
          setEntries((prev) => {
            let next: InitiativeEntry[];
            if (payload.eventType === "DELETE") {
              const old = payload.old as { id: string };
              next = prev.filter((e) => e.id !== old.id);
            } else if (payload.eventType === "INSERT") {
              next = [...prev, mapInitiativeEntry(payload.new)];
            } else {
              next = prev.map((e) =>
                e.id === (payload.new as { id: string }).id
                  ? mapInitiativeEntry(payload.new)
                  : e
              );
            }
            return next.sort((a, b) => b.initiative - a.initiative);
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  return entries;
}

export async function addInitiativeEntry(
  name: string,
  initiative: number,
  isCreature: boolean,
  stats?: { hp?: number; ac?: number; cr?: number }
): Promise<void> {
  await supabase.schema("hexmap").from("initiative_tracker").insert({
    name,
    initiative,
    is_creature: isCreature,
    hp: stats?.hp ?? null,
    max_hp: stats?.hp ?? null,
    ac: stats?.ac ?? null,
    cr: stats?.cr ?? null,
  });
}

export async function removeInitiativeEntry(
  id: string
): Promise<void> {
  await callAdminAction("remove_initiative_entry", { id });
}

export async function updateInitiativeHp(
  id: string,
  hp: number
): Promise<void> {
  await callAdminAction("update_initiative_hp", { id, hp });
}

export async function clearInitiativeTracker(): Promise<void> {
  await callAdminAction("clear_initiative", {});
}

// --- Characters ---

function mapCharacter(row: Record<string, unknown>): Character {
  return {
    playerName: row.player_name as string,
    hitPoints: (row.hit_points as number) ?? null,
    armorClass: (row.armor_class as number) ?? null,
    gold: (row.gold as number) ?? 0,
  };
}

/** Live map of all characters keyed by player name. */
export function useCharacters(): Map<string, Character> {
  const [characters, setCharacters] = useState<Map<string, Character>>(
    new Map()
  );

  useEffect(() => {
    supabase
      .schema("hexmap").from("characters")
      .select("*")
      .then(({ data }) => {
        if (data) {
          const map = new Map<string, Character>();
          for (const row of data) {
            const c = mapCharacter(row);
            map.set(c.playerName, c);
          }
          setCharacters(map);
        }
      });

    const channel = supabase
      .channel("characters-changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "hexmap", table: "characters" },
        (payload) => {
          setCharacters((prev) => {
            const next = new Map(prev);
            if (payload.eventType === "DELETE") {
              const old = payload.old as { player_name: string };
              next.delete(old.player_name);
            } else {
              const c = mapCharacter(payload.new);
              next.set(c.playerName, c);
            }
            return next;
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  return characters;
}

/**
 * Save the player's character. If `oldName` is different from `newName`,
 * cascades the rename across quests/findings/initiative.
 */
export async function saveCharacter(
  oldName: string | null,
  newName: string,
  hitPoints: number | null,
  armorClass: number | null,
  gold: number
): Promise<void> {
  const { error } = await supabase.schema("hexmap").rpc("save_character", {
    p_old_name: oldName,
    p_new_name: newName.trim(),
    p_hp: hitPoints,
    p_ac: armorClass,
    p_gold: gold,
  });
  if (error) throw new Error(`save_character failed: ${error.message}`);
}

// --- Quest findings ---

function mapQuestFinding(row: Record<string, unknown>): QuestFinding {
  return {
    id: row.id as string,
    questId: row.quest_id as string,
    author: row.author as string,
    hexCol: row.hex_col as number,
    hexRow: row.hex_row as number,
    description: (row.description as string) ?? "",
    createdAt: row.created_at as string,
  };
}

export function useQuestFindings(): QuestFinding[] {
  const [findings, setFindings] = useState<QuestFinding[]>([]);

  useEffect(() => {
    supabase
      .schema("hexmap").from("quest_findings")
      .select("*")
      .order("created_at", { ascending: true })
      .then(({ data }) => {
        if (data) setFindings(data.map(mapQuestFinding));
      });

    const channel = supabase
      .channel("quest-findings-changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "hexmap", table: "quest_findings" },
        (payload) => {
          setFindings((prev) => {
            if (payload.eventType === "DELETE") {
              const old = payload.old as { id: string };
              return prev.filter((f) => f.id !== old.id);
            }
            if (payload.eventType === "INSERT") {
              return [...prev, mapQuestFinding(payload.new)];
            }
            // UPDATE
            return prev.map((f) =>
              f.id === (payload.new as { id: string }).id
                ? mapQuestFinding(payload.new)
                : f
            );
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  return findings;
}

export async function createQuestFinding(
  questId: string,
  author: string,
  hexCol: number,
  hexRow: number,
  description: string
): Promise<void> {
  // Route through the RPC so the server can enforce that the author is
  // actually on the quest's party (and clamp string lengths). Admins post
  // as a party member from the UI dropdown, so this path serves everyone.
  const { data, error } = await supabase.schema("hexmap").rpc("create_quest_finding", {
    p_quest_id: questId,
    p_author: author,
    p_hex_col: hexCol,
    p_hex_row: hexRow,
    p_description: description,
  });
  if (error) throw new Error(error.message);
  if (data) {
    postFindingToDiscord(String(data));
  }
}

export async function deleteQuestFinding(id: string): Promise<void> {
  await supabase.schema("hexmap").from("quest_findings").delete().eq("id", id);
}

/**
 * Generate quest suggestions from a completed quest's findings.
 * Sends the quest, its findings, and the world state to the
 * `generate-quests` Edge Function, which calls xAI server-side.
 */
export async function generateQuestsFromQuest(
  questId: string,
  hexes: Map<string, HexData>,
  quests: Quest[],
  findings: QuestFinding[]
): Promise<QuestSuggestion[]> {
  const filledHexes = Array.from(hexes.values()).filter(
    (h) => h.terrain !== "unknown"
  );

  const { data, error } = await supabase.functions.invoke("generate-quests", {
    body: {
      questId,
      hexes: filledHexes.map((h) => ({
        col: h.col,
        row: h.row,
        terrain: h.terrain,
        challengeTier: h.challengeTier,
        landmark: h.landmark,
      })),
      quests: quests.map((q) => ({
        id: q.id,
        title: q.title,
        description: q.description,
        level: q.level,
        status: q.status,
        hexCol: q.hexCol,
        hexRow: q.hexRow,
        endHexCol: q.endHexCol,
        endHexRow: q.endHexRow,
      })),
      findings: findings.map((f) => ({
        author: f.author,
        hexCol: f.hexCol,
        hexRow: f.hexRow,
        description: f.description,
        createdAt: f.createdAt,
      })),
    },
  });

  if (error) {
    throw new Error(await edgeFunctionErrorMessage(error));
  }
  const suggestions = (data as { suggestions?: QuestSuggestion[] })?.suggestions;
  if (!Array.isArray(suggestions)) {
    throw new Error("Edge function returned no suggestions array");
  }
  return suggestions;
}