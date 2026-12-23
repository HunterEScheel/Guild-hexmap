import { useState } from "react";
import { QUEST_LEVEL_LABELS, QUEST_LEVEL_COLORS } from "../utils/colors";
import { hexDistance, hexesWithin, type Hex } from "../utils/hexMath";
import { MAX_SEARCH_RADIUS, searchCenter } from "../utils/searchArea";
import type { HexData, Quest, QuestLevel, QuestStatus } from "../types";
import { ObjectivePicker } from "./ObjectivePicker";

const QUEST_LEVELS: QuestLevel[] = [
  "explore",
  "recurring",
  "wolf",
  "demon",
  "dragon",
  "terrasque",
  "god",
];

const QUEST_STATUSES: QuestStatus[] = ["available", "in_progress", "completed"];

const STATUS_LABELS: Record<QuestStatus, string> = {
  available: "Available",
  in_progress: "In Progress",
  completed: "Completed",
  paid_out: "Paid Out",
};

interface QuestEditorProps {
  quest?: Quest;
  hexCol: number;
  hexRow: number;
  hexes: Map<string, HexData>;
  /** Where the quest's hidden objective is now, if it has one. */
  objective?: Hex;
  /**
   * `objectiveHex` is the secret hex, for a quest with a searchRadius. Null
   * there means "unchanged".
   */
  onSave: (quest: Omit<Quest, "id">, objectiveHex: Hex | null) => void;
  onCancel: () => void;
}

export function QuestEditor({
  quest,
  hexCol,
  hexRow,
  hexes,
  objective,
  onSave,
  onCancel,
}: QuestEditorProps) {
  const [title, setTitle] = useState(quest?.title ?? "");
  const [description, setDescription] = useState(quest?.description ?? "");
  const [reward, setReward] = useState(quest?.reward ?? "");
  const [level, setLevel] = useState<QuestLevel>(quest?.level ?? "explore");
  const [status, setStatus] = useState<QuestStatus>(
    quest?.status ?? "available"
  );
  const [endCol, setEndCol] = useState(
    quest?.endHexCol != null ? String(quest.endHexCol) : ""
  );
  const [endRow, setEndRow] = useState(
    quest?.endHexRow != null ? String(quest.endHexRow) : ""
  );

  const [hidden, setHidden] = useState(quest?.searchRadius != null);
  const [radius, setRadius] = useState(quest?.searchRadius ?? 2);
  const [picked, setPicked] = useState<Hex | null>(objective ?? null);

  const hasEnd = endCol.trim() !== "" && endRow.trim() !== "";
  const center = searchCenter({
    hexCol,
    hexRow,
    endHexCol: hasEnd ? Number(endCol) : null,
    endHexRow: hasEnd ? Number(endRow) : null,
  });
  // Moving the centre or shrinking the radius can leave the pick outside. It is
  // kept, so growing the area again brings it back, but it can't be saved.
  const pickedInside = picked != null && hexDistance(center, picked) <= radius;
  // The stored hex couldn't be loaded: saving without a pick leaves it as it is.
  const keepsStored = picked == null && quest?.searchRadius != null;
  const canSave = title.trim() !== "" && (!hidden || pickedInside || keepsStored);

  const pickAtRandom = () => {
    const cells = hexesWithin(center, radius);
    setPicked(cells[Math.floor(Math.random() * cells.length)]);
  };

  const handleSave = () => {
    if (!canSave) return;
    onSave({
      title: title.trim(),
      description: description.trim(),
      reward: reward.trim(),
      level,
      status,
      hexCol,
      hexRow,
      endHexCol: hasEnd ? Number(endCol) : null,
      endHexRow: hasEnd ? Number(endRow) : null,
      searchRadius: hidden ? radius : null,
      revealedCol: quest?.revealedCol ?? null,
      revealedRow: quest?.revealedRow ?? null,
      players: quest?.players ?? [],
      scheduledDate: quest?.scheduledDate ?? null,
      completedAt: quest?.completedAt ?? null,
      foundItems: quest?.foundItems ?? [],
    }, hidden ? picked : null);
  };

  const selectStyle = {
    width: "100%",
    padding: "8px 10px",
    borderRadius: 6,
    border: "1px solid #3e3e5a",
    background: "#12121f",
    color: "#e8e8f0",
    fontSize: 13,
    outline: "none",
    boxSizing: "border-box" as const,
  };

  const inputStyle = {
    ...selectStyle,
  };

  return (
    <div
      onClick={onCancel}
      onKeyDown={(e) => {
        if (e.key === "Escape") onCancel();
      }}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.7)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 1000,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "#1e1e36",
          borderRadius: 12,
          padding: 24,
          width: 400,
          border: "1px solid #2e2e4a",
          maxHeight: "80vh",
          overflowY: "auto",
        }}
      >
        <h3
          style={{
            margin: "0 0 4px",
            color: "#e8e8f0",
            fontSize: 18,
          }}
        >
          {quest ? "Edit Quest" : "New Quest"}
        </h3>
        <p style={{ color: "#6b7280", fontSize: 12, margin: "0 0 16px" }}>
          Hex ({hexCol}, {hexRow})
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div>
            <label
              style={{ color: "#9ca3af", fontSize: 12, marginBottom: 4, display: "block" }}
            >
              Title *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Quest title"
              autoFocus
              style={inputStyle}
            />
          </div>

          <div>
            <label
              style={{ color: "#9ca3af", fontSize: 12, marginBottom: 4, display: "block" }}
            >
              Description
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Quest description..."
              rows={3}
              style={{ ...inputStyle, resize: "vertical" }}
            />
          </div>

          <div>
            <label
              style={{ color: "#9ca3af", fontSize: 12, marginBottom: 4, display: "block" }}
            >
              Reward (gp)
            </label>
            <input
              type="number"
              min={0}
              step={1}
              value={reward}
              onChange={(e) => setReward(e.target.value)}
              placeholder="Gold pieces"
              style={inputStyle}
            />
          </div>

          <div>
            <label
              style={{ color: "#9ca3af", fontSize: 12, marginBottom: 4, display: "block" }}
            >
              Level
            </label>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {QUEST_LEVELS.map((l) => (
                <button
                  key={l}
                  onClick={() => setLevel(l)}
                  style={{
                    padding: "4px 12px",
                    borderRadius: 12,
                    border:
                      level === l
                        ? `2px solid ${QUEST_LEVEL_COLORS[l]}`
                        : "2px solid #3e3e5a",
                    background:
                      level === l ? QUEST_LEVEL_COLORS[l] : "transparent",
                    color: level === l ? "#000" : "#9ca3af",
                    fontSize: 12,
                    fontWeight: level === l ? 600 : 400,
                    cursor: "pointer",
                  }}
                >
                  {QUEST_LEVEL_LABELS[l]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              style={{ color: "#9ca3af", fontSize: 12, marginBottom: 4, display: "block" }}
            >
              Status
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as QuestStatus)}
              style={selectStyle}
            >
              {QUEST_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              style={{ color: "#9ca3af", fontSize: 12, marginBottom: 4, display: "block" }}
            >
              End Hex (optional)
            </label>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                type="number"
                value={endCol}
                onChange={(e) => setEndCol(e.target.value)}
                placeholder="Col"
                style={{ ...inputStyle, width: "50%" }}
              />
              <input
                type="number"
                value={endRow}
                onChange={(e) => setEndRow(e.target.value)}
                placeholder="Row"
                style={{ ...inputStyle, width: "50%" }}
              />
            </div>
          </div>

          <div>
            <label
              style={{ color: "#e8e8f0", fontSize: 13, display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}
            >
              <input
                type="checkbox"
                checked={hidden}
                onChange={(e) => setHidden(e.target.checked)}
              />
              Hide the objective in a search area
            </label>
            {hidden && (
              <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 10 }}>
                <label
                  style={{ color: "#9ca3af", fontSize: 12, display: "flex", alignItems: "center", gap: 10 }}
                >
                  Radius
                  <input
                    type="range"
                    min={1}
                    max={MAX_SEARCH_RADIUS}
                    value={radius}
                    onChange={(e) => setRadius(Number(e.target.value))}
                    style={{ flex: 1 }}
                  />
                  <span style={{ color: "#e8e8f0", minWidth: 48, textAlign: "right" }}>
                    {radius} {radius === 1 ? "hex" : "hexes"}
                  </span>
                </label>
                <p style={{ color: "#9ca3af", fontSize: 12, margin: 0 }}>
                  Players see: somewhere within {radius} {radius === 1 ? "hex" : "hexes"} of (
                  {center.col}, {center.row}). Click the hex it is really in; only you see that.
                </p>
                <ObjectivePicker
                  center={center}
                  radius={radius}
                  level={level}
                  hexes={hexes}
                  value={pickedInside ? picked : null}
                  onChange={setPicked}
                />
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <button type="button" className="qc-btn qc-btn--items" onClick={pickAtRandom}>
                    Pick at random
                  </button>
                  <span
                    aria-live="polite"
                    style={{ fontSize: 12, color: pickedInside || keepsStored ? "#e8e8f0" : "#fbbf24" }}
                  >
                    {pickedInside
                      ? `Hidden at (${picked.col}, ${picked.row})`
                      : keepsStored
                        ? "Couldn't load the hidden hex. Saving keeps it."
                        : picked
                          ? `(${picked.col}, ${picked.row}) is outside this area. Pick another hex.`
                          : "No hex picked yet."}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            gap: 8,
            marginTop: 20,
            justifyContent: "flex-end",
          }}
        >
          <button
            onClick={onCancel}
            style={{
              background: "transparent",
              color: "#9ca3af",
              border: "1px solid #3e3e5a",
              borderRadius: 6,
              padding: "8px 16px",
              fontSize: 13,
              cursor: "pointer",
            }}
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={!canSave}
            style={{
              background: canSave ? "#4ade80" : "#2d2d4a",
              color: canSave ? "#000" : "#6b7280",
              border: "none",
              borderRadius: 6,
              padding: "8px 16px",
              fontSize: 13,
              fontWeight: 600,
              cursor: canSave ? "pointer" : "default",
            }}
          >
            {quest ? "Save Changes" : "Create Quest"}
          </button>
        </div>
      </div>
    </div>
  );
}
