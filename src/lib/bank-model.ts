export type Player = { id: string; name: string; balance: number };
export type Entry = { id: string; kind: 'op' | 'start' | 'transfer'; changes: { id: string; amount: number }[]; label: string; amount: number; time: number };
export type BankState = { players: Player[]; history: Entry[] };
export type RoomView = { code: string; role: 'host' | 'player'; playerId: string | null; state: BankState; version: number };
export type Action = { type: 'add' | 'remove' | 'op' | 'start' | 'transfer' | 'undo' | 'reset'; playerId?: string; targetId?: string; amount?: number; name?: string; entryId?: string };
export const START_BONUS = 250;
export const emptyBank = (): BankState => ({ players: [], history: [] });
export const fmt = (n: number) => `${n > 0 ? '+' : ''}${n.toLocaleString('pl-PL')} €`;
export function requireHost(role: string) { if (role !== 'host') throw new Error('Tylko host może zmieniać salda.'); }
export function applyAction(state: BankState, action: Action): BankState {
  if (action.type === 'reset') return { players: state.players.map(p => ({ ...p, balance: 0 })), history: [] };
  if (action.type === 'add') {
    const name = action.name?.trim();
    if (!name) throw new Error('Wpisz imię gracza.');
    return { ...state, players: [...state.players, { id: crypto.randomUUID(), name, balance: 0 }] };
  }
  if (action.type === 'remove') return { ...state, players: state.players.filter(p => p.id !== action.playerId) };
  if (action.type === 'undo') {
    const entry = state.history.find(h => h.id === action.entryId);
    if (!entry) throw new Error('Operacja została już cofnięta.');
    return { players: state.players.map(p => ({ ...p, balance: p.balance - (entry.changes.find(c => c.id === p.id)?.amount ?? 0) })), history: state.history.filter(h => h.id !== entry.id) };
  }
  const player = state.players.find(p => p.id === action.playerId);
  if (!player) throw new Error('Wybierz gracza.');
  const amount = action.type === 'start' ? START_BONUS : action.amount ?? 0;
  if (!Number.isSafeInteger(amount) || amount === 0) throw new Error('Podaj pełną kwotę w €.');
  let changes = [{ id: player.id, amount }];
  let label = action.type === 'start' ? `${player.name} · START` : player.name;
  if (action.type === 'transfer') {
    const target = state.players.find(p => p.id === action.targetId);
    if (!target || target.id === player.id || amount < 0) throw new Error('Wybierz innego odbiorcę.');
    changes = [{ id: player.id, amount: -amount }, { id: target.id, amount }];
    label = `${player.name} → ${target.name}`;
  }
  const entry: Entry = { id: crypto.randomUUID(), kind: action.type === 'start' ? 'start' : action.type === 'transfer' ? 'transfer' : 'op', changes, label, amount, time: Date.now() };
  return { players: state.players.map(p => ({ ...p, balance: p.balance + (changes.find(c => c.id === p.id)?.amount ?? 0) })), history: [entry, ...state.history].slice(0, 300) };
}