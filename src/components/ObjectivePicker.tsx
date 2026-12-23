import { QUEST_LEVEL_COLORS, TERRAIN_COLORS } from "../utils/colors";
import { edgeEndpoints, edgeKey, hexesWithin, hexPointsString, hexToPixel, outlineEdges, HEX_SIZE, type Hex } from "../utils/hexMath";
import type { HexData, QuestLevel } from "../types";
import { ObjectiveMark } from "./ObjectiveMark";

interface ObjectivePickerProps {
  center: Hex;
  radius: number;
  level: QuestLevel;
  hexes: Map<string, HexData>;
  value: Hex | null;
  onChange: (hex: Hex) => void;
}

/** A small map of a quest's search area. The admin clicks the hex the objective is in. */
export function ObjectivePicker({ center, radius, level, hexes, value, onChange }: ObjectivePickerProps) {
  const cells = hexesWithin(center, radius);
  const c = hexToPixel(center.col, center.row);
  const halfW = (radius * 1.5 + 1.2) * HEX_SIZE;
  const halfH = (radius + 0.6) * Math.sqrt(3) * HEX_SIZE;
  const color = QUEST_LEVEL_COLORS[level];

  return (
    <svg
      viewBox={`${c.x - halfW} ${c.y - halfH} ${halfW * 2} ${halfH * 2}`}
      style={{ display: "block", width: "100%", maxHeight: 320 }}
      role="group"
      aria-label="Search area. Choose the hex the objective is in."
    >
      {cells.map(({ col, row }) => {
        const hex = hexes.get(`${col}_${row}`);
        const label = `(${col}, ${row})${hex?.landmarkName ? ` ${hex.landmarkName}` : ""}`;
        const selected = value?.col === col && value?.row === row;
        return (
          <polygon
            key={`${col}_${row}`}
            className="objective-cell"
            points={hexPointsString(col, row)}
            fill={TERRAIN_COLORS[hex?.terrain ?? "unknown"]}
            stroke="#1a1a2e"
            strokeWidth={1.5}
            role="button"
            tabIndex={0}
            aria-label={label}
            aria-pressed={selected}
            onClick={() => onChange({ col, row })}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onChange({ col, row });
              }
            }}
          >
            <title>{label}</title>
          </polygon>
        );
      })}
      <g pointerEvents="none" stroke={color} strokeWidth={4} strokeLinecap="round">
        {outlineEdges(cells).map((edge) => {
          const [a, b] = edgeEndpoints(edge);
          return <line key={edgeKey(edge)} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />;
        })}
      </g>
      {/* The centre players are given. */}
      <circle cx={c.x} cy={c.y} r={HEX_SIZE * 0.2} fill={color} stroke="#000" strokeWidth={1.5} pointerEvents="none" />
      {value && <ObjectiveMark hex={value} />}
    </svg>
  );
}
