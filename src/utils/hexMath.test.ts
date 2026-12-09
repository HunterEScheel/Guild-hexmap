import { describe, expect, it } from 'vitest';
import {
  canonicalEdge,
  edgeEndpoints,
  hexAcross,
  hexCorners,
  hexToPixel,
  HEX_SIZE,
  type HexSide,
} from './hexMath';

const SIDES: HexSide[] = [0, 1, 2, 3, 4, 5];
// Both parities, and negative columns, which use Math.abs for parity.
const CELLS = [
  { col: 0, row: 0 },
  { col: 1, row: 0 },
  { col: 4, row: -2 },
  { col: 7, row: 3 },
  { col: -1, row: 2 },
  { col: -2, row: -1 },
];

const close = (a: number, b: number) => Math.abs(a - b) < 1e-9;

describe('hex edges', () => {
  it('puts the hex across each side on the far side of that edge', () => {
    for (const { col, row } of CELLS) {
      const c = hexToPixel(col, row);
      const corners = hexCorners(c.x, c.y, HEX_SIZE);
      for (const side of SIDES) {
        const a = corners[side];
        const b = corners[(side + 1) % 6];
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const across = hexAcross(col, row, side);
        const o = hexToPixel(across.col, across.row);
        // The edge's midpoint is exactly halfway between the two centres.
        expect(close((c.x + o.x) / 2, mid.x) && close((c.y + o.y) / 2, mid.y)).toBe(true);
      }
    }
  });

  it('names a shared border the same way from either hex', () => {
    for (const { col, row } of CELLS) {
      for (const side of SIDES) {
        const across = hexAcross(col, row, side);
        const back = ((side + 3) % 6) as HexSide;
        expect(canonicalEdge(col, row, side)).toEqual(canonicalEdge(across.col, across.row, back));
        expect(canonicalEdge(col, row, side).side).toBeLessThanOrEqual(2);
      }
    }
  });

  it('draws the canonical edge on the same segment as the original side', () => {
    for (const { col, row } of CELLS) {
      const c = hexToPixel(col, row);
      const corners = hexCorners(c.x, c.y, HEX_SIZE);
      for (const side of SIDES) {
        const want = [corners[side], corners[(side + 1) % 6]];
        const got = edgeEndpoints(canonicalEdge(col, row, side));
        const same = (p: { x: number; y: number }, q: { x: number; y: number }) =>
          close(p.x, q.x) && close(p.y, q.y);
        const match =
          (same(got[0], want[0]) && same(got[1], want[1])) ||
          (same(got[0], want[1]) && same(got[1], want[0]));
        expect(match).toBe(true);
      }
    }
  });
});
