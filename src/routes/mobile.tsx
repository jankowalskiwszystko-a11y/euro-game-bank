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
  return <div className={`mobile-die grid h-[min(9dvh,48px)] w-[min(9dvh,48px)] grid-cols-3 grid-rows-3 gap-0.5 rounded-xl p-1.5 transition-transform ${spin ? "animate-dice" : ""}`}>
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
  const startGame = () => {
    setG(newGame([...(me.trim() ? [me.trim()] : []), ...others.split(",").map(s => s.trim()).filter(Boolean)], bots));
    // Fullscreen and orientation lock are browser-controlled and require a user gesture.
    const root = document.documentElement as HTMLElement & { requestFullscreen?: () => Promise<void> };
    if (!document.fullscreenElement && root.requestFullscreen) {
      void root.requestFullscreen().then(() => {
        const orientation = screen.orientation as ScreenOrientation & { lock?: (orientation: string) => Promise<void> };
        return orientation.lock?.("landscape").catch(() => undefined);
      }).catch(() => undefined);
    } else {
      const orientation = screen.orientation as ScreenOrientation & { lock?: (orientation: string) => Promise<void> };
      void orientation.lock?.("landscape").catch(() => undefined);
    }
  };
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
    return <main className="mobile-setup-shell flex h-dvh items-center justify-center overflow-hidden p-4">
      <div className="mobile-setup-card grid w-full max-w-3xl gap-4 rounded-3xl p-5 backdrop-blur-xl landscape:grid-cols-2">
        <div className="flex flex-col justify-center gap-2">
          <h1 className="mobile-setup-title text-4xl font-black text-gold animate-in fade-in slide-in-from-left">Biznes po Europejsku</h1>
          <p className="text-sm text-foreground/70">Graj z botami lub ze znajomymi na jednym telefonie. Obróć telefon poziomo 🔄</p>
          <Link to="/" className="text-sm text-foreground/60 underline">← Bank</Link>
        </div>
        <div className="space-y-3">
          <label className="block text-xs font-bold text-foreground/70">Twoje imię<input value={me} onChange={e => setMe(e.target.value)} className="mobile-setup-input mt-1 w-full rounded-xl p-2.5 text-base" /></label>
          <label className="block text-xs font-bold text-foreground/70">Inni gracze (po przecinku, opcjonalnie)<input value={others} onChange={e => setOthers(e.target.value)} placeholder="np. Kasia" className="mobile-setup-input mt-1 w-full rounded-xl p-2.5 text-base" /></label>
          <div><div className="text-xs font-bold text-foreground/70">Boty</div>
            <div className="mt-1 grid grid-cols-4 gap-2">{[0, 1, 2, 3].map(n => <button key={n} type="button" aria-pressed={bots === n} onClick={() => setBots(n)} className={`mobile-setup-option rounded-xl border py-2 font-black transition active:scale-95 ${bots === n ? "border-gold bg-gold text-background" : "border-foreground/20"}`}>{n === 0 ? "0" : `🤖 ${n}`}</button>)}</div></div>
          <button type="button" disabled={total < 2 || total > 6} onClick={startGame} className="mobile-setup-start w-full rounded-xl bg-gold py-3 text-lg font-black text-background transition active:translate-y-1 disabled:opacity-30">Zagraj ({total} graczy)</button>
        </div>
      </div>
    </main>;
  }

  const p = g.players[g.current]!;
  const here = FIELDS[p.pos - 1]!;
  const botTurn = isBotTurn(g);
  const owner = g.props[p.pos] && g.players.find(x => x.id === g.props[p.pos]!.owner);
  const busy = spin || moving || botTurn;
  return <main className="egb-game relative flex h-dvh overflow-hidden">
    <div className="egb-topbar">
      <Link to="/" className="egb-brand"><span className="egb-brand-mark">€</span><span><b>EURO</b><small>BUSINESS LEAGUE</small></span></Link>
      <div className="egb-match-meta"><span className="egb-live-dot"/> ROZGRYWKA NA ŻYWO <i>•</i> RUNDA {g.log.length}</div>
      <button type="button" className="egb-icon-button" title="Nowa gra" onClick={() => { if (confirm("Zacząć nową grę?")) { localStorage.removeItem(KEY); localStorage.removeItem(LEGACY_KEY); setG(null); setDisp({}); } }}>↻</button>
    </div>
    <div className="egb-layout">
      <section className="egb-table-area">
        <div className="egb-table-glow"/>
        <div className="egb-board-wrap">
          <div className="egb-board">
            <div className="egb-board-center egb-city-scene">
              <div className="egb-city-skyline" aria-hidden="true">
                <div className="egb-city-road egb-city-road-one"/><div className="egb-city-road egb-city-road-two"/>
                <div className="egb-city-park park-a"/><div className="egb-city-park park-b"/>
                {Array.from({length:18},(_,i)=><div key={i} className={`egb-city-building building-${i%9}`} style={{"--b-i":i} as React.CSSProperties}><span/><i/><b/></div>)}
                <div className="egb-city-plaza"><span>€</span></div>
                <div className="egb-city-label">EUROPEAN CITY</div>
              </div>
              <div className="egb-city-hud">
                <div className="egb-center-kicker">EUROPEAN PROPERTY TRADING</div>
                <div className="egb-center-title">BIZNES <em>po Europejsku</em></div>
                <div className="egb-center-dice"><Die v={g.dice[0]} spin={spin}/><Die v={g.dice[1]} spin={spin}/></div>
                <div className="egb-center-status">{g.phase === "over" ? "ROZGRYWKA ZAKOŃCZONA" : botTurn ? "PRZECIWNIK ANALIZUJE RYNEK…" : g.phase === "roll" ? "TWÓJ RUCH · RZUĆ KOŚĆMI" : "DECYZJA INWESTYCYJNA"}</div>
                {flash && <div key={flash} className="egb-toast">{flash}</div>}
              </div>
            </div>
            {FIELDS.map((f, i) => { const n=i+1,[r,c]=cell(n),pr=g.props[n],ow=pr&&g.players.find(x=>x.id===pr.owner),at=g.players.filter(x=>!x.out&&(disp[x.id]??x.pos)===n);
              const special=f.kind!=="city";
              return <div key={n} style={{gridRow:r,gridColumn:c,"--tile-accent":f.kind==="city"?(HEX[f.color]??"#d4aa58"):"#d0a958"} as React.CSSProperties} className={`egb-tile ${special?"egb-tile-special":"egb-tile-city"} ${p.pos===n?"egb-tile-active":""}`}>
                <div className="egb-tile-band"/>
                <div className="egb-tile-number">{String(n).padStart(2,"0")}</div>
                {special ? <div className="egb-tile-icon">{ICON[f.kind]??"✦"}</div> : <div className="egb-tile-cityname">{f.name}</div>}
                {f.kind==="city" && <div className="egb-tile-price">{f.price} €</div>}
                {pr && <div className="egb-tile-owner" style={{background:ow?.color??"#fff"}}/>}
                {pr && <div className="egb-tile-buildings">{pr.level===5?"▰":pr.level>0?"▪".repeat(pr.level):""}</div>}
                {at.length>0 && <div className="egb-tile-pawns">{at.map(x=><span key={x.id} style={{background:x.color}} title={x.name}>{x.bot?"◆":"●"}</span>)}</div>}
              </div>;
            })}
          </div>
        </div>
        <div className="egb-table-caption"><span>✦</span> ZARZĄDZAJ IMPERIUM. PRZEJMIJ EUROPĘ. <span>✦</span></div>
      </section>
      <aside className="egb-sidebar">
        <div className="egb-sidebar-head"><div><span className="egb-eyebrow">PRIVATE CAPITAL</span><h2>Centrum dowodzenia</h2></div><span className="egb-round-pill">TURA {g.players.filter(x=>!x.out).length}</span></div>
        <div className="egb-player-grid">{g.players.map((x,i)=><div key={x.id} className={`egb-player ${x.id===p.id?"is-current":""} ${x.out?"is-out":""}`}>
          <div className="egb-player-top"><span className="egb-player-avatar" style={{"--player-color":x.color} as React.CSSProperties}>{x.bot?"♟":"♙"}</span><span className="egb-player-name">{x.bot?"BOT · ":""}{x.name}</span>{x.id===p.id&&<b className="egb-you">AKTYWNY</b>}</div>
          <strong>{x.money.toLocaleString("pl-PL")} <small>€</small></strong>
          <div className="egb-player-foot"><span>{Object.values(g.props).filter(pr=>pr.owner===x.id).length} nieruchomości</span><span>#{i+1}</span></div>
        </div>)}</div>
        <div className="egb-turn-card"><div className="egb-turn-label"><span className="egb-live-dot"/>{botTurn?"RUCH KOMPUTERA":"TWOJA KOLEJ"}</div><div className="egb-turn-player"><span style={{background:p.color}}/>{p.name}</div>{g.extraTurn&&<div className="egb-bonus">✦ DUBLET · DODATKOWY RZUT</div>}</div>
        {g.phase==="over" ? <div className="egb-winner">🏆 <span>ZWYCIĘZCA</span><b>{g.players.find(x=>x.id===g.winner)?.name}</b></div> : <div className="egb-action-card">
          <div className="egb-action-heading"><span>NASTĘPNY RUCH</span><span>01 / 03</span></div>
          {g.phase==="roll" ? <><div className="egb-action-title">Rzuć kośćmi</div><p>Los zdecyduje, gdzie dziś poprowadzisz swoje inwestycje.</p><button type="button" disabled={busy} onClick={doRoll} className="egb-main-button"><span>⚄</span> RZUĆ KOŚĆMI <i>→</i></button></> :
          <><div className="egb-action-title">{here.name}</div><p>{here.kind==="city"?owner?owner.id===p.id?"Twoja nieruchomość. Rozwijaj ją i zwiększaj przychody.":`Należy do ${owner.name}. Czynsz: ${rentOf(g,p.pos)} €.`:`Dostępna do kupienia za ${here.price} €.`:g.log[0]}</p><div className="egb-action-buttons">
            <button type="button" disabled={busy||!canBuy(g)} onClick={()=>setG(buy(g))}>＋ KUP</button>
            <button type="button" disabled={busy||!canBuild(g)} onClick={()=>setG(build(g))}>⌂ BUDUJ</button>
            <button type="button" disabled={busy} onClick={()=>setG(endTurn(g))}>DALEJ →</button>
          </div></>}
        </div>}
        <div className="egb-property-card"><div className="egb-card-top"><span>AKTUALNA LOKALIZACJA</span><span>#{p.pos.toString().padStart(2,"0")}</span></div><b>{here.name}</b>{here.kind==="city"?<div className="egb-rent-row"><span>Zakup <strong>{here.price} €</strong></span><span>Czynsz <strong>{here.rent[g.props[p.pos]?.level??0]} €</strong></span><span>Budowa <strong>{here.house} €</strong></span></div>:<p>{g.log[0]}</p>}</div>
        <div className="egb-log"><div className="egb-log-head"><span>HISTORIA RYNKU</span><span>{g.log.length} WPISÓW</span></div>{g.log.slice(0,3).map((entry,i)=><p key={i} className={i===0?"is-new":""}>{entry}</p>)}</div>
        <div className="egb-footer"><Link to="/">← BANK</Link><span>EURO GAME BANK · 2026</span></div>
      </aside>
    </div>
  </main>;
}
