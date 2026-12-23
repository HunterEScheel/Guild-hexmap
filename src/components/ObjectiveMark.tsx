import { hexToPixel, HEX_SIZE, type Hex } from "../utils/hexMath";

/**
 * An X on the hex a quest's objective is in. `secret` draws it dashed: the admin
 * sees it there, the players don't.
 */
export function ObjectiveMark({ hex, secret = false }: { hex: Hex; secret?: boolean }) {
  const { x, y } = hexToPixel(hex.col, hex.row);
  const r = HEX_SIZE * 0.32;
  const ring = HEX_SIZE * 0.62;
  const cross = `M ${x - r} ${y - r} L ${x + r} ${y + r} M ${x + r} ${y - r} L ${x - r} ${y + r}`;
  return (
    <g pointerEvents="none" fill="none" strokeLinecap="round">
      <circle cx={x} cy={y} r={ring} fill="rgba(0,0,0,0.45)" stroke="#fff" strokeWidth={2} strokeDasharray={secret ? "5 5" : undefined} />
      <path d={cross} stroke="#000" strokeWidth={8} />
      <path d={cross} stroke="#ff4d4d" strokeWidth={5} />
    </g>
  );
}
