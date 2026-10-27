export type Player = { id: string; name: string; balance: number };
export type Entry = { id: string; kind: 'op' | 'start' | 'transfer'; changes: { id: string; amount: number }[]; label: string; amount: number; time: number };
export type GameMode = 'central' | 'kiosk' | 'free';
export type Settings = { mode: GameMode; dice: boolean; leaderId: string | null };
export type Roll = { id: string; a: number; b: number; by: string; time: number };
export type BankState = { players: Player[]; history: Entry[]; settings?: Settings; roll?: Roll | null };
export type RoomView = { code: string; role: 'host' | 'player'; playerId: string | null; state: BankState; version: number; settings: Settings; roll: Roll | null };
export type Action = { type: 'add' | 'remove' | 'op' | 'start' | 'transfer' | 'undo' | 'reset' | 'settings' | 'roll'; playerId?: string | undefined; targetId?: string | undefined; amount?: number | undefined; name?: string | undefined; entryId?: string | undefined; settings?: Partial<Settings> | undefined };
export const START_BONUS = 250;
export const defaultSettings = (): Settings => ({ mode: 'central', dice: false, leaderId: null });
export const getSettings = (s: BankState): Settings => ({ ...defaultSettings(), ...s.settings });
export const emptyBank = (): BankState => ({ players: [], history: [] });
export const fmt = (n: number) => `${n > 0 ? '+' : ''}${n.toLocaleString('pl-PL')} €`;
export function requireHost(role: string) { if (role !== 'host') throw new Error('Tylko host może zmieniać salda.'); }
export const isLeader = (s: BankState, playerId: string | null) => { const st = getSettings(s); return st.mode === 'kiosk' && !!playerId && st.leaderId === playerId; };
/** Whether a connected phone (playerId) may perform an action. The host may do everything. */
export function canPlayerAct(s: BankState, playerId: string | null, a: Action): boolean {
  if (!playerId) return false;
  const st = getSettings(s);
  if (a.type === 'roll') return st.dice && (st.mode === 'free' || isLeader(s, playerId));
  if (isLeader(s, playerId)) return ['op', 'start', 'transfer', 'undo'].includes(a.type);
  if (st.mode === 'free') return (a.type === 'transfer' || a.type === 'op') && a.playerId === playerId;
  return false;
}
export function canHostRoll(s: BankState) { const st = getSettings(s); return st.dice && st.mode !== 'free'; }
const die = () => { const b = new Uint32Array(1); crypto.getRandomValues(b); return (b[0]! % 6) + 1; };
export function applyAction(state: BankState, action: Action): BankState {
  if (action.type === 'settings') return { ...state, settings: { ...getSettings(state), ...action.settings } };
  if (action.type === 'roll') {
    const by = state.players.find(p => p.id === action.playerId)?.name ?? 'Tablet';
    return { ...state, roll: { id: crypto.randomUUID(), a: die(), b: die(), by, time: Date.now() } };
  }
  if (action.type === 'reset') return { ...state, players: state.players.map(p => ({ ...p, balance: 0 })), history: [] };
  if (action.type === 'add') {
    const name = action.name?.trim();
    if (!name) throw new Error('Wpisz imię gracza.');
    return { ...state, players: [...state.players, { id: crypto.randomUUID(), name, balance: 0 }] };
  }
  if (action.type === 'remove') return { ...state, players: state.players.filter(p => p.id !== action.playerId) };
  if (action.type === 'undo') {
    const entry = state.history.find(h => h.id === action.entryId);
    if (!entry) throw new Error('Operacja została już cofnięta.');
    return { ...state, players: state.players.map(p => ({ ...p, balance: p.balance - (entry.changes.find(c => c.id === p.id)?.amount ?? 0) })), history: state.history.filter(h => h.id !== entry.id) };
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
  return { ...state, players: state.players.map(p => ({ ...p, balance: p.balance + (changes.find(c => c.id === p.id)?.amount ?? 0) })), history: [entry, ...state.history].slice(0, 300) };
}
