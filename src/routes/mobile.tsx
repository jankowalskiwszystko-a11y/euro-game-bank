import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { FIELDS } from "@/lib/board";
import { newGame, roll, buy, build, endTurn, canBuy, canBuild, rentOf, botStep, isBotTurn, type MGame } from "@/lib/mobile-game";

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
const KEY = "mobile-game-v2";
const LEGACY_KEY = "mobile-game-v1";
function loadSavedGame(): MGame | null {
  try {
    const raw = localStorage.getItem(KEY) ?? localStorage.getItem(LEGACY_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as MGame;
    if (!value || !Array.isArray(value.players) || !value.players.length || !value.props || !['roll', 'decide', 'over'].includes(value.phase)) return null;
    return { ...value, extraTurn: value.extraTurn ?? false, doubles: value.doubles ?? 0 };
  } catch { return null; }
}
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
  return <div className={`grid h-[min(9dvh,48px)] w-[min(9dvh,48px)] grid-cols-3 grid-rows-3 gap-0.5 rounded-xl bg-linear-to-br from-white to-slate-300 p-1.5 shadow-[0_6px_0_#0006,0_10px_20px_#0008] transition-transform ${spin ? "animate-dice" : ""}`}>
    {Array.from({ length: 9 }, (_, i) => <span key={i} className={`rounded-full ${DOTS[v]?.includes(i) ? "bg-slate-900" : ""}`} />)}
  </div>;
}

function MobileGame() {
  const [g, setG] = useState<MGame | null>(null);
  const [me, setMe] = useState("Ja");
  const [others, setOthers] = useState("");
  const [bots, setBots] = useState(1);
  const [spin, setSpin] = useState(false);
  const [disp, setDisp] = useState<Record<string, number>>({});
  const [flash, setFlash] = useState<string | null>(null);
  useEffect(() => { setG(loadSavedGame()); }, []);
  useEffect(() => { if (g) { try { localStorage.setItem(KEY, JSON.stringify(g)); } catch { setFlash("Brak miejsca na zapis gry w pamięci urządzenia."); } } }, [g]);
  // Pawns hop field by field towards their real position.
  useEffect(() => {
    if (!g) return;
    const t = setTimeout(() => setDisp(d => {
      const n = { ...d }; let changed = false;
      for (const x of g.players) { const c = d[x.id] ?? x.pos; if (c !== x.pos) { n[x.id] = (c % 40) + 1; changed = true; } else n[x.id] = c; }
      return changed || Object.keys(d).length !== g.players.length ? n : d;
    }), 170);
    return () => clearTimeout(t);
  }, [g, disp]);
  const moving = !!g && g.players.some(x => (disp[x.id] ?? x.pos) !== x.pos);
  useEffect(() => { if (g?.log[0]) { setFlash(g.log[0]); const t = setTimeout(() => setFlash(null), 1800); return () => clearTimeout(t); } return undefined; }, [g?.log[0]]);
  const doRoll = () => { setSpin(true); setTimeout(() => { setSpin(false); setG(x => x && roll(x)); }, 700); };
  // Bots act on their own with readable pauses.
  useEffect(() => {
    if (!g || !isBotTurn(g) || spin || moving) return;
    const t = setTimeout(() => { if (g.phase === "roll") doRoll(); else setG(x => x && botStep(x)); }, g.phase === "roll" ? 700 : 1000);
    return () => clearTimeout(t);
  }, [g, spin, moving]);

  if (!g) {
    const others_ = others.split(",").map(s => s.trim()).filter(Boolean);
    const total = (me.trim() ? 1 : 0) + others_.length + bots;
    return <main className="flex h-dvh items-center justify-center overflow-hidden p-4">
      <div className="grid w-full max-w-3xl gap-4 rounded-3xl border border-gold/30 bg-card/70 p-5 shadow-2xl backdrop-blur landscape:grid-cols-2">
        <div className="flex flex-col justify-center gap-2">
          <h1 className="text-4xl font-black text-gold animate-in fade-in slide-in-from-left">Mobilna gra</h1>
          <p className="text-sm text-foreground/70">Graj z botami lub ze znajomymi na jednym telefonie. Obróć telefon poziomo 🔄</p>
          <Link to="/" className="text-sm text-foreground/60 underline">← Bank</Link>
        </div>
        <div className="space-y-3">
          <label className="block text-xs font-bold text-foreground/70">Twoje imię<input value={me} onChange={e => setMe(e.target.value)} className="mt-1 w-full rounded-xl border border-foreground/20 bg-foreground/5 p-2.5 text-base" /></label>
          <label className="block text-xs font-bold text-foreground/70">Inni gracze (po przecinku, opcjonalnie)<input value={others} onChange={e => setOthers(e.target.value)} placeholder="np. Kasia" className="mt-1 w-full rounded-xl border border-foreground/20 bg-foreground/5 p-2.5 text-base" /></label>
          <div><div className="text-xs font-bold text-foreground/70">Boty</div>
            <div className="mt-1 grid grid-cols-4 gap-2">{[0, 1, 2, 3].map(n => <button key={n} type="button" aria-pressed={bots === n} onClick={() => setBots(n)} className={`rounded-xl border py-2 font-black transition active:scale-95 ${bots === n ? "border-gold bg-gold text-background" : "border-foreground/20"}`}>{n === 0 ? "0" : `🤖 ${n}`}</button>)}</div></div>
          <button type="button" disabled={total < 2 || total > 6} onClick={() => setG(newGame([...(me.trim() ? [me.trim()] : []), ...others_], bots))} className="w-full rounded-xl bg-gold py-3 text-lg font-black text-background shadow-[0_5px_0_#0005] transition active:translate-y-1 active:shadow-none disabled:opacity-30">Zagraj ({total} graczy)</button>
        </div>
      </div>
    </main>;
  }

  const p = g.players[g.current]!;
  const here = FIELDS[p.pos - 1]!;
  const botTurn = isBotTurn(g);
  const owner = g.props[p.pos] && g.players.find(x => x.id === g.props[p.pos]!.owner);
  const busy = spin || moving || botTurn;
  return <main className="relative flex h-dvh overflow-hidden landscape:flex-row portrait:flex-col">
    <div className="pointer-events-none absolute inset-0 z-50 hidden flex-col items-center justify-center gap-3 bg-background/95 text-center portrait:flex">
      <div className="animate-rotate-hint text-6xl">📱</div><p className="px-8 text-lg font-bold">Obróć telefon poziomo, aby grać na szerokim ekranie</p>
    </div>
    <div className="flex min-h-0 min-w-0 flex-1 items-center justify-center [perspective:1100px]">
      <div className="relative grid aspect-square w-[min(96dvh,62vw)] grid-cols-11 grid-rows-11 gap-[2px] rounded-2xl bg-linear-to-br from-primary/60 to-background p-1 shadow-[0_30px_60px_#000a] [transform:rotateX(28deg)_scale(.96)] [transform-style:preserve-3d]">
        <div className="col-start-2 col-end-11 row-start-2 row-end-11 flex flex-col items-center justify-center rounded-xl bg-[radial-gradient(circle_at_50%_40%,color-mix(in_oklab,var(--color-primary)_45%,transparent),transparent_70%)] text-center">
          <div className="text-[min(6dvh,4vw)] font-black tracking-wider text-gold drop-shadow-[0_3px_0_#0008]">BIZNES</div>
          <div className="text-[min(2.6dvh,1.6vw)] text-foreground/60">po Europejsku</div>
          <div className="mt-3 flex gap-3"><Die v={g.dice[0]} spin={spin} /><Die v={g.dice[1]} spin={spin} /></div>
          {flash && <div key={flash} className="mt-3 max-w-[80%] rounded-full bg-background/80 px-3 py-1 text-[min(2.4dvh,1.5vw)] font-bold shadow-lg animate-in zoom-in fade-in">{flash}</div>}
        </div>
        {FIELDS.map((f, i) => { const n = i + 1, [r, c] = cell(n), pr = g.props[n], ow = pr && g.players.find(x => x.id === pr.owner);
          return <div key={n} style={{ gridRow: r, gridColumn: c, boxShadow: ow ? `inset 0 0 0 2px ${ow.color}, 0 4px 0 #0007` : "0 4px 0 #0007" }} className={`relative flex flex-col items-center justify-end rounded-md bg-card text-slate-900 text-[min(2.3dvh,1.4vw)] leading-none transition ${p.pos === n ? "z-10 -translate-y-1 ring-2 ring-gold" : ""}`}>
            {f.kind === "city" ? <><div className="absolute inset-x-0 top-0 h-[30%] rounded-t-md" style={{ background: HEX[f.color] }} /><span className="w-full overflow-hidden px-px text-center font-bold">{f.name.slice(0, 5)}</span><span className="text-slate-500">{f.price}</span></> : <span className="text-[min(3.4dvh,2.2vw)]">{ICON[f.kind]}</span>}
            {pr && <div className="absolute -top-2 flex gap-px">{pr.level === 5 ? <span className="h-3 w-4 rounded-t-sm bg-destructive shadow-[0_2px_0_#0008] animate-in zoom-in" /> : Array.from({ length: pr.level }, (_, k) => <span key={k} className="h-2 w-2 rounded-t-[3px] bg-accent shadow-[0_2px_0_#0008] animate-in zoom-in" />)}</div>}
          </div>; })}
        {g.players.filter(x => !x.out).map((x, k) => { const [r, c] = cell(disp[x.id] ?? x.pos);
          return <div key={x.id} style={{ gridRow: r, gridColumn: c, transform: `translate(${(k % 3 - 1) * 22}%, ${(Math.floor(k / 3) - .5) * 30 - 30}%)` }} className="pointer-events-none z-20 flex items-center justify-center transition-all duration-150">
            <span className={`h-[46%] w-[46%] rounded-full border-2 border-white/80 shadow-[0_6px_6px_rgba(0,0,0,.6)] ${x.id === p.id ? "animate-bounce" : ""}`} style={{ background: `radial-gradient(circle at 35% 30%, #fffa, ${x.color})` }} />
          </div>; })}
      </div>
    </div>
    <aside className="flex w-[min(40vw,340px)] shrink-0 flex-col gap-2 border-l border-gold/20 bg-card/70 p-2 backdrop-blur">
      <div className="grid grid-cols-2 gap-1.5">
        {g.players.map(x => <div key={x.id} className={`min-w-0 rounded-xl border p-1.5 transition duration-300 ${x.id === p.id ? "scale-[1.03] border-gold bg-gold/15 shadow-[0_0_14px_color-mix(in_oklab,var(--color-gold)_40%,transparent)]" : "border-foreground/10"} ${x.out ? "opacity-30 grayscale" : ""}`}>
          <div className="flex min-w-0 items-center gap-1 text-xs font-bold"><span className="h-3 w-3 shrink-0 rounded-full" style={{ background: x.color }} /><span className="truncate">{x.bot ? "🤖 " : ""}{x.name}</span></div>
          <div key={x.money} className="text-base font-black text-gold animate-in fade-in zoom-in-95">{x.money} €</div>
        </div>)}
      </div>
      {g.phase === "over" ? <div className="flex flex-1 items-center justify-center text-center text-2xl font-black text-gold animate-in zoom-in">🏆 Wygrywa {g.players.find(x => x.id === g.winner)?.name}!</div> : <>
        <div key={p.pos + p.id} className="min-h-0 flex-1 overflow-hidden rounded-2xl border border-foreground/10 bg-background/60 animate-in fade-in slide-in-from-right-4">
          {here.kind === "city" && <div className="h-2" style={{ background: HEX[here.color] }} />}
          <div className="p-2">
            <div className="flex items-center justify-between gap-2"><b className="truncate text-lg">{here.kind === "city" ? "" : `${ICON[here.kind]} `}{here.name}</b>{here.kind === "city" && <span className="shrink-0 font-black text-gold">{here.price} €</span>}</div>
            {here.kind === "city" ? <div className="mt-1 grid grid-cols-3 gap-x-2 text-[11px] text-foreground/70">
              {["Czynsz", "1 dom", "2 domy", "3 domy", "4 domy", "Hotel"].map((l, k) => <span key={l} className={g.props[p.pos]?.level === k ? "font-bold text-gold" : ""}>{l}: {here.rent[k]}</span>)}
              <span className="col-span-3 mt-1">Domek: {here.house} € · {owner ? <>Właściciel: <b style={{ color: owner.color }}>{owner.name}</b> · czynsz {rentOf(g, p.pos)} €</> : "Wolne"}</span>
            </div> : <div className="text-xs text-foreground/60">{g.log[0]}</div>}
          </div>
        </div>
        <div className="text-center text-sm">Tura: <b style={{ color: p.color }}>{botTurn ? "🤖 " : ""}{p.name}</b>{botTurn && <span className="ml-1 animate-pulse text-foreground/60">myśli…</span>}{g.extraTurn && <span className="ml-2 rounded-full bg-gold/15 px-2 py-1 text-xs font-black text-gold">DUBLET · DODATKOWY RZUT</span>}</div>
        {g.phase === "roll" ? <button type="button" disabled={busy} onClick={doRoll} className="rounded-2xl bg-gold py-3 text-lg font-black text-background shadow-[0_5px_0_#0006] transition active:translate-y-1 active:shadow-none disabled:opacity-40">🎲 Rzuć kośćmi</button>
          : <div className="grid grid-cols-3 gap-1.5">
            <button type="button" disabled={busy || !canBuy(g)} onClick={() => setG(buy(g))} className="rounded-2xl bg-primary py-3 font-black text-primary-foreground shadow-[0_5px_0_#0006] transition active:translate-y-1 active:shadow-none disabled:opacity-30">Kup</button>
            <button type="button" disabled={busy || !canBuild(g)} onClick={() => setG(build(g))} className="rounded-2xl bg-accent py-3 font-black text-accent-foreground shadow-[0_5px_0_#0006] transition active:translate-y-1 active:shadow-none disabled:opacity-30">Buduj</button>
            <button type="button" disabled={busy} onClick={() => setG(endTurn(g))} className="rounded-2xl bg-gold py-3 font-black text-background shadow-[0_5px_0_#0006] transition active:translate-y-1 active:shadow-none disabled:opacity-40">Dalej ➜</button>
          </div>}</>}
      <section className="max-h-28 overflow-hidden rounded-xl border border-foreground/10 bg-background/50 p-2">
        <div className="mb-1 flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-foreground/50"><span>Dziennik rozgrywki</span><span>{g.log.length} zdarzeń</span></div>
        <div className="space-y-1">{g.log.slice(0, 4).map((entry, i) => <p key={i} className={`truncate text-xs ${i === 0 ? "font-bold text-gold" : "text-foreground/55"}`}>{entry}</p>)}</div>
      </section>
      <div className="flex justify-between text-xs"><Link to="/" className="text-foreground/60 underline">← Bank</Link><button type="button" onClick={() => { if (confirm("Nowa gra?")) { localStorage.removeItem(KEY); localStorage.removeItem(LEGACY_KEY); setG(null); setDisp({}); } }} className="text-foreground/60 underline">Nowa gra</button></div>
    </aside>
  </main>;
}
