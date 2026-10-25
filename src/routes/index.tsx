import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Bank – Biznes po Europejsku" },
      { name: "description", content: "Prosty bank do gry Biznes po Europejsku: zapisuj długi i spłaty graczy w euro." },
      { property: "og:title", content: "Bank – Biznes po Europejsku" },
      { property: "og:description", content: "Zapisuj długi i spłaty graczy w euro." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Bank,
});

type Player = { id: string; name: string; balance: number };
type Entry = { id: string; playerId: string; name: string; amount: number; time: number };
type State = { players: Player[]; history: Entry[] };

const KEY = "biznes-bank-v1";
const QUICK = [10, 50, 100, 150, 200, 250, 300, 500];
const uid = () => Math.random().toString(36).slice(2, 10);
const fmt = (n: number) => `${n > 0 ? "+" : ""}${n.toLocaleString("pl-PL")} €`;

function Bank() {
  const [state, setState] = useState<State>({ players: [], history: [] });
  const [loaded, setLoaded] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [newName, setNewName] = useState("");

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setState(JSON.parse(raw));
      else
        setState({
          players: [
            { id: uid(), name: "Ja", balance: 0 },
            { id: uid(), name: "Dziewczyna", balance: 0 },
          ],
          history: [],
        });
    } catch {}
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (loaded) localStorage.setItem(KEY, JSON.stringify(state));
  }, [state, loaded]);

  const sel = state.players.find((p) => p.id === selected) ?? null;
  const value = Math.abs(parseInt(amount, 10) || 0);

  const apply = (sign: 1 | -1) => {
    if (!sel || !value) return;
    const delta = sign * value;
    setState((s) => ({
      players: s.players.map((p) => (p.id === sel.id ? { ...p, balance: p.balance + delta } : p)),
      history: [{ id: uid(), playerId: sel.id, name: sel.name, amount: delta, time: Date.now() }, ...s.history].slice(0, 200),
    }));
    setAmount("");
  };

  const undo = (e: Entry) =>
    setState((s) => ({
      players: s.players.map((p) => (p.id === e.playerId ? { ...p, balance: p.balance - e.amount } : p)),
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
  };
  const resetGame = () => {
    if (!confirm("Nowa gra? Wszystkie salda zostaną wyzerowane.")) return;
    setState((s) => ({ players: s.players.map((p) => ({ ...p, balance: 0 })), history: [] }));
  };

  return (
    <main className="min-h-screen bg-background px-4 py-6 text-foreground">
      <div className="mx-auto max-w-xl space-y-5">
        <header className="text-center">
          <div className="text-primary text-sm tracking-[0.4em]">★ ★ ★ ★ ★</div>
          <h1 className="text-3xl font-black uppercase tracking-tight">Bank Europejski</h1>
          <p className="text-sm opacity-80">Kredyty graczy · Biznes po Europejsku</p>
        </header>

        <section className="grid grid-cols-2 gap-3">
          {state.players.map((p) => (
            <button
              key={p.id}
              onClick={() => setSelected(p.id)}
              className={`relative rounded-xl bg-card p-4 text-left text-card-foreground shadow-lg transition ${
                selected === p.id ? "ring-4 ring-primary scale-[1.02]" : "opacity-90"
              }`}
            >
              <span
                onClick={(e) => { e.stopPropagation(); removePlayer(p.id); }}
                className="absolute right-2 top-1 text-muted-foreground text-lg"
                aria-label="Usuń gracza"
              >×</span>
              <div className="font-bold truncate pr-4">{p.name}</div>
              <div className={`text-2xl font-black ${p.balance < 0 ? "text-destructive" : p.balance > 0 ? "text-success" : "text-muted-foreground"}`}>
                {fmt(p.balance)}
              </div>
              <div className="text-xs text-muted-foreground">{p.balance < 0 ? "dług w banku" : "bez długu"}</div>
            </button>
          ))}
        </section>

        <div className="flex gap-2">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addPlayer()}
            placeholder="Imię nowego gracza"
            className="flex-1 rounded-lg bg-card px-3 py-2 text-card-foreground"
          />
          <button onClick={addPlayer} className="rounded-lg bg-primary px-4 font-bold text-primary-foreground">Dodaj</button>
        </div>

        <section className="rounded-2xl bg-card p-4 text-card-foreground shadow-xl space-y-3">
          <div className="font-bold">{sel ? `Operacja: ${sel.name}` : "Wybierz gracza powyżej"}</div>
          <input
            inputMode="numeric"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))}
            placeholder="Kwota €"
            className="w-full rounded-lg border-2 border-border px-3 py-3 text-center text-3xl font-black"
          />
          <div className="grid grid-cols-4 gap-2">
            {QUICK.map((q) => (
              <button key={q} onClick={() => setAmount(String(value + q))} className="rounded-lg bg-secondary py-2 font-semibold">
                +{q}
              </button>
            ))}
          </div>
          <button onClick={() => setAmount("")} className="w-full text-sm text-muted-foreground">Wyczyść kwotę</button>
          <div className="grid grid-cols-2 gap-3">
            <button disabled={!sel || !value} onClick={() => apply(-1)} className="rounded-xl bg-destructive py-4 text-lg font-black text-destructive-foreground disabled:opacity-40">
              − Pożycza
            </button>
            <button disabled={!sel || !value} onClick={() => apply(1)} className="rounded-xl bg-success py-4 text-lg font-black text-destructive-foreground disabled:opacity-40">
              + Spłaca
            </button>
          </div>
        </section>

        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="font-bold">Historia</h2>
            <button onClick={resetGame} className="text-sm underline opacity-80">Nowa gra</button>
          </div>
          {state.history.length === 0 && <p className="text-sm opacity-70">Brak operacji.</p>}
          <ul className="space-y-1">
            {state.history.map((h) => (
              <li key={h.id} className="flex items-center justify-between rounded-lg bg-card/90 px-3 py-2 text-sm text-card-foreground">
                <span>
                  <span className="text-muted-foreground">{new Date(h.time).toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" })}</span>{" "}
                  <b>{h.name}</b>
                </span>
                <span className="flex items-center gap-3">
                  <b className={h.amount < 0 ? "text-destructive" : "text-success"}>{fmt(h.amount)}</b>
                  <button onClick={() => undo(h)} className="text-xs text-muted-foreground underline">cofnij</button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}
