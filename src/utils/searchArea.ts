import type { Quest } from "../types";
import { hexDistance, type Hex } from "./hexMath";

/** The widest search area hexmap.quests accepts. */
export const MAX_SEARCH_RADIUS = 8;

type QuestPlace = Pick<
  Quest,
  "hexCol" | "hexRow" | "endHexCol" | "endHexRow" | "searchRadius" | "revealedCol" | "revealedRow"
>;

/** The middle of a quest's search area: its end hex, or its own hex without one. */
export function searchCenter(q: Pick<Quest, "hexCol" | "hexRow" | "endHexCol" | "endHexRow">): Hex {
  return q.endHexCol != null && q.endHexRow != null
    ? { col: q.endHexCol, row: q.endHexRow }
    : { col: q.hexCol, row: q.hexRow };
}

/** The objective, once the admin has shown it to the players. */
export function revealedObjective(q: QuestPlace): Hex | null {
  return q.revealedCol != null && q.revealedRow != null
    ? { col: q.revealedCol, row: q.revealedRow }
    : null;
}

/**
 * Whether players should look for this quest at `hex`: anywhere in the search
 * area, or only the objective once it is revealed. False for a quest without a
 * search area. Uses only what players can already see.
 */
export function isSearchHex(q: QuestPlace, hex: Hex): boolean {
  if (q.searchRadius == null) return false;
  const found = revealedObjective(q);
  if (found) return found.col === hex.col && found.row === hex.row;
  return hexDistance(searchCenter(q), hex) <= q.searchRadius;
}

/** What players are told about a hidden objective, or null for an ordinary quest. */
export function searchAreaText(q: QuestPlace): string | null {
  if (q.searchRadius == null) return null;
  const found = revealedObjective(q);
  if (found) return `Found at (${found.col}, ${found.row})`;
  const { col, row } = searchCenter(q);
  const hexes = q.searchRadius === 1 ? "1 hex" : `${q.searchRadius} hexes`;
  return `Somewhere within ${hexes} of (${col}, ${row})`;
}
