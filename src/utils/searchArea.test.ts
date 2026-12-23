import { describe, expect, it } from "vitest";
import { hexDistance, hexesWithin, hexNeighbors, outlineEdges, edgeKey } from "./hexMath";
import { isSearchHex, searchAreaText, searchCenter } from "./searchArea";

// Both column parities, and negative columns.
const CENTERS = [
  { col: 0, row: 0 },
  { col: 3, row: 2 },
  { col: -3, row: 2 },
  { col: -2, row: -5 },
];

describe("hexDistance", () => {
  it("matches walking neighbour by neighbour", () => {
    for (const center of CENTERS) {
      const steps = new Map([[`${center.col}_${center.row}`, 0]]);
      let ring = [center];
      for (let d = 1; d <= 4; d++) {
        const next = [];
        for (const h of ring) {
          for (const n of hexNeighbors(h.col, h.row)) {
            const key = `${n.col}_${n.row}`;
            if (steps.has(key)) continue;
            steps.set(key, d);
            next.push(n);
            expect(hexDistance(center, n)).toBe(d);
            expect(hexDistance(n, center)).toBe(d);
          }
        }
        ring = next;
      }
    }
  });
});

describe("hexesWithin", () => {
  it("has 1 + 3r(r+1) hexes, and a closed outline of 6(2r+1) borders", () => {
    for (const center of CENTERS) {
      for (let r = 0; r <= 8; r++) {
        const cells = hexesWithin(center, r);
        expect(cells).toHaveLength(1 + 3 * r * (r + 1));
        const edges = outlineEdges(cells);
        expect(edges).toHaveLength(6 * (2 * r + 1));
        expect(new Set(edges.map(edgeKey)).size).toBe(edges.length);
      }
    }
  });
});

describe("search areas", () => {
  const quest = {
    hexCol: 0,
    hexRow: 0,
    endHexCol: null,
    endHexRow: null,
    searchRadius: 2,
    revealedCol: null,
    revealedRow: null,
  };

  it("centres on the end hex when there is one", () => {
    expect(searchCenter(quest)).toEqual({ col: 0, row: 0 });
    expect(searchCenter({ ...quest, endHexCol: 5, endHexRow: 1 })).toEqual({ col: 5, row: 1 });
  });

  it("covers the whole area until revealed, then only the objective", () => {
    expect(isSearchHex(quest, { col: 0, row: 2 })).toBe(true);
    expect(isSearchHex(quest, { col: 0, row: 3 })).toBe(false);
    const found = { ...quest, revealedCol: 1, revealedRow: 0 };
    expect(isSearchHex(found, { col: 1, row: 0 })).toBe(true);
    expect(isSearchHex(found, { col: 0, row: 0 })).toBe(false);
    expect(isSearchHex({ ...quest, searchRadius: null }, { col: 0, row: 0 })).toBe(false);
  });

  it("describes only what players may know", () => {
    expect(searchAreaText({ ...quest, searchRadius: null })).toBeNull();
    expect(searchAreaText(quest)).toBe("Somewhere within 2 hexes of (0, 0)");
    expect(searchAreaText({ ...quest, revealedCol: 1, revealedRow: 0 })).toBe("Found at (1, 0)");
  });
});
