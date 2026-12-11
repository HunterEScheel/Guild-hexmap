import { useEffect, useState } from "react";
import {
  MAGIC_ITEM_RARITIES,
  deleteMagicItem,
  fetchMagicItems,
  saveMagicItem,
  type MagicItem,
  type MagicItemRarity,
} from "../services/shop";

/**
 * Admin-only: the magic-item catalog Restock Shop draws from. Add an item with
 * a rarity, name and description; edit or delete existing ones. The catalog is
 * not shown to players — they see only what a restock puts in stock.
 */

const RARITY_COLORS: Record<string, string> = {
  common: "#9ca3af",
  uncommon: "#4ade80",
  rare: "#60a5fa",
  "very rare": "#a855f7",
  legendary: "#fbbf24",
  artifact: "#f87171",
};

const input: React.CSSProperties = {
  padding: "6px 10px",
  background: "#12121f",
  border: "1px solid #2e2e4a",
  borderRadius: 4,
  color: "#e8e8f0",
  fontSize: 13,
  fontFamily: "inherit",
  boxSizing: "border-box",
};

const button = (bg: string, disabled = false): React.CSSProperties => ({
  background: bg,
  color: "#fff",
  border: "none",
  borderRadius: 4,
  padding: "6px 12px",
  fontSize: 12,
  fontWeight: 600,
  cursor: disabled ? "default" : "pointer",
  opacity: disabled ? 0.5 : 1,
});

interface Draft {
  name: string;
  rarity: MagicItemRarity;
  description: string;
}

const BLANK: Draft = { name: "", rarity: "Common", description: "" };

/** Rarity, name and description: shared by the add form and the edit form. */
function ItemFields({ draft, onChange }: { draft: Draft; onChange: (d: Draft) => void }) {
  return (
    <div style={{ display: "grid", gap: 8 }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <select
          value={draft.rarity}
          onChange={(e) => onChange({ ...draft, rarity: e.target.value as MagicItemRarity })}
          style={{ ...input, color: RARITY_COLORS[draft.rarity.toLowerCase()] }}
          aria-label="Rarity"
        >
          {MAGIC_ITEM_RARITIES.map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>
        <input
          style={{ ...input, flex: 1, minWidth: 180 }}
          value={draft.name}
          placeholder="Item name"
          aria-label="Item name"
          onChange={(e) => onChange({ ...draft, name: e.target.value })}
        />
      </div>
      <textarea
        style={{ ...input, minHeight: 80, resize: "vertical" }}
        value={draft.description}
        placeholder="Description: what it does, attunement, charges…"
        aria-label="Description"
        onChange={(e) => onChange({ ...draft, description: e.target.value })}
      />
    </div>
  );
}

export function MagicItemCatalog() {
  const [items, setItems] = useState<MagicItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [adding, setAdding] = useState<Draft>(BLANK);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<{ id: string; draft: Draft } | null>(null);
  const [filter, setFilter] = useState("");
  const [rarityFilter, setRarityFilter] = useState<MagicItemRarity | "">("");

  useEffect(() => {
    fetchMagicItems()
      .then(setItems)
      .catch((err: Error) => setLoadError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const sortByName = (list: MagicItem[]) =>
    [...list].sort((a, b) => a.name.localeCompare(b.name));

  const add = async () => {
    if (!adding.name.trim()) return;
    setBusy(true);
    try {
      const saved = await saveMagicItem(adding);
      setItems((prev) => sortByName([...prev, saved]));
      // Keep the rarity: items tend to be entered a rarity at a time.
      setAdding({ ...BLANK, rarity: adding.rarity });
    } catch (err) {
      alert(`Couldn't add it: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const saveEdit = async () => {
    if (!editing || !editing.draft.name.trim()) return;
    setBusy(true);
    try {
      const saved = await saveMagicItem({ id: editing.id, ...editing.draft });
      setItems((prev) => sortByName(prev.map((i) => (i.id === saved.id ? saved : i))));
      setEditing(null);
    } catch (err) {
      alert(`Couldn't save it: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (item: MagicItem) => {
    if (!window.confirm(`Delete ${item.name} from the catalog? Items already in stock stay in stock.`)) return;
    setBusy(true);
    try {
      await deleteMagicItem(item.id);
      setItems((prev) => prev.filter((i) => i.id !== item.id));
      if (editing?.id === item.id) setEditing(null);
    } catch (err) {
      alert(`Couldn't delete it: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const q = filter.trim().toLowerCase();
  const shown = items.filter(
    (i) =>
      (!rarityFilter || i.rarity === rarityFilter) &&
      (!q || i.name.toLowerCase().includes(q) || i.description.toLowerCase().includes(q))
  );
  const countByRarity = (r: MagicItemRarity) => items.filter((i) => i.rarity === r).length;

  return (
    <div
      style={{
        background: "#1e1e36",
        border: "1px solid #2e2e4a",
        borderRadius: 8,
        padding: 16,
        marginBottom: 24,
      }}
    >
      <h3 style={{ margin: "0 0 4px", fontSize: 15, color: "#e8e8f0" }}>Magic item catalog</h3>
      <p style={{ margin: "0 0 12px", fontSize: 12, color: "#9ca3af" }}>
        Restock Shop draws its random stock from these, by rarity. Players only see what's in stock.
      </p>

      <div style={{ background: "#16162a", borderRadius: 6, padding: 12, marginBottom: 16 }}>
        <ItemFields draft={adding} onChange={setAdding} />
        <div style={{ marginTop: 8 }}>
          <button
            onClick={add}
            disabled={busy || !adding.name.trim()}
            style={button("#6366f1", busy || !adding.name.trim())}
          >
            Add item
          </button>
        </div>
      </div>

      {loading ? (
        <p style={{ color: "#9ca3af", fontSize: 13 }}>Loading catalog…</p>
      ) : loadError ? (
        <p style={{ color: "#f87171", fontSize: 13 }}>Couldn't load the catalog: {loadError}</p>
      ) : (
        <>
          <div style={{ display: "flex", gap: 8, marginBottom: 8, flexWrap: "wrap" }}>
            <input
              style={{ ...input, flex: 1, minWidth: 160 }}
              value={filter}
              placeholder={`Search ${items.length} item${items.length === 1 ? "" : "s"}`}
              onChange={(e) => setFilter(e.target.value)}
            />
            <select
              style={input}
              value={rarityFilter}
              onChange={(e) => setRarityFilter(e.target.value as MagicItemRarity | "")}
              aria-label="Filter by rarity"
            >
              <option value="">All rarities</option>
              {MAGIC_ITEM_RARITIES.map((r) => (
                <option key={r} value={r}>{r} ({countByRarity(r)})</option>
              ))}
            </select>
          </div>

          {items.length === 0 ? (
            <p style={{ color: "#9ca3af", fontSize: 13 }}>
              The catalog is empty, so a restock has nothing to draw from. Add items above.
            </p>
          ) : shown.length === 0 ? (
            <p style={{ color: "#9ca3af", fontSize: 13 }}>No items match.</p>
          ) : (
            <div style={{ display: "grid", gap: 4 }}>
              {shown.map((item) =>
                editing?.id === item.id ? (
                  <div
                    key={item.id}
                    style={{ background: "#16162a", border: "1px solid #6366f1", borderRadius: 6, padding: 10 }}
                  >
                    <ItemFields
                      draft={editing.draft}
                      onChange={(draft) => setEditing({ id: item.id, draft })}
                    />
                    <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                      <button
                        onClick={saveEdit}
                        disabled={busy || !editing.draft.name.trim()}
                        style={button("#6366f1", busy || !editing.draft.name.trim())}
                      >
                        Save
                      </button>
                      <button onClick={() => setEditing(null)} disabled={busy} style={button("#374151", busy)}>
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    key={item.id}
                    style={{
                      display: "flex",
                      gap: 8,
                      alignItems: "flex-start",
                      padding: "6px 0",
                      borderBottom: "1px solid #12121f",
                    }}
                  >
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, color: "#e8e8f0" }}>
                        {item.name}{" "}
                        <span style={{ fontSize: 11, color: RARITY_COLORS[item.rarity.toLowerCase()] }}>
                          {item.rarity}
                        </span>
                      </div>
                      {item.description && (
                        <div
                          style={{
                            fontSize: 12,
                            color: "#9ca3af",
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                          title={item.description}
                        >
                          {item.description}
                        </div>
                      )}
                    </div>
                    <button
                      onClick={() =>
                        setEditing({
                          id: item.id,
                          draft: { name: item.name, rarity: item.rarity, description: item.description },
                        })
                      }
                      disabled={busy}
                      style={{ ...button("#374151", busy), padding: "2px 8px", fontSize: 11 }}
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => remove(item)}
                      disabled={busy}
                      style={{ ...button("#7f1d1d", busy), padding: "2px 8px", fontSize: 11 }}
                    >
                      Del
                    </button>
                  </div>
                )
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
