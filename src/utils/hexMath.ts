export const HEX_SIZE = 30;

/**
 * Convert offset coordinates (col, row) to the pixel center of a flat-top hex.
 */
export function hexToPixel(
  col: number,
  row: number
): { x: number; y: number } {
  const x = col * 1.5 * HEX_SIZE;
  const y =
    row * Math.sqrt(3) * HEX_SIZE +
    (Math.abs(col) % 2 === 1 ? (Math.sqrt(3) / 2) * HEX_SIZE : 0);
  return { x, y };
}

/**
 * Return the 6 corner points of a flat-top hex given its pixel center and size.
 * Corners are ordered starting from the right (0 degrees) going counter-clockwise.
 */
export function hexCorners(
  centerX: number,
  centerY: number,
  size: number
): Array<{ x: number; y: number }> {
  const corners: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < 6; i++) {
    const angleDeg = 60 * i;
    const angleRad = (Math.PI / 180) * angleDeg;
    corners.push({
      x: centerX + size * Math.cos(angleRad),
      y: centerY + size * Math.sin(angleRad),
    });
  }
  return corners;
}

/**
 * Return the 6 neighbor coordinates for a flat-top hex using offset coordinates.
 * Even columns and odd columns have different neighbor offsets.
 */
export function hexNeighbors(col: number, row: number): Array<{ col: number; row: number }> {
  const isOdd = Math.abs(col) % 2 === 1;
  if (isOdd) {
    return [
      { col: col + 1, row: row },
      { col: col + 1, row: row + 1 },
      { col: col, row: row + 1 },
      { col: col - 1, row: row + 1 },
      { col: col - 1, row: row },
      { col: col, row: row - 1 },
    ];
  }
  return [
    { col: col + 1, row: row - 1 },
    { col: col + 1, row: row },
    { col: col, row: row + 1 },
    { col: col - 1, row: row },
    { col: col - 1, row: row - 1 },
    { col: col, row: row - 1 },
  ];
}

/**
 * Return an SVG-ready "points" attribute string for the hex at offset (col, row).
 */
export function hexPointsString(col: number, row: number): string {
  const { x, y } = hexToPixel(col, row);
  const corners = hexCorners(x, y, HEX_SIZE);
  return corners.map((c) => `${c.x},${c.y}`).join(" ");
}

/**
 * A side of a hex, numbered like the edges between hexCorners(): side i runs
 * from corner i to corner i+1. With y growing downward that is
 *   0 lower-right, 1 bottom, 2 lower-left, 3 upper-left, 4 top, 5 upper-right.
 */
export type HexSide = 0 | 1 | 2 | 3 | 4 | 5;

/** One border between two tiles, stored once: side is always 0, 1 or 2. */
export interface HexEdge {
  col: number;
  row: number;
  side: 0 | 1 | 2;
}

/** The hex on the other side of `side`. */
export function hexAcross(col: number, row: number, side: HexSide): { col: number; row: number } {
  // Odd columns sit half a hex lower than even ones (see hexToPixel), so the
  // diagonal neighbours shift row depending on the column's parity.
  const odd = Math.abs(col) % 2 === 1;
  switch (side) {
    case 0: return { col: col + 1, row: odd ? row + 1 : row };
    case 1: return { col, row: row + 1 };
    case 2: return { col: col - 1, row: odd ? row + 1 : row };
    case 3: return { col: col - 1, row: odd ? row : row - 1 };
    case 4: return { col, row: row - 1 };
    case 5: return { col: col + 1, row: odd ? row : row - 1 };
  }
}

/**
 * Every border belongs to two hexes. Name it by the hex whose lower half it
 * bounds, so the same border always gets the same key: an upper side (3, 4, 5)
 * is the opposite lower side of the hex across it.
 */
export function canonicalEdge(col: number, row: number, side: HexSide): HexEdge {
  if (side <= 2) return { col, row, side: side as 0 | 1 | 2 };
  const other = hexAcross(col, row, side);
  return { ...other, side: (side - 3) as 0 | 1 | 2 };
}

export function edgeKey(edge: HexEdge): string {
  return `${edge.col}_${edge.row}_${edge.side}`;
}

/** The two pixel endpoints of a border. */
export function edgeEndpoints(edge: HexEdge): [{ x: number; y: number }, { x: number; y: number }] {
  const { x, y } = hexToPixel(edge.col, edge.row);
  const corners = hexCorners(x, y, HEX_SIZE);
  return [corners[edge.side], corners[edge.side + 1]];
}
