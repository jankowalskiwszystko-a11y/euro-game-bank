import { applyBoard, emptyBoard, moveTo, getBoard, type Board, type BoardOp } from './board';
export type Player = { id: string; name: string; balance: number; out?: boolean | undefined; color?: string | undefined };
/** Pawn colours players can pick (shown on the 3D board). */
export const PAWN_COLORS = ['#e23b3b', '#2f6fe4', '#27a35a', '#f2b81d', '#9b4de0', '#f07a1a', '#1fb5c4', '#e84f9b'] as const;
export type Entry = { id: string; kind: 'op' | 'start' | 'transfer'; changes: { id: string; amount: number }[]; label: string; amount: number; time: number };
export type GameMode = 'central' | 'kiosk' | 'free';
export type Settings = { mode: GameMode; dice: boolean; leaderId: string | null; startBalance: number; bankruptAt: number | null; fields?: boolean };
export type Roll = { id: string; a: number; b: number; by: string; time: number };
/** Turn order: 'setup' = everyone rolls once to decide order; 'play' = normal turns. skip = turns a player still waits. */
export type Turn = { phase: 'setup' | 'play'; order: string[]; current: number; setup: Record<string, number>; skip: Record<string, number>; note: string };
export type BankState = { players: Player[]; history: Entry[]; settings?: Settings; roll?: Roll | null; turn?: Turn | null | undefined; board?: Board | undefined };
export type RoomView = { code: string; role: 'host' | 'player'; playerId: string | null; state: BankState; version: number; settings: Settings; roll: Roll | null };
export type Action = { type: 'add' | 'remove' | 'op' | 'start' | 'transfer' | 'undo' | 'reset' | 'settings' | 'roll' | 'turns' | 'skip' | 'next' | 'endTurns' | 'bankrupt' | 'revive' | 'board' | 'color'; op?: BoardOp | undefined; field?: number | undefined; playerId?: string | undefined; targetId?: string | undefined; amount?: number | undefined; name?: string | undefined; entryId?: string | undefined; settings?: Partial<Settings> | undefined };
export const START_BONUS = 250;
export const defaultSettings = (): Settings => ({ mode: 'central', dice: false, leaderId: null, startBalance: 0, bankruptAt: null, fields: false });
export const getSettings = (s: BankState): Settings => ({ ...defaultSettings(), ...s.settings });
export const emptyBank = (): BankState => ({ players: [], history: [] });
export const fmt = (n: number) => `${n > 0 ? '+' : ''}${n.toLocaleString('pl-PL')} €`;
export const isBankrupt = (s: Settings, p: Player) => s.bankruptAt !== null && p.balance <= s.bankruptAt;
/** Players still in the game. */
export const activePlayers = (s: BankState) => s.players.filter(p => !p.out);
/** Game is over when at least 2 players played and only one (or none) remains. */
export function winner(s: BankState): Player | null { if (s.players.length < 2) return null; const a = activePlayers(s); return a.length === 1 ? a[0]! : null; }
/** Field counting ("Liczenie pól") only works in the 'free' mode. */
export const fieldsOn = (st: Settings) => st.mode === 'free' && !!st.fields;
export function requireHost(role: string) { if (role !== 'host') throw new Error('Tylko host może zmieniać salda.'); }
export const isLeader = (s: BankState, playerId: string | null) => { const st = getSettings(s); return st.mode === 'kiosk' && !!playerId && st.leaderId === playerId; };
/** Player who should roll now (null when turns are off or setup is finished for everyone). */
export function currentRoller(s: BankState): string | null {
  const t = s.turn; if (!t) return null;
  if (t.phase === 'setup') return t.order.find(id => t.setup[id] === undefined) ?? null;
  return t.order[t.current] ?? null;
}
/** Whether a connected phone (playerId) may perform an action. The host may do everything. */
export function canPlayerAct(s: BankState, playerId: string | null, a: Action): boolean {
  if (!playerId) return false;
  const st = getSettings(s);
  if (a.type === 'roll') {
    if (!st.dice) return false;
    if (isLeader(s, playerId)) return true;
    if (st.mode !== 'free') return false;
    return !s.turn || currentRoller(s) === playerId;
  }
  if (a.type === 'board') return fieldsOn(st) && a.op !== 'move' && getBoard(s).landing?.playerId === playerId;
  if (a.type === 'color') return a.playerId === playerId;
  if (isLeader(s, playerId)) return ['op', 'start', 'transfer', 'undo'].includes(a.type);
  if (st.mode === 'free') return (a.type === 'transfer' || a.type === 'op') && a.playerId === playerId;
  return false;
}
export function canHostRoll(s: BankState) { const st = getSettings(s); return st.dice && st.mode !== 'free'; }
const die = () => { const b = new Uint32Array(1); crypto.getRandomValues(b); return (b[0]! % 6) + 1; };
const nameOf = (s: BankState, id: string) => s.players.find(p => p.id === id)?.name ?? '?';
/** Move to the next player, consuming paused turns of anyone waiting. */
export function advance(s: BankState, t: Turn): Turn {
  const skip = { ...t.skip }; const skipped: string[] = [];
  let cur = t.current;
  for (let i = 0; i < t.order.length * 4; i++) {
    cur = (cur + 1) % t.order.length;
    const id = t.order[cur]!;
    if (s.players.find(p => p.id === id)?.out) continue;
    if ((skip[id] ?? 0) > 0) { skip[id]! -= 1; skipped.push(nameOf(s, id)); continue; }
    break;
  }
  return { ...t, current: cur, skip, note: skipped.length ? `Pauzuje: ${skipped.join(', ')}` : '' };
}
export function applyRoll(s: BankState, t: Turn, rollerId: string, sum: number): Turn {
  if (t.phase === 'setup') {
    const setup = { ...t.setup, [rollerId]: sum };
    if (t.order.every(id => setup[id] !== undefined)) {
      const order = [...t.order].sort((x, y) => setup[y]! - setup[x]!);
      return { ...t, phase: 'play', order, current: 0, setup, note: `Zaczyna ${nameOf(s, order[0]!)}` };
    }
    return { ...t, setup, note: '' };
  }
  if (sum === 12) return { ...t, note: `${nameOf(s, rollerId)} wyrzucił 12 – rzuca ponownie!` };
  return advance(s, t);
}
export function applyAction(state: BankState, action: Action): BankState {
  const st = getSettings(state);
  if (action.type === 'settings') return { ...state, settings: { ...st, ...action.settings } };
  if (action.type === 'turns') {
    if (state.players.length < 1) throw new Error('Dodaj graczy.');
    return { ...state, turn: { phase: 'setup', order: state.players.map(p => p.id), current: 0, setup: {}, skip: {}, note: 'Każdy rzuca o kolejność' } };
  }
  if (action.type === 'endTurns') return { ...state, turn: null };
  if (action.type === 'skip') {
    if (!state.turn || !action.playerId) throw new Error('Kolejki nie są włączone.');
    return { ...state, turn: { ...state.turn, skip: { ...state.turn.skip, [action.playerId]: Math.max(0, action.amount ?? 0) } } };
  }
  if (action.type === 'next') { if (!state.turn || state.turn.phase !== 'play') return state; return { ...state, turn: advance(state, state.turn) }; }
  if (action.type === 'board') { if (!fieldsOn(st)) throw new Error('Włącz „Liczenie pól”.'); return applyBoard(state, action); }
  if (action.type === 'roll') {
    const a = die(), b = die();
    const rollerId = currentRoller(state) ?? action.playerId;
    const by = rollerId ? nameOf(state, rollerId) : 'Tablet';
    const turn = state.turn && rollerId ? applyRoll(state, state.turn, rollerId, a + b) : state.turn;
    let next: BankState = { ...state, turn, roll: { id: crypto.randomUUID(), a, b, by, time: Date.now() } };
    if (fieldsOn(st) && rollerId && state.turn?.phase !== 'setup') next = moveTo(next, rollerId, (getBoard(state).pos[rollerId] ?? 1) + a + b, true);
    return next;
  }
  if (action.type === 'bankrupt' || action.type === 'revive') {
    if (!state.players.some(p => p.id === action.playerId)) throw new Error('Wybierz gracza.');
    return { ...state, players: state.players.map(p => p.id === action.playerId ? { ...p, out: action.type === 'bankrupt' } : p) };
  }
  if (action.type === 'reset') return { ...state, players: state.players.map(p => ({ ...p, balance: st.startBalance, out: false })), history: [], turn: null, board: emptyBoard() };
  if (action.type === 'add') {
    const name = action.name?.trim();
    if (!name) throw new Error('Wpisz imię gracza.');
    const used = new Set(state.players.map(p => p.color));
    const color = PAWN_COLORS.find(c => !used.has(c)) ?? PAWN_COLORS[state.players.length % PAWN_COLORS.length];
    return { ...state, players: [...state.players, { id: crypto.randomUUID(), name, balance: st.startBalance, color }] };
  }
  if (action.type === 'color') {
    if (!PAWN_COLORS.includes(action.name as never)) throw new Error('Nieznany kolor.');
    return { ...state, players: state.players.map(p => p.id === action.playerId ? { ...p, color: action.name } : p) };
  }
  if (action.type === 'remove') {
    const turn = state.turn ? { ...state.turn, order: state.turn.order.filter(id => id !== action.playerId) } : state.turn;
    if (turn) turn.current = Math.min(turn.current, Math.max(0, turn.order.length - 1));
    return { ...state, turn, players: state.players.filter(p => p.id !== action.playerId) };
  }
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
  return withMoney(state, changes, label, action.type === 'start' ? 'start' : action.type === 'transfer' ? 'transfer' : 'op', amount);
}
/** Apply balance changes and record them in history (undo reverts money only). */
export function withMoney(state: BankState, changes: { id: string; amount: number }[], label: string, kind: Entry['kind'], amount: number): BankState {
  const st = getSettings(state);
  const entry: Entry = { id: crypto.randomUUID(), kind, changes, label, amount, time: Date.now() };
  return { ...state, players: state.players.map(p => { const balance = p.balance + (changes.find(c => c.id === p.id)?.amount ?? 0); return { ...p, balance, out: p.out || (balance !== p.balance && isBankrupt(st, { ...p, balance })) }; }), history: [entry, ...state.history].slice(0, 300) };
}
