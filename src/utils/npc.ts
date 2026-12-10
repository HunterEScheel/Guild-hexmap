import type { GeneratedNpc, NpcConfig, NpcOption } from "../types";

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

/**
 * One option, with odds proportional to its weight, or "" when nothing can roll
 * (an empty list, or every weight 0).
 */
export function pickWeighted(options: readonly NpcOption[], random: Random = Math.random): string {
  const rollable = options.filter((o) => o.weight > 0);
  const total = rollable.reduce((sum, o) => sum + o.weight, 0);
  if (total <= 0) return "";
  let r = random() * total;
  for (const o of rollable) {
    r -= o.weight;
    if (r < 0) return o.value;
  }
  // Floating-point leftovers can leave r at exactly 0 after the last option.
  return rollable[rollable.length - 1].value;
}

/** Like pickWeighted, but avoids `current` when anything else can roll. */
export function rerollWeighted(
  options: readonly NpcOption[],
  current: string,
  random: Random = Math.random
): string {
  const others = options.filter((o) => o.value !== current);
  return pickWeighted(others, random) || pickWeighted(options, random);
}

/** Whether a category has anything that can roll. */
export function canRoll(options: readonly NpcOption[]): boolean {
  return options.some((o) => o.weight > 0);
}

const WEIGHT_SUFFIX = /\s+[x×*]\s*(\d+(?:\.\d+)?)$/i;

/**
 * One Setup line: "Human x10" is Human at weight 10, "Tiefling x0.5" half as
 * likely as an unweighted option, "Elf" weight 1. Also accepts × and *.
 */
export function parseOptionLine(line: string): NpcOption {
  const text = line.trim();
  const m = text.match(WEIGHT_SUFFIX);
  if (!m) return { value: text, weight: 1 };
  const value = text.slice(0, m.index).trim();
  // "x10" on its own is a value, not a weight with nothing to weigh.
  if (!value) return { value: text, weight: 1 };
  return { value, weight: Number(m[1]) };
}

/** The reverse of parseOptionLine: weight 1 is left off. */
export function formatOptionLine(option: NpcOption): string {
  return option.weight === 1 ? option.value : `${option.value} x${option.weight}`;
}

/** Each option's chance of rolling, as a percentage of the category. */
export function optionOdds(options: readonly NpcOption[]): number[] {
  const total = options.reduce((sum, o) => sum + Math.max(0, o.weight), 0);
  return options.map((o) => (total > 0 ? (Math.max(0, o.weight) / total) * 100 : 0));
}

/** Roll a whole NPC: a first and last name and one value per category. */
export function generateNpc(config: NpcConfig, random: Random = Math.random): GeneratedNpc {
  return {
    firstName: pick(config.firstNames, random),
    lastName: pick(config.lastNames, random),
    traits: config.categories.map((c) => ({
      category: c.name,
      value: pickWeighted(c.options, random),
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
