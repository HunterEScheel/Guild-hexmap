import { useEffect, useState } from "react";
import {
  deleteNpc,
  fetchNpcConfig,
  fetchNpcs,
  saveNpc,
  saveNpcConfig,
} from "../hooks/useFirebase";
import {
  canRoll,
  formatOptionLine,
  generateNpc,
  npcFullName,
  optionOdds,
  parseLines,
  parseOptionLine,
  reroll,
  rerollWeighted,
} from "../utils/npc";
import type { GeneratedNpc, NpcConfig, SavedNpc } from "../types";

/**
 * Admin-only NPC generator.
 *   Generate: roll a name and one characteristic per category from the admin's
 *             lists, edit or re-roll any field, add notes, then save it.
 *   Saved:    the kept NPCs; open one to edit its notes or fields, or delete it.
 *   Setup:    the name lists and characteristic categories.
 */

type View = "generate" | "saved" | "setup";
const VIEW_LABELS: Record<View, string> = { generate: "Generate", saved: "Saved", setup: "Setup" };

const EMPTY: NpcConfig = { categories: [], firstNames: [], lastNames: [] };

const colors = {
  panel: "#1e1e36",
  border: "#2e2e4a",
  inputBorder: "#3e3e5a",
  inputBg: "#12121f",
  text: "#e8e8f0",
  muted: "#9ca3af",
  accent: "#6366f1",
  danger: "#7f1d1d",
};

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "8px 10px",
  borderRadius: 6,
  border: `1px solid ${colors.inputBorder}`,
  background: colors.inputBg,
  color: colors.text,
  fontSize: 14,
  boxSizing: "border-box",
  fontFamily: "inherit",
};

const labelStyle: React.CSSProperties = {
  color: colors.muted,
  fontSize: 12,
  display: "block",
  marginBottom: 4,
};

function Button({
  children,
  onClick,
  primary,
  danger,
  disabled,
  title,
}: {
  children: React.ReactNode;
  onClick: () => void;
  primary?: boolean;
  danger?: boolean;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      style={{
        background: primary ? colors.accent : danger ? colors.danger : "transparent",
        color: "#fff",
        border: primary || danger ? "none" : `1px solid ${colors.inputBorder}`,
        borderRadius: 6,
        padding: "8px 14px",
        fontSize: 13,
        fontWeight: 600,
        cursor: disabled ? "default" : "pointer",
        opacity: disabled ? 0.5 : 1,
        whiteSpace: "nowrap",
      }}
    >
      {children}
    </button>
  );
}

/** A small square "roll again" button beside a field. */
function RerollButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={disabled ? "Nothing to roll from — add options in Setup" : "Roll again"}
      aria-label="Roll again"
      style={{
        flexShrink: 0,
        width: 36,
        height: 36,
        borderRadius: 6,
        border: `1px solid ${colors.inputBorder}`,
        background: colors.inputBg,
        color: colors.text,
        fontSize: 16,
        cursor: disabled ? "default" : "pointer",
        opacity: disabled ? 0.4 : 1,
      }}
    >
      &#127922;
    </button>
  );
}

export function NpcGenerator() {
  const [config, setConfig] = useState<NpcConfig>(EMPTY);
  const [npcs, setNpcs] = useState<SavedNpc[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [view, setView] = useState<View>("generate");

  useEffect(() => {
    Promise.all([fetchNpcConfig(), fetchNpcs()])
      .then(([c, saved]) => {
        setConfig(c);
        setNpcs(saved);
        // First visit with nothing configured: start in Setup.
        if (c.categories.length === 0 && c.firstNames.length === 0 && c.lastNames.length === 0) {
          setView("setup");
        }
      })
      .catch((err: Error) => setLoadError(err.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div
      style={{
        maxWidth: 760,
        margin: "0 auto",
        padding: "24px 16px",
        color: colors.text,
        fontFamily: "'Segoe UI', system-ui, sans-serif",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20, flexWrap: "wrap" }}>
        <h1 style={{ fontFamily: "'Cinzel', serif", fontSize: 24, margin: 0, flex: 1 }}>
          NPC Generator
        </h1>
        <div style={{ display: "flex", border: `1px solid ${colors.border}`, borderRadius: 6, overflow: "hidden" }}>
          {(Object.keys(VIEW_LABELS) as View[]).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              style={{
                background: view === v ? colors.accent : "transparent",
                color: view === v ? "#fff" : colors.muted,
                border: "none",
                padding: "6px 16px",
                fontSize: 13,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {VIEW_LABELS[v]}
              {v === "saved" && npcs.length > 0 ? ` (${npcs.length})` : ""}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <p style={{ color: colors.muted }}>Loading…</p>
      ) : loadError ? (
        <p style={{ color: "#f87171" }}>Couldn't load the NPC lists: {loadError}</p>
      ) : view === "generate" ? (
        <Generate
          config={config}
          onOpenSetup={() => setView("setup")}
          onOpenSaved={() => setView("saved")}
          onSaved={(npc) => setNpcs((prev) => [npc, ...prev])}
        />
      ) : view === "saved" ? (
        <Saved
          config={config}
          npcs={npcs}
          onChanged={(npc) => setNpcs((prev) => prev.map((n) => (n.id === npc.id ? npc : n)))}
          onDeleted={(id) => setNpcs((prev) => prev.filter((n) => n.id !== id))}
        />
      ) : (
        <Setup
          config={config}
          onSaved={(c) => {
            setConfig(c);
            setView("generate");
          }}
        />
      )}
    </div>
  );
}

function Generate({
  config,
  onOpenSetup,
  onOpenSaved,
  onSaved,
}: {
  config: NpcConfig;
  onOpenSetup: () => void;
  onOpenSaved: () => void;
  onSaved: (npc: SavedNpc) => void;
}) {
  const [npc, setNpc] = useState<GeneratedNpc | null>(null);
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState<string | null>(null);

  const isEmpty =
    config.categories.length === 0 && config.firstNames.length === 0 && config.lastNames.length === 0;

  if (isEmpty) {
    return (
      <div style={{ color: colors.muted }}>
        <p>There's nothing to roll from yet.</p>
        <Button primary onClick={onOpenSetup}>
          Set up names and characteristics
        </Button>
      </div>
    );
  }

  const save = async () => {
    if (!npc) return;
    setSaving(true);
    try {
      const saved = await saveNpc(npc);
      onSaved(saved);
      setJustSaved(npcFullName(saved));
      setNpc(null);
    } catch (err) {
      alert(`Save failed: ${(err as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div style={{ marginBottom: 20 }}>
        <Button
          primary
          onClick={() => {
            if (npc && !window.confirm("Roll a new NPC? This one hasn't been saved.")) return;
            setJustSaved(null);
            setNpc(generateNpc(config));
          }}
        >
          {npc ? "Generate another" : "Generate NPC"}
        </Button>
      </div>

      {justSaved && !npc && (
        <p style={{ color: "#86efac", fontSize: 14 }}>
          Saved {justSaved}.{" "}
          <button
            onClick={onOpenSaved}
            style={{ background: "none", border: "none", color: "#a5b4fc", cursor: "pointer", padding: 0, fontSize: 14 }}
          >
            See saved NPCs
          </button>
        </p>
      )}

      {npc && (
        <Card>
          <NpcFields npc={npc} config={config} onChange={setNpc} />
          <div style={{ display: "flex", gap: 8, marginTop: 16, flexWrap: "wrap" }}>
            <Button primary disabled={saving} onClick={save}>
              {saving ? "Saving…" : "Save NPC"}
            </Button>
            <Button disabled={saving} onClick={() => setNpc(null)}>
              Discard
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        background: colors.panel,
        border: `1px solid ${colors.border}`,
        borderRadius: 10,
        padding: 20,
      }}
    >
      {children}
    </div>
  );
}

/**
 * The editable fields of an NPC: names, one row per trait, and notes. Every
 * field can be typed over; the dice re-roll it from the configured lists. A
 * saved NPC's trait whose category has since been removed keeps its value but
 * has nothing to re-roll from.
 */
function NpcFields({
  npc,
  config,
  onChange,
}: {
  npc: GeneratedNpc;
  config: NpcConfig;
  onChange: (npc: GeneratedNpc) => void;
}) {
  const optionsFor = (category: string) =>
    config.categories.find((c) => c.name === category)?.options ?? [];
  const update = (patch: Partial<GeneratedNpc>) => onChange({ ...npc, ...patch });
  const setTrait = (index: number, value: string) =>
    update({ traits: npc.traits.map((t, i) => (i === index ? { ...t, value } : t)) });

  return (
    <>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
        <Field label="First name">
          <input
            style={inputStyle}
            value={npc.firstName}
            list="npc-first-names"
            onChange={(e) => update({ firstName: e.target.value })}
          />
          <RerollButton
            disabled={config.firstNames.length === 0}
            onClick={() => update({ firstName: reroll(config.firstNames, npc.firstName) })}
          />
        </Field>
        <Field label="Last name">
          <input
            style={inputStyle}
            value={npc.lastName}
            list="npc-last-names"
            onChange={(e) => update({ lastName: e.target.value })}
          />
          <RerollButton
            disabled={config.lastNames.length === 0}
            onClick={() => update({ lastName: reroll(config.lastNames, npc.lastName) })}
          />
        </Field>
      </div>
      <datalist id="npc-first-names">
        {config.firstNames.map((n) => <option key={n} value={n} />)}
      </datalist>
      <datalist id="npc-last-names">
        {config.lastNames.map((n) => <option key={n} value={n} />)}
      </datalist>

      {npc.traits.length > 0 && (
        <div style={{ marginTop: 16, display: "grid", gap: 12 }}>
          {npc.traits.map((t, i) => {
            const options = optionsFor(t.category);
            const listId = `npc-trait-${i}`;
            return (
              <Field key={`${t.category}-${i}`} label={t.category}>
                <input
                  style={inputStyle}
                  value={t.value}
                  list={listId}
                  placeholder={canRoll(options) ? undefined : "Type one"}
                  onChange={(e) => setTrait(i, e.target.value)}
                />
                <datalist id={listId}>
                  {options.map((o) => <option key={o.value} value={o.value} />)}
                </datalist>
                <RerollButton
                  disabled={!canRoll(options)}
                  onClick={() => setTrait(i, rerollWeighted(options, t.value))}
                />
              </Field>
            );
          })}
        </div>
      )}

      <div style={{ marginTop: 16 }}>
        <label style={labelStyle}>Notes</label>
        <textarea
          style={{ ...inputStyle, minHeight: 100, resize: "vertical" }}
          value={npc.notes}
          placeholder="Motive, secret, where the party met them, what they promised…"
          onChange={(e) => update({ notes: e.target.value })}
        />
      </div>
    </>
  );
}

function Saved({
  config,
  npcs,
  onChanged,
  onDeleted,
}: {
  config: NpcConfig;
  npcs: SavedNpc[];
  onChanged: (npc: SavedNpc) => void;
  onDeleted: (id: string) => void;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [draft, setDraft] = useState<SavedNpc | null>(null);
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState("");

  if (npcs.length === 0) {
    return <p style={{ color: colors.muted }}>No saved NPCs yet. Generate one and save it.</p>;
  }

  const open = (npc: SavedNpc) => {
    if (draft && openId !== npc.id && JSON.stringify(draft) !== JSON.stringify(npcs.find((n) => n.id === openId))) {
      if (!window.confirm("Discard unsaved changes to the open NPC?")) return;
    }
    setOpenId(openId === npc.id ? null : npc.id);
    setDraft(openId === npc.id ? null : npc);
  };

  const save = async () => {
    if (!draft) return;
    setBusy(true);
    try {
      const saved = await saveNpc(draft);
      onChanged(saved);
      setDraft(saved);
    } catch (err) {
      alert(`Save failed: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (npc: SavedNpc) => {
    if (!window.confirm(`Delete ${npcFullName(npc)}? This can't be undone.`)) return;
    setBusy(true);
    try {
      await deleteNpc(npc.id);
      onDeleted(npc.id);
      setOpenId(null);
      setDraft(null);
    } catch (err) {
      alert(`Delete failed: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const q = filter.trim().toLowerCase();
  const shown = q
    ? npcs.filter((n) =>
        [n.firstName, n.lastName, n.notes, ...n.traits.map((t) => t.value)]
          .join(" ")
          .toLowerCase()
          .includes(q)
      )
    : npcs;

  return (
    <div>
      <input
        style={{ ...inputStyle, marginBottom: 12 }}
        value={filter}
        placeholder="Search names, traits and notes"
        onChange={(e) => setFilter(e.target.value)}
      />
      {shown.length === 0 && <p style={{ color: colors.muted }}>No NPCs match.</p>}
      <div style={{ display: "grid", gap: 8 }}>
        {shown.map((npc) => {
          const isOpen = openId === npc.id && draft;
          const dirty = isOpen && JSON.stringify(draft) !== JSON.stringify(npc);
          const summary = npc.traits
            .map((t) => t.value)
            .filter(Boolean)
            .slice(0, 3)
            .join(" · ");
          return (
            <div
              key={npc.id}
              style={{
                background: colors.panel,
                border: `1px solid ${isOpen ? colors.accent : colors.border}`,
                borderRadius: 8,
              }}
            >
              <button
                onClick={() => open(npc)}
                style={{
                  width: "100%",
                  textAlign: "left",
                  background: "none",
                  border: "none",
                  color: colors.text,
                  padding: "12px 14px",
                  cursor: "pointer",
                  display: "flex",
                  gap: 12,
                  alignItems: "baseline",
                  flexWrap: "wrap",
                }}
              >
                <span style={{ fontWeight: 600, fontSize: 15 }}>{npcFullName(npc)}</span>
                <span style={{ color: colors.muted, fontSize: 13, flex: 1 }}>{summary}</span>
                {npc.notes.trim() && (
                  <span style={{ color: colors.muted, fontSize: 12 }} title="Has notes">
                    &#128221;
                  </span>
                )}
              </button>
              {isOpen && draft && (
                <div style={{ padding: "0 14px 14px" }}>
                  <NpcFields
                    npc={draft}
                    config={config}
                    onChange={(n) => setDraft({ ...draft, ...n })}
                  />
                  <div style={{ display: "flex", gap: 8, marginTop: 16, flexWrap: "wrap", alignItems: "center" }}>
                    <Button primary disabled={!dirty || busy} onClick={save}>
                      {busy ? "Saving…" : "Save changes"}
                    </Button>
                    <Button disabled={!dirty || busy} onClick={() => setDraft(npc)}>
                      Undo changes
                    </Button>
                    <div style={{ flex: 1 }} />
                    <span style={{ color: colors.muted, fontSize: 12 }}>
                      Saved {new Date(npc.createdAt).toLocaleDateString()}
                    </span>
                    <Button danger disabled={busy} onClick={() => remove(npc)}>
                      Delete
                    </Button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label style={labelStyle}>{label}</label>
      <div style={{ display: "flex", gap: 6 }}>{children}</div>
    </div>
  );
}

/** The setup form keeps each list as raw text (one entry per line) while editing. */
interface Draft {
  firstNames: string;
  lastNames: string;
  categories: { key: number; name: string; options: string }[];
}

let nextKey = 1;

function toDraft(config: NpcConfig): Draft {
  return {
    firstNames: config.firstNames.join("\n"),
    lastNames: config.lastNames.join("\n"),
    categories: config.categories.map((c) => ({
      key: nextKey++,
      name: c.name,
      options: c.options.map(formatOptionLine).join("\n"),
    })),
  };
}

function fromDraft(draft: Draft): NpcConfig {
  return {
    firstNames: parseLines(draft.firstNames),
    lastNames: parseLines(draft.lastNames),
    categories: draft.categories.map((c) => ({
      name: c.name.trim(),
      options: parseLines(c.options).map(parseOptionLine),
    })),
  };
}

/**
 * The chance of each option, shown once any weight differs from 1 (without
 * weights every option is equally likely and there is nothing to show).
 */
function OddsPreview({ text }: { text: string }) {
  const options = parseLines(text).map(parseOptionLine);
  if (options.every((o) => o.weight === 1)) return null;
  const odds = optionOdds(options);
  const fmt = (pct: number) =>
    pct === 0 ? "never" : pct < 1 ? "<1%" : `${Math.round(pct)}%`;
  return (
    <div style={{ color: colors.muted, fontSize: 12, marginTop: 6, lineHeight: 1.6 }}>
      {options.map((o, i) => (
        <span key={`${o.value}-${i}`} style={{ marginRight: 12, whiteSpace: "nowrap" }}>
          {o.value} <span style={{ color: colors.text }}>{fmt(odds[i])}</span>
        </span>
      ))}
    </div>
  );
}

function Setup({ config, onSaved }: { config: NpcConfig; onSaved: (c: NpcConfig) => void }) {
  const [draft, setDraft] = useState<Draft>(() => toDraft(config));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dirty = JSON.stringify(fromDraft(draft)) !== JSON.stringify(config);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      onSaved(await saveNpcConfig(fromDraft(draft)));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const setCategory = (key: number, patch: Partial<Draft["categories"][number]>) =>
    setDraft((d) => ({
      ...d,
      categories: d.categories.map((c) => (c.key === key ? { ...c, ...patch } : c)),
    }));

  const count = (text: string) => {
    const n = parseLines(text).length;
    return `${n} ${n === 1 ? "entry" : "entries"}`;
  };

  return (
    <div>
      <p style={{ color: colors.muted, fontSize: 13, marginTop: 0 }}>
        One entry per line. Only you can see these lists.
      </p>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
        <div>
          <label style={labelStyle}>First names · {count(draft.firstNames)}</label>
          <textarea
            style={{ ...inputStyle, minHeight: 140, resize: "vertical" }}
            value={draft.firstNames}
            onChange={(e) => setDraft((d) => ({ ...d, firstNames: e.target.value }))}
          />
        </div>
        <div>
          <label style={labelStyle}>Last names · {count(draft.lastNames)}</label>
          <textarea
            style={{ ...inputStyle, minHeight: 140, resize: "vertical" }}
            value={draft.lastNames}
            onChange={(e) => setDraft((d) => ({ ...d, lastNames: e.target.value }))}
          />
        </div>
      </div>

      <h2 style={{ fontSize: 16, margin: "24px 0 8px" }}>Characteristic categories</h2>
      {draft.categories.length === 0 && (
        <p style={{ color: colors.muted, fontSize: 13 }}>
          None yet. Add one, such as Temperament, Occupation or Appearance.
        </p>
      )}
      <div style={{ display: "grid", gap: 12 }}>
        {draft.categories.map((c) => (
          <div
            key={c.key}
            style={{
              background: colors.panel,
              border: `1px solid ${colors.border}`,
              borderRadius: 8,
              padding: 12,
            }}
          >
            <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
              <input
                style={inputStyle}
                value={c.name}
                placeholder="Category name"
                onChange={(e) => setCategory(c.key, { name: e.target.value })}
              />
              <Button
                danger
                title="Remove this category"
                onClick={() =>
                  setDraft((d) => ({ ...d, categories: d.categories.filter((x) => x.key !== c.key) }))
                }
              >
                Remove
              </Button>
            </div>
            <label style={labelStyle}>
              Characteristics · {count(c.options)}
              <span style={{ marginLeft: 8, opacity: 0.8 }}>
                End a line with x3 to make it three times as likely, x0 to never roll it
              </span>
            </label>
            <textarea
              style={{ ...inputStyle, minHeight: 90, resize: "vertical" }}
              value={c.options}
              onChange={(e) => setCategory(c.key, { options: e.target.value })}
            />
            <OddsPreview text={c.options} />
          </div>
        ))}
      </div>
      <div style={{ marginTop: 12 }}>
        <Button
          onClick={() =>
            setDraft((d) => ({
              ...d,
              categories: [...d.categories, { key: nextKey++, name: "", options: "" }],
            }))
          }
        >
          + Add category
        </Button>
      </div>

      {error && <p style={{ color: "#f87171", marginTop: 16 }}>Save failed: {error}</p>}

      <div style={{ display: "flex", gap: 8, marginTop: 24 }}>
        <Button primary disabled={!dirty || saving} onClick={save}>
          {saving ? "Saving…" : "Save"}
        </Button>
        <Button disabled={!dirty || saving} onClick={() => setDraft(toDraft(config))}>
          Discard changes
        </Button>
      </div>
    </div>
  );
}
