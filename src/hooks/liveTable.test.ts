import { describe, expect, it, vi } from "vitest";

vi.mock("../supabase", () => ({ supabase: {} }));
const { applyChange } = await import("./liveTable");

const map = (row: Record<string, unknown>) => ({ id: row.id as string, title: row.title as string });
const list = [{ id: "1", title: "Old" }];

describe("applyChange", () => {
  it("adds a new row", () =>
    expect(applyChange(list, { eventType: "INSERT", new: { id: "2", title: "New" }, old: {} }, map)).toHaveLength(2));
  it("doesn't add a row twice when a reload already brought it in", () =>
    expect(applyChange(list, { eventType: "INSERT", new: { id: "1", title: "New" }, old: {} }, map)).toEqual([
      { id: "1", title: "New" },
    ]));
  it("adds an updated row it never saw created", () =>
    expect(applyChange(list, { eventType: "UPDATE", new: { id: "2", title: "New" }, old: {} }, map)).toHaveLength(2));
  it("removes a deleted row", () =>
    expect(applyChange(list, { eventType: "DELETE", new: {}, old: { id: "1" } }, map)).toEqual([]));
});
