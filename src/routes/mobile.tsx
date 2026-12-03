import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { FIELDS } from "@/lib/board";
import { newGame, roll, buy, build, endTurn, canBuy, canBuild, rentOf, type MGame } from "@/lib/mobile-game";

export const Route = createFileRoute("/mobile")({
  head: () => ({ meta: [
    { title: "Mobilna gra · Biznes po Europejsku" },
    { name: "description", content: "Cyfrowa plansza 2.5D Biznesu po Europejsku na telefon." },
    { property: "og:title", content: "Mobilna gra · Biznes po Europejsku" },
    { property: "og:description", content: "Rzucaj kośćmi, kupuj miasta i buduj hotele na telefonie." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: MobileGame,
});

const HEX: Record<string, string> = { "żółty": "#f2c94c", czerwony: "#e2574c", zielony: "#4cbf7a", niebieski: "#4f8ff0", fioletowy: "#9b6ae0", szary: "#9aa3ad", "pomarańczowy": "#f2994a", granatowy: "#2d4a9c", ciemnozielony: "#1f7a52", "różowy": "#ec6fa8" };
const ICON: Record<string, string> = { start: "🏁", chanceRed: "❓", chanceBlue: "❔", special: "⭐", hospital: "🏥", tax: "💸", lottery: "🎰", jail: "🚔", subsidy: "💶" };
const KEY = "mobile-game-v1";
/** Field n (1..40) -> 11x11 grid cell, START bottom-right, clockwise like the board. */
function cell(n: number): [number, number] {
  const i = n - 1;
  if (i <= 10) return [11, 11 - i];
  if (i <= 20) return [11 - (i - 10), 1];
  if (i <= 30) return [1, 1 + (i - 20)];
  return [1 + (i - 30), 11];
}
const DOTS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
function Die({ v, spin }: { v: number; spin: boolean }) {
  return <div className={`grid h-12 w-12 grid-cols-3 grid-rows-3 gap-0.5 rounded-xl bg-foreground p-2 shadow-lg ${spin ? "animate-spin" : ""}`}>
    {Array.from({ length: 9 }, (_, i) => <span key={i} className={`rounded-full ${DOTS[v]?.includes(i) ? "bg-background" : ""}`} />)}
  </div>;
}

function MobileGame() {
  const [g, setG] = useState<MGame | null>(null);
  const [names, setNames] = useState("Ja, Dziewczyna");
  const [spin, setSpin] = useState(false);
  useEffect(() => { const s = localStorage.getItem(KEY); if (s) setG(JSON.parse(s) as MGame); }, []);
  useEffect(() => { if (g) localStorage.setItem(KEY, JSON.stringify(g)); }, [g]);

  if (!g) return <main className="flex h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
    <h1 className="text-3xl font-black text-gold">Mobilna gra</h1>
    <p className="text-sm text-foreground/70">Wpisz imiona graczy oddzielone przecinkiem (2–6).</p>
    <input aria-label="Gracze" value={names} onChange={e => setNames(e.target.value)} className="w-full max-w-sm rounded-xl border border-foreground/20 bg-foreground/5 p-3" />
    <button type="button" onClick={() => { const n = names.split(",").map(s => s.trim()).filter(Boolean).slice(0, 6); if (n.length >= 2) setG(newGame(n)); }} className="rounded-xl bg-gold px-8 py-3 font-black text-background">Zagraj</button>
    <Link to="/" className="text-sm text-foreground/60 underline">← Bank</Link>
  </main>;

  const p = g.players[g.current]!;
  const here = FIELDS[p.pos - 1]!;
  const doRoll = () => { setSpin(true); setTimeout(() => { setSpin(false); setG(x => x && roll(x)); }, 600); };
  return <main className="flex h-dvh flex-col overflow-hidden">
    <header className="flex shrink-0 gap-1 overflow-x-auto p-2">
      {g.players.map((x, i) => <div key={x.id} className={`min-w-0 flex-1 rounded-xl border p-1.5 text-center transition ${i === g.current ? "scale-105 border-gold bg-gold/15" : "border-foreground/10"} ${x.out ? "opacity-30" : ""}`}>
        <div className="truncate text-xs font-bold"><span className="mr-1 inline-block h-2.5 w-2.5 rounded-full" style={{ background: x.color }} />{x.name}</div>
        <div className="text-sm font-black text-gold">{x.money} €</div>
      </div>)}
    </header>
    <div className="flex min-h-0 flex-1 items-center justify-center [perspective:900px]">
      <div className="relative grid aspect-square w-[min(90vw,62dvh)] grid-cols-11 grid-rows-11 gap-0.5 rounded-2xl bg-foreground/10 p-1 shadow-2xl [transform:rotateX(38deg)] [transform-style:preserve-3d]">
        <div className="col-start-2 col-end-11 row-start-2 row-end-11 flex flex-col items-center justify-center rounded-xl bg-linear-to-br from-primary/40 to-background text-center">
          <div className="text-[min(5vw,3dvh)] font-black text-gold">BIZNES</div>
          <div className="text-[min(2.5vw,1.6dvh)] text-foreground/60">po Europejsku</div>
          <div className="mt-2 flex gap-2"><Die v={g.dice[0]} spin={spin} /><Die v={g.dice[1]} spin={spin} /></div>
        </div>
        {FIELDS.map((f, i) => { const n = i + 1, [r, c] = cell(n), pr = g.props[n], owner = pr && g.players.find(x => x.id === pr.owner);
          return <div key={n} style={{ gridRow: r, gridColumn: c, boxShadow: owner ? `inset 0 0 0 2px ${owner.color}` : undefined }} className={`relative flex flex-col items-center justify-end overflow-visible rounded-md bg-card text-[min(1.6vw,1dvh)] leading-tight shadow-[0_3px_0_rgba(0,0,0,.35)] ${p.pos === n ? "ring-2 ring-gold" : ""}`}>
            {f.kind === "city" ? <><div className="absolute inset-x-0 top-0 h-1/4 rounded-t-md" style={{ background: HEX[f.color] }} /><span className="truncate px-0.5 font-bold">{f.name}</span></> : <span className="text-[min(3vw,2dvh)]">{ICON[f.kind]}</span>}
            {pr && <div className="absolute -top-1 flex gap-px">{pr.level === 5 ? <span className="h-2 w-3 rounded-sm bg-destructive shadow" /> : Array.from({ length: pr.level }, (_, k) => <span key={k} className="h-1.5 w-1.5 rounded-sm bg-accent shadow" />)}</div>}
            <div className="pointer-events-none absolute inset-0 flex flex-wrap items-center justify-center gap-px">
              {g.players.filter(x => !x.out && x.pos === n).map(x => <span key={x.id} className="h-[38%] w-[38%] -translate-y-1/2 rounded-full border border-background shadow-[0_4px_4px_rgba(0,0,0,.5)] transition-all duration-500" style={{ background: `radial-gradient(circle at 35% 30%, #fff8, ${x.color})` }} />)}
            </div>
          </div>; })}
      </div>
    </div>
    <section className="shrink-0 space-y-2 rounded-t-3xl border-t border-gold/30 bg-card/80 p-3 backdrop-blur">
      {g.phase === "over" ? <div className="text-center text-xl font-black text-gold">🏆 Wygrywa {g.players.find(x => x.id === g.winner)?.name}!</div> : <>
        <div className="flex items-center justify-between text-sm"><span>Tura: <b style={{ color: p.color }}>{p.name}</b></span><span className="truncate text-foreground/70">📍 {here.name}{here.kind === "city" ? ` · ${here.price} € · czynsz ${g.props[p.pos] ? rentOf(g, p.pos) : here.rent[0]} €` : ""}</span></div>
        <div className="text-xs text-foreground/60 truncate">{g.log[0]}</div>
        <div className="grid grid-cols-3 gap-2">
          {g.phase === "roll" ? <button type="button" disabled={spin} onClick={doRoll} className="col-span-3 rounded-xl bg-gold py-3 text-lg font-black text-background active:scale-95">🎲 Rzuć kośćmi</button> : <>
            <button type="button" disabled={!canBuy(g)} onClick={() => setG(buy(g))} className="rounded-xl bg-primary py-3 font-bold text-primary-foreground disabled:opacity-30">Kup</button>
            <button type="button" disabled={!canBuild(g)} onClick={() => setG(build(g))} className="rounded-xl bg-accent py-3 font-bold text-accent-foreground disabled:opacity-30">Buduj</button>
            <button type="button" onClick={() => setG(endTurn(g))} className="rounded-xl bg-gold py-3 font-black text-background">Dalej ➜</button>
          </>}
        </div></>}
      <div className="flex justify-between text-xs"><Link to="/" className="text-foreground/60 underline">← Bank</Link><button type="button" onClick={() => { if (confirm("Nowa gra?")) { localStorage.removeItem(KEY); setG(null); } }} className="text-foreground/60 underline">Nowa gra</button></div>
    </section>
  </main>;
}
