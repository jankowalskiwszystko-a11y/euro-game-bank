import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState, type CSSProperties } from "react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Bank – Biznes po Europejsku" },
      { name: "description", content: "Bank do gry Biznes po Europejsku: długi, spłaty, przelewy i premia za START." },
      { property: "og:title", content: "Bank – Biznes po Europejsku" },
      { property: "og:description", content: "Długi, spłaty, przelewy między graczami i premia za START." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Bank,
});

type Player = { id: string; name: string; balance: number };
type Entry = { id: string; kind: "op" | "start" | "transfer"; changes: { id: string; amount: number }[]; label: string; amount: number; time: number };
type State = { players: Player[]; history: Entry[] };
type Fx = { key: number; text: string; good: boolean };

const KEY = "biznes-bank-v1";
const QUICK = [10, 50, 100, 150, 200, 250, 300, 500];
const START_BONUS = 250;
const uid = () => Math.random().toString(36).slice(2, 10);
const fmt = (n: number) => `${n > 0 ? "+" : ""}${n.toLocaleString("pl-PL")} €`;

function migrate(s: any): State {
  return {
    players: s.players ?? [],
    history: (s.history ?? []).map((h: any) =>
      h.changes ? h : { id: h.id, kind: "op", changes: [{ id: h.playerId, amount: h.amount }], label: h.name, amount: h.amount, time: h.time },
    ),
  };
}

function useCountUp(target: number) {
  const [v, setV] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / 600);
      const e = 1 - Math.pow(1 - k, 3);
      setV(Math.round(a + (target - a) * e));
      if (k < 1) raf = requestAnimationFrame(tick);
      else from.current = target;
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); from.current = target; };
  }, [target]);
  return v;
}

function Stars({ size = 220, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="-110 -110 220 220" className={className} aria-hidden>
      {Array.from({ length: 12 }).map((_, i) => {
        const a = (i / 12) * Math.PI * 2;
        return (
          <polygon
            key={i}
            transform={`translate(${Math.sin(a) * 85} ${-Math.cos(a) * 85}) scale(9)`}
            points="0,-1 0.235,-0.324 0.951,-0.309 0.38,0.124 0.588,0.809 0,0.4 -0.588,0.809 -0.38,0.124 -0.951,-0.309 -0.235,-0.324"
            fill="var(--gold)"
          />
        );
      })}
    </svg>
  );
}

function CoinBurst({ k }: { k: number }) {
  return (
    <div key={k} className="pointer-events-none absolute left-1/2 top-1/2">
      {Array.from({ length: 14 }).map((_, i) => {
        const a = (i / 14) * Math.PI * 2;
        const r = 80 + (i % 3) * 30;
        return (
          <span
            key={i}
            className="animate-coin absolute flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-xs font-black text-eu-deep"
            style={{ background: "var(--gradient-gold)", boxShadow: "var(--shadow-gold)", "--dx": `${Math.cos(a) * r}px`, "--dy": `${Math.sin(a) * r}px` } as CSSProperties}
          >€</span>
        );
      })}
    </div>
  );
}

function PlayerCard({ p, selected, target, fx, onClick, onRemove }: { p: Player; selected: boolean; target: boolean; fx: Fx | undefined; onClick: () => void; onRemove: () => void }) {
  const shown = useCountUp(p.balance);
  const debt = p.balance < 0;
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!fx || !wrap.current) return;
    wrap.current.animate(
      fx.good
        ? [{ transform: "scale(1)" }, { transform: "scale(1.08)" }, { transform: "scale(1)" }]
        : [{ transform: "translateX(0)" }, { transform: "translateX(-7px) rotate(-1deg)" }, { transform: "translateX(7px) rotate(1deg)" }, { transform: "translateX(-5px)" }, { transform: "translateX(0)" }],
      { duration: 480, easing: "ease-out" },
    );
  }, [fx?.key]);
  return (
    <button
      onClick={onClick}
      className={`group relative overflow-visible rounded-2xl border p-4 text-left backdrop-blur-md transition-all duration-300 ${
        selected ? "border-gold animate-glow -translate-y-1" : target ? "border-success ring-2 ring-success" : "border-foreground/15 hover:-translate-y-0.5"
      }`}
      style={{ background: "var(--gradient-card)", boxShadow: "var(--shadow-deep)" }}
    >
      <span
        onClick={(e) => { e.stopPropagation(); onRemove(); }}
        className="absolute right-2 top-1 text-lg text-foreground/40 opacity-0 transition group-hover:opacity-100 hover:text-destructive"
        aria-label="Usuń gracza"
      >×</span>
      <div ref={wrap}>
      <div className="flex items-center gap-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-full text-sm font-black text-eu-deep" style={{ background: "var(--gradient-gold)" }}>
          {p.name.slice(0, 1).toUpperCase()}
        </span>
        <span className="truncate pr-4 font-bold">{p.name}</span>
      </div>
      <div className={`mt-3 text-3xl font-black tabular-nums tracking-tight ${debt ? "text-destructive" : p.balance > 0 ? "text-success" : "text-foreground/70"}`}>
        {fmt(shown)}
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-foreground/10">
        <div className={`h-full rounded-full transition-all duration-700 ${debt ? "bg-destructive" : "bg-success"}`} style={{ width: `${Math.min(100, Math.abs(p.balance) / 30)}%` }} />
      </div>
      <div className="mt-1 text-xs text-foreground/60">{debt ? "dług w banku" : p.balance > 0 ? "na plusie" : "czysto"}</div>
      </div>
      {fx && (
        <span key={`f${fx.key}`} className={`animate-float-up pointer-events-none absolute left-1/2 top-2 z-20 whitespace-nowrap text-2xl font-black ${fx.good ? "text-success" : "text-destructive"}`} style={{ textShadow: "0 2px 10px oklch(0 0 0 / 60%)" }}>
          {fx.text}
        </span>
      )}
      {fx && fx.good && fx.text.includes(String(START_BONUS)) && <CoinBurst key={`c${fx.key}`} k={fx.key} />}
    </button>
  );
}

function Bank() {
  const [state, setState] = useState<State>({ players: [], history: [] });
  const [loaded, setLoaded] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [mode, setMode] = useState<"bank" | "transfer">("bank");
  const [target, setTarget] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [newName, setNewName] = useState("");
  const [fx, setFx] = useState<Record<string, Fx>>({});

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setState(migrate(JSON.parse(raw)));
      else setState({ players: [], history: [] });
    } catch {}
    setLoaded(true);
  }, []);
  useEffect(() => { if (loaded) localStorage.setItem(KEY, JSON.stringify(state)); }, [state, loaded]);

  const sel = state.players.find((p) => p.id === selected) ?? null;
  const tgt = state.players.find((p) => p.id === target) ?? null;
  const value = Math.abs(parseInt(amount, 10) || 0);

  const fire = (changes: { id: string; amount: number }[]) => {
    const k = Date.now();
    setFx((f) => { const n = { ...f }; changes.forEach((c, i) => (n[c.id] = { key: k + i, text: fmt(c.amount), good: c.amount > 0 })); return n; });
  };

  const commit = (kind: Entry["kind"], changes: { id: string; amount: number }[], label: string, amt: number) => {
    setState((s) => ({
      players: s.players.map((p) => { const c = changes.find((x) => x.id === p.id); return c ? { ...p, balance: p.balance + c.amount } : p; }),
      history: [{ id: uid(), kind, changes, label, amount: amt, time: Date.now() }, ...s.history].slice(0, 300),
    }));
    fire(changes);
  };

  const apply = (sign: 1 | -1) => {
    if (!sel || !value) return;
    commit("op", [{ id: sel.id, amount: sign * value }], sel.name, sign * value);
    setAmount("");
  };
  const passStart = () => {
    if (!sel) return;
    commit("start", [{ id: sel.id, amount: START_BONUS }], `${sel.name} · START`, START_BONUS);
  };
  const transfer = () => {
    if (!sel || !tgt || !value || sel.id === tgt.id) return;
    commit("transfer", [{ id: sel.id, amount: -value }, { id: tgt.id, amount: value }], `${sel.name} → ${tgt.name}`, value);
    setAmount("");
  };
  const undo = (e: Entry) =>
    setState((s) => ({
      players: s.players.map((p) => { const c = e.changes.find((x) => x.id === p.id); return c ? { ...p, balance: p.balance - c.amount } : p; }),
      history: s.history.filter((h) => h.id !== e.id),
    }));
  const addPlayer = () => {
    const n = newName.trim();
    if (!n) return;
    setState((s) => ({ ...s, players: [...s.players, { id: uid(), name: n, balance: 0 }] }));
    setNewName("");
  };
  const removePlayer = (id: string) => {
    if (!confirm("Usunąć gracza?")) return;
    setState((s) => ({ ...s, players: s.players.filter((p) => p.id !== id) }));
    if (selected === id) setSelected(null);
    if (target === id) setTarget(null);
  };
  const resetGame = () => {
    if (!confirm("Nowa gra? Wszystkie salda zostaną wyzerowane.")) return;
    setState((s) => ({ players: s.players.map((p) => ({ ...p, balance: 0 })), history: [] }));
  };

  const clickPlayer = (id: string) => {
    if (mode === "transfer" && selected && id !== selected) setTarget(id);
    else { setSelected(id); if (target === id) setTarget(null); }
  };

  const totalDebt = state.players.reduce((a, p) => a + Math.min(0, p.balance), 0);

  return (
    <main className="relative min-h-screen overflow-hidden text-foreground" style={{ background: "var(--gradient-sky)" }}>
      {/* background */}
      <div className="pointer-events-none absolute inset-0">
        <Stars size={900} className="animate-spin-slow absolute left-1/2 top-[-260px] -ml-[450px] opacity-[0.07]" />
        {Array.from({ length: 40 }).map((_, i) => (
          <span key={i} className="animate-twinkle absolute h-1 w-1 rounded-full bg-gold"
            style={{ left: `${(i * 37) % 100}%`, top: `${(i * 53) % 100}%`, animationDelay: `${(i % 7) * 0.4}s` }} />
        ))}
      </div>

      <div className="relative mx-auto max-w-2xl space-y-6 px-4 py-8">
        <header className="relative flex flex-col items-center text-center">
          <div className="relative flex h-32 w-32 items-center justify-center">
            <Stars size={128} className="animate-spin-slow absolute inset-0" />
            <span className="text-4xl font-black text-gold" style={{ textShadow: "var(--shadow-gold)" }}>€</span>
          </div>
          <h1 className="shimmer-gold mt-2 text-4xl font-black uppercase tracking-tight sm:text-5xl">Bank Europejski</h1>
          <p className="mt-1 text-sm text-foreground/70">Biznes po Europejsku · łączny dług: <b className="text-destructive">{fmt(totalDebt)}</b></p>
        </header>

        {state.players.length === 0 && (
          <p className="rounded-2xl border border-foreground/15 bg-foreground/5 px-4 py-6 text-center text-sm text-foreground/60 backdrop-blur-md">
            Brak graczy — wpisz imię poniżej i kliknij „Dodaj”.
          </p>
        )}
        <section className="grid grid-cols-2 gap-4">
          {state.players.map((p) => (
            <PlayerCard key={p.id} p={p} selected={selected === p.id} target={mode === "transfer" && target === p.id} fx={fx[p.id]} onClick={() => clickPlayer(p.id)} onRemove={() => removePlayer(p.id)} />
          ))}
        </section>

        <div className="flex gap-2">
          <input value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addPlayer()}
            placeholder="Imię nowego gracza"
            className="flex-1 rounded-xl border border-foreground/15 bg-foreground/10 px-4 py-2 text-foreground placeholder:text-foreground/40 outline-none focus:border-gold" />
          <button onClick={addPlayer} className="rounded-xl px-5 font-bold text-eu-deep transition active:scale-95" style={{ background: "var(--gradient-gold)" }}>Dodaj</button>
        </div>

        {/* START */}
        <button onClick={passStart} disabled={!sel}
          className="group relative w-full overflow-hidden rounded-2xl p-5 text-left font-black text-eu-deep transition hover:scale-[1.01] active:scale-[0.98] disabled:opacity-40 disabled:hover:scale-100"
          style={{ background: "var(--gradient-gold)", boxShadow: "var(--shadow-gold)" }}>
          <div className="flex items-center gap-4">
            <span className="text-4xl transition-transform duration-500 group-hover:translate-x-2">➜</span>
            <div>
              <div className="text-2xl uppercase">Przejście przez START</div>
              <div className="text-sm font-semibold opacity-80">{sel ? `${sel.name} dostaje +${START_BONUS} €` : "Najpierw wybierz gracza"}</div>
            </div>
            <span className="ml-auto text-3xl">+{START_BONUS}€</span>
          </div>
        </button>

        <section className="animate-slide-in space-y-4 rounded-3xl border border-foreground/15 p-5 backdrop-blur-md" style={{ background: "var(--gradient-card)", boxShadow: "var(--shadow-deep)" }}>
          <div className="grid grid-cols-2 rounded-xl bg-foreground/10 p-1 text-sm font-bold">
            {(["bank", "transfer"] as const).map((m) => (
              <button key={m} onClick={() => { setMode(m); setTarget(null); }}
                className={`rounded-lg py-2 transition ${mode === m ? "text-eu-deep" : "text-foreground/70"}`}
                style={mode === m ? { background: "var(--gradient-gold)" } : undefined}>
                {m === "bank" ? "🏦 Bank" : "💸 Przelew"}
              </button>
            ))}
          </div>

          <div className="text-center font-bold">
            {mode === "bank"
              ? sel ? <>Operacja: <span className="text-gold">{sel.name}</span></> : "Wybierz gracza"
              : !sel ? "Kliknij gracza, który płaci"
              : !tgt ? <><span className="text-gold">{sel.name}</span> → kliknij odbiorcę</>
              : <><span className="text-gold">{sel.name}</span> → <span className="text-success">{tgt.name}</span></>}
          </div>

          <input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} placeholder="0 €"
            className="w-full rounded-2xl border-2 border-foreground/15 bg-eu-deep/60 px-3 py-4 text-center text-4xl font-black tabular-nums text-gold outline-none placeholder:text-foreground/25 focus:border-gold" />
          <div className="grid grid-cols-4 gap-2">
            {QUICK.map((q) => (
              <button key={q} onClick={() => setAmount(String(value + q))}
                className="rounded-xl border border-foreground/15 bg-foreground/10 py-2 font-bold transition hover:border-gold hover:text-gold active:scale-90">
                +{q}
              </button>
            ))}
          </div>
          <button onClick={() => setAmount("")} className="w-full text-sm text-foreground/50 hover:text-foreground">Wyczyść kwotę</button>

          {mode === "bank" ? (
            <div className="grid grid-cols-2 gap-3">
              <button disabled={!sel || !value} onClick={() => apply(-1)} className="rounded-2xl bg-destructive py-4 text-lg font-black text-destructive-foreground transition active:scale-95 disabled:opacity-30">− Pożycza</button>
              <button disabled={!sel || !value} onClick={() => apply(1)} className="rounded-2xl bg-success py-4 text-lg font-black text-destructive-foreground transition active:scale-95 disabled:opacity-30">+ Spłaca</button>
            </div>
          ) : (
            <button disabled={!sel || !tgt || !value} onClick={transfer}
              className="w-full rounded-2xl py-4 text-lg font-black text-eu-deep transition active:scale-95 disabled:opacity-30" style={{ background: "var(--gradient-gold)" }}>
              Przelej {value ? `${value} €` : ""}
            </button>
          )}
        </section>

        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-black uppercase tracking-wide">Historia</h2>
            <button onClick={resetGame} className="text-sm text-foreground/60 underline hover:text-destructive">Nowa gra</button>
          </div>
          {state.history.length === 0 && <p className="text-sm text-foreground/50">Brak operacji.</p>}
          <ul className="space-y-2">
            {state.history.map((h) => (
              <li key={h.id} className="animate-slide-in flex items-center justify-between rounded-xl border border-foreground/10 bg-foreground/5 px-3 py-2 text-sm">
                <span className="flex items-center gap-2">
                  <span>{h.kind === "start" ? "🏁" : h.kind === "transfer" ? "💸" : "🏦"}</span>
                  <span className="text-foreground/50">{new Date(h.time).toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" })}</span>
                  <b>{h.label}</b>
                </span>
                <span className="flex items-center gap-3">
                  <b className={h.kind === "transfer" ? "text-gold" : h.amount < 0 ? "text-destructive" : "text-success"}>
                    {h.kind === "transfer" ? `${h.amount.toLocaleString("pl-PL")} €` : fmt(h.amount)}
                  </b>
                  <button onClick={() => undo(h)} className="text-xs text-foreground/50 underline hover:text-foreground">cofnij</button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}
