import { describe, expect, it } from "vitest";
import { defaultLayout, loadLayout, placeTile, TILE_META } from "@/lib/host-layout";

describe("host layout", () => {
  it("pushes overlapping tiles down when a tile is dropped on them", () => {
    const l = defaultLayout();
    const out = placeTile(l, "controls", { ...l.controls, x: 0, y: 0 });
    expect(out.controls).toMatchObject({ x: 0, y: 0 });
    expect(out.stats.y).toBeGreaterThanOrEqual(out.controls.y + out.controls.h);
  });
  it("snaps and clamps sizes to the 12-column grid and minimums", () => {
    const out = placeTile(defaultLayout(), "players", { x: 11.4, y: -3, w: 1, h: 1, on: true });
    expect(out.players.w).toBe(TILE_META.players.minW);
    expect(out.players.x + out.players.w).toBeLessThanOrEqual(12);
    expect(out.players.y).toBe(0);
  });
  it("falls back to default for broken saved data", () => {
    expect(loadLayout("{oops")).toEqual(defaultLayout());
  });
});
