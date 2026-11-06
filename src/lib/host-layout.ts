/** Host screen tile layout: 12-column grid, positions in grid units, stored only on the host device. */
export const COLS = 12;
export const ROW_H = 40;
export const TILE_IDS = ["players", "controls", "turns", "board", "board3d", "last", "history", "stats"] as const;
export type TileId = (typeof TILE_IDS)[number];
export type Tile = { x: number; y: number; w: number; h: number; on: boolean };
export type Layout = Record<TileId, Tile>;

export const TILE_META: Record<TileId, { label: string; minW: number; minH: number }> = {
  players: { label: "👥 Gracze", minW: 3, minH: 4 },
  controls: { label: "🏦 Bank i przelewy", minW: 3, minH: 8 },
  turns: { label: "🎲 Kości i kolejka", minW: 3, minH: 3 },
  board: { label: "🗺️ Plansza (pola)", minW: 4, minH: 6 },
  board3d: { label: "🧊 Plansza 3D", minW: 4, minH: 6 },
  last: { label: "⚡ Ostatnia operacja", minW: 3, minH: 2 },
  history: { label: "📜 Historia", minW: 3, minH: 4 },
  stats: { label: "📊 Statystyki", minW: 2, minH: 2 },
};

const t = (x: number, y: number, w: number, h: number, on = true): Tile => ({ x, y, w, h, on });

export const PRESETS: Record<string, { label: string; layout: Layout }> = {
  tablet: { label: "Tablet optymalny", layout: {
    stats: t(0, 0, 8, 2), last: t(0, 2, 8, 2), players: t(0, 4, 8, 10), turns: t(0, 14, 8, 6),
    controls: t(8, 0, 4, 16), history: t(8, 16, 4, 8), board: t(0, 20, 8, 10), board3d: t(0, 30, 12, 12, false) } },
  banker: { label: "Tylko bankier", layout: {
    players: t(0, 0, 7, 14), controls: t(7, 0, 5, 16), stats: t(0, 14, 7, 2), last: t(0, 16, 7, 2, false),
    turns: t(0, 18, 7, 5, false), history: t(0, 23, 12, 6, false), board: t(0, 29, 12, 10, false), board3d: t(0, 39, 12, 12, false) } },
  board3d: { label: "Centrum z planszą 3D", layout: {
    board3d: t(0, 0, 8, 14), controls: t(8, 0, 4, 16), players: t(0, 14, 8, 8), turns: t(0, 22, 8, 5),
    last: t(8, 16, 4, 2), stats: t(8, 18, 4, 2), history: t(0, 27, 12, 6, false), board: t(0, 33, 12, 10, false) } },
  compact: { label: "Kompaktowy", layout: {
    players: t(0, 0, 6, 10), controls: t(6, 0, 6, 16), last: t(0, 10, 6, 2), turns: t(0, 12, 6, 5),
    stats: t(0, 17, 6, 2, false), history: t(0, 19, 6, 6, false), board: t(0, 25, 12, 10, false), board3d: t(0, 35, 12, 12, false) } },
};

export const defaultLayout = (): Layout => structuredClone(PRESETS["tablet"]!.layout);

export const clampTile = (id: TileId, tile: Tile): Tile => {
  const m = TILE_META[id];
  const w = Math.max(m.minW, Math.min(COLS, Math.round(tile.w)));
  const h = Math.max(m.minH, Math.min(40, Math.round(tile.h)));
  return { ...tile, w, h, x: Math.max(0, Math.min(COLS - w, Math.round(tile.x))), y: Math.max(0, Math.round(tile.y)) };
};

const overlap = (a: Tile, b: Tile) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Place `id` at `next` (snapped), pushing any overlapping visible tiles downward. */
export function placeTile(layout: Layout, id: TileId, next: Tile): Layout {
  const out = structuredClone(layout);
  out[id] = clampTile(id, { ...next, on: true });
  const fixed: TileId[] = [id];
  const rest = TILE_IDS.filter(k => k !== id && out[k].on).sort((a, b) => out[a].y - out[b].y || out[a].x - out[b].x);
  for (const k of rest) {
    let moved = true;
    while (moved) {
      moved = false;
      for (const f of fixed) if (overlap(out[k], out[f])) { out[k].y = out[f].y + out[f].h; moved = true; }
    }
    fixed.push(k);
  }
  return out;
}

export function loadLayout(raw: string | null): Layout {
  const base = defaultLayout();
  if (!raw) return base;
  try {
    const data = JSON.parse(raw) as Partial<Layout>;
    for (const id of TILE_IDS) if (data[id]) base[id] = clampTile(id, { ...base[id], ...data[id] });
  } catch { /* corrupted: use default */ }
  return base;
}
