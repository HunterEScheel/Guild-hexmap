import type { GeneratedNpc, NpcConfig } from "../types";

/** Returns a number in [0, 1). Injectable so tests are deterministic. */
export type Random = () => number;

/** One entry of `list`, or "" when the list is empty. */
export function pick(list: readonly string[], random: Random = Math.random): string {
  if (list.length === 0) return "";
  return list[Math.min(list.length - 1, Math.floor(random() * list.length))];
}

/** Like pick, but avoids `current` when there is anything else to choose. */
export function reroll(
  list: readonly string[],
  current: string,
  random: Random = Math.random
): string {
  const others = list.filter((v) => v !== current);
  return others.length > 0 ? pick(others, random) : pick(list, random);
}

/** Roll a whole NPC: a first and last name and one value per category. */
export function generateNpc(config: NpcConfig, random: Random = Math.random): GeneratedNpc {
  return {
    firstName: pick(config.firstNames, random),
    lastName: pick(config.lastNames, random),
    traits: config.categories.map((c) => ({
      category: c.name,
      value: pick(c.options, random),
    })),
    notes: "",
  };
}

export function npcFullName(npc: GeneratedNpc): string {
  return [npc.firstName, npc.lastName].map((s) => s.trim()).filter(Boolean).join(" ") || "Unnamed NPC";
}

/** One entry per line, trimmed, blanks dropped. How the setup textareas are read. */
export function parseLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
}
