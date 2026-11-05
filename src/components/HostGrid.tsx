import { useEffect, useRef, useState, type ReactNode, type PointerEvent as RPE } from "react";
import { COLS, ROW_H, TILE_IDS, TILE_META, placeTile, type Layout, type Tile, type TileId } from "@/lib/host-layout";
import { Move, EyeOff } from "lucide-react";

const GAP = 12;

/** Grid of host tiles. In edit mode tiles can be dragged (handle) and resized (corner) with snap-to-grid. */
export function HostGrid({ layout, onChange, editing, tiles }: { layout: Layout; onChange: (l: Layout) => void; editing: boolean; tiles: Partial<Record<TileId, ReactNode>> }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [drag, setDrag] = useState<{ id: TileId; kind: "move" | "resize"; sx: number; sy: number; start: Tile; preview: Tile } | null>(null);
  useEffect(() => {
    const el = box.current; if (!el) return;
    setWidth(el.clientWidth);
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth)); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const colW = (width - GAP * (COLS - 1)) / COLS;
  const stepX = colW + GAP, stepY = ROW_H + GAP;
  const visible = TILE_IDS.filter(id => layout[id].on && (editing || tiles[id] != null));
  const narrow = width < 640 && !editing;

  if (narrow) return <div ref={box} className="space-y-3">{[...visible].sort((a, b) => layout[a].y - layout[b].y || layout[a].x - layout[b].x).map(id => <div key={id} className="min-w-0">{tiles[id]}</div>)}</div>;

  const shown = (id: TileId) => drag?.id === id ? drag.preview : layout[id];
  const height = Math.max(4, ...visible.map(id => shown(id).y + shown(id).h)) * stepY + (editing ? stepY * 4 : 0);
  const begin = (id: TileId, kind: "move" | "resize") => (e: RPE) => {
    e.preventDefault(); (e.target as HTMLElement).setPointerCapture(e.pointerId);
    setDrag({ id, kind, sx: e.clientX, sy: e.clientY, start: layout[id], preview: layout[id] });
  };
  const move = (e: RPE) => {
    if (!drag) return;
    const dx = Math.round((e.clientX - drag.sx) / stepX), dy = Math.round((e.clientY - drag.sy) / stepY);
    const s = drag.start;
    const m = TILE_META[drag.id];
    const p = drag.kind === "move"
      ? { ...s, x: Math.max(0, Math.min(COLS - s.w, s.x + dx)), y: Math.max(0, s.y + dy) }
      : { ...s, w: Math.max(m.minW, Math.min(COLS - s.x, s.w + dx)), h: Math.max(m.minH, s.h + dy) };
    if (p.x !== drag.preview.x || p.y !== drag.preview.y || p.w !== drag.preview.w || p.h !== drag.preview.h) setDrag({ ...drag, preview: p });
  };
  const end = () => { if (drag) onChange(placeTile(layout, drag.id, drag.preview)); setDrag(null); };

  return <div ref={box} onPointerMove={move} onPointerUp={end} onPointerCancel={end} className="relative" style={{ height,
    backgroundImage: editing && width ? `linear-gradient(to right, color-mix(in oklab, var(--gold) 14%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in oklab, var(--gold) 14%, transparent) 1px, transparent 1px)` : undefined,
    backgroundSize: editing ? `${stepX}px ${stepY}px` : undefined }}>
    {width > 0 && drag && <div className="pointer-events-none absolute rounded-xl border-2 border-dashed border-gold bg-gold/10 transition-all duration-100" style={{ left: drag.preview.x * stepX, top: drag.preview.y * stepY, width: drag.preview.w * stepX - GAP, height: drag.preview.h * stepY - GAP }} />}
    {width > 0 && visible.map(id => {
      const l = drag?.id === id ? drag.start : layout[id];
      const dragging = drag?.id === id;
      const style = dragging && drag
        ? drag.kind === "move"
          ? { left: l.x * stepX, top: l.y * stepY, width: l.w * stepX - GAP, height: l.h * stepY - GAP, transform: `translate(${(drag.preview.x - l.x) * stepX}px, ${(drag.preview.y - l.y) * stepY}px)` }
          : { left: l.x * stepX, top: l.y * stepY, width: drag.preview.w * stepX - GAP, height: drag.preview.h * stepY - GAP }
        : { left: l.x * stepX, top: l.y * stepY, width: l.w * stepX - GAP, height: l.h * stepY - GAP };
      return <div key={id} className={`absolute min-w-0 ${dragging ? "z-20 opacity-90" : "z-10 transition-all duration-300"} ${editing ? "rounded-xl ring-2 ring-gold/60" : ""}`} style={style}>
        <div className={`h-full overflow-auto ${editing ? "pointer-events-none select-none opacity-60" : ""}`}>
          {tiles[id] ?? <div className="grid h-full place-items-center rounded-xl border border-dashed border-foreground/20 p-2 text-center text-xs text-foreground/50">Niedostępne w obecnym trybie gry</div>}
        </div>
        {editing && <>
          <div onPointerDown={begin(id, "move")} className="absolute inset-x-0 top-0 flex h-9 cursor-grab touch-none items-center gap-2 rounded-t-xl bg-eu-deep/90 px-2 text-sm font-black text-gold active:cursor-grabbing">
            <Move className="h-4 w-4" /><span className="min-w-0 flex-1 truncate">{TILE_META[id].label}</span><span className="text-xs font-normal text-foreground/60">{l.w}×{l.h}</span>
            <button type="button" aria-label={`Ukryj ${TILE_META[id].label}`} onPointerDown={e => e.stopPropagation()} onClick={() => onChange({ ...layout, [id]: { ...layout[id], on: false } })} className="rounded p-1 text-foreground/70 hover:text-destructive"><EyeOff className="h-4 w-4" /></button>
          </div>
          <div onPointerDown={begin(id, "resize")} aria-label="Zmień rozmiar" className="absolute bottom-0 right-0 h-8 w-8 cursor-nwse-resize touch-none rounded-br-xl rounded-tl-lg bg-gold/80" style={{ clipPath: "polygon(100% 0, 100% 100%, 0 100%)" }} />
        </>}
      </div>;
    })}
  </div>;
}
