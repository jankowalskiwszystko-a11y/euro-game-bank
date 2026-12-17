import { useCallback, useEffect, useRef, useState } from 'react';
import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import { applyAction, canHostRoll, canPlayerAct, emptyBank, getSettings, type Action, type BankState, type RoomView } from '@/lib/bank-model';
import { playerView } from '@/hooks/use-bank-room';

/**
 * Connection system V3: the tablet stays the only device that applies rules,
 * but devices talk through the user's own database (table game_rooms + realtime)
 * instead of a direct phone-to-tablet link, so screen locks and network switches don't break it.
 */
const STATE_KEY = 'biznes-bank-v1'; // the same saved game as V1/V2
const ROW_ID = 'main';
const PLAYER_KEY = 'euro-player-db';
/** The live link is checked every CHECK_MS; after RETRY_AFTER_CHECKS failed checks it is rebuilt. */
export const CHECK_MS = 3000;
export const RETRY_AFTER_CHECKS = 3;
type Choice = { role: 'host' | 'player' };
type Msg = { action?: Action; playerId?: string | null; message?: string; to?: string };

let client: SupabaseClient | null = null;
function fresh() {
  const url = import.meta.env['VITE_SUPABASE_URL'] as string | undefined;
  const key = import.meta.env['VITE_SUPABASE_PUBLISHABLE_KEY'] as string | undefined;
  if (!url || !key) throw new Error('Brak ustawień bazy danych.');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
function db() {
  if (!client) client = fresh();
  return client;
}
const normalize = (stored: any): BankState => stored && Array.isArray(stored.players) ? { players: stored.players, settings: stored.settings, turn: stored.turn ?? null, board: stored.board, roll: stored.roll ?? null, history: stored.history ?? [] } : emptyBank();
const uid = () => Math.random().toString(36).slice(2, 10);

export function useBankRoomDb() {
  const [choice, setChoice] = useState<Choice | null>(null);
  const [full, setFull] = useState<BankState | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'connecting' | 'online' | 'offline'>('idle');
  const [error, setError] = useState('');
  const [connections, setConnections] = useState<string[]>([]);
  const [retry, setRetry] = useState(0);
  const [savedHost, setSavedHost] = useState(false);
  const [version, setVersion] = useState(0);
  const stateRef = useRef<BankState>(emptyBank());
  const channelRef = useRef<RealtimeChannel | null>(null);
  const meRef = useRef(uid());
  const playerRef = useRef<string | null>(null);
  const reloadRef = useRef<() => void>(() => {});

  useEffect(() => { setSavedHost(Boolean(localStorage.getItem(STATE_KEY))); }, []);

  const save = useCallback(async (next: BankState) => {
    const { error: e } = await db().from('game_rooms').upsert({ id: ROW_ID, state: next, updated_at: new Date().toISOString() });
    if (e) setError('Nie udało się zapisać w bazie. Sprawdź internet na tablecie.');
  }, []);
  const commit = useCallback((action: Action) => {
    const next = applyAction(stateRef.current, action);
    stateRef.current = next;
    localStorage.setItem(STATE_KEY, JSON.stringify(next));
    setFull(next); setVersion(v => v + 1);
    void channelRef.current?.send({ type: 'broadcast', event: 'state', payload: { state: next } });
    void save(next);
  }, [save]);

  useEffect(() => {
    if (!choice) return;
    let stopped = false;
    setStatus('connecting'); // the message stays until the link is really back
    let supa: SupabaseClient;
    // A brand-new live link per attempt: reusing the client returns the old, closing channel
    // for the same name, which left every reconnect stuck on "connecting" forever.
    try { supa = fresh(); } catch (e) { setStatus('offline'); setError(e instanceof Error ? e.message : 'Brak bazy.'); return; }
    const host = choice.role === 'host';
    let loaded = false; // never publish before the tablet's saved game is read
    const apply = (s: BankState) => { if (stopped) return; stateRef.current = s; setFull(s); setVersion(v => v + 1); };
    const fetchRow = async (quiet = false) => {
      const { data, error: e } = await supa.from('game_rooms').select('state').eq('id', ROW_ID).maybeSingle();
      if (e) { if (!quiet) setError('Nie mogę odczytać gry z bazy.'); return null; }
      return data ? normalize(data.state) : null;
    };

    const channel = supa.channel('bank-room-main', { config: { broadcast: { self: false }, presence: { key: meRef.current } } });
    channelRef.current = channel;
    if (host) {
      channel.on('broadcast', { event: 'action' }, ({ payload }) => {
        const m = payload as Msg;
        if (!m.action) return;
        const from = m.playerId ?? null;
        const action = { ...m.action, ...(m.action.type === 'roll' ? { playerId: from ?? undefined } : {}) };
        const reply = (message: string) => void channel.send({ type: 'broadcast', event: 'error', payload: { to: m.to, message } });
        if (!canPlayerAct(stateRef.current, from, action)) { reply('Nie masz uprawnień do tej operacji.'); return; }
        try { commit(action); } catch (e) { reply(e instanceof Error ? e.message : 'Błąd operacji.'); }
      });
      channel.on('broadcast', { event: 'hello' }, () => { void channel.send({ type: 'broadcast', event: 'state', payload: { state: stateRef.current } }); });
      channel.on('presence', { event: 'sync' }, () => {
        const ids = Object.values(channel.presenceState()).flat().map((p: any) => p.playerId).filter((x: unknown): x is string => typeof x === 'string');
        setConnections(Array.from(new Set(ids)));
      });
    } else {
      channel.on('broadcast', { event: 'state' }, ({ payload }) => apply(normalize((payload as any).state)));
      channel.on('broadcast', { event: 'error' }, ({ payload }) => { const m = payload as Msg; if (m.to === meRef.current && m.message) setError(m.message); });
      channel.on('postgres_changes', { event: '*', schema: 'public', table: 'game_rooms', filter: `id=eq.${ROW_ID}` }, (p: any) => { if (p.new?.state) apply(normalize(p.new.state)); });
    }
    channel.subscribe(async (s) => {
      if (stopped) return;
      if (s === 'SUBSCRIBED') {
        setStatus('online'); setError('');
        void channel.track({ host, playerId: playerRef.current });
        // The tablet came back: phones that stayed connected get the current game straight away.
        if (host && loaded) { void channel.send({ type: 'broadcast', event: 'state', payload: { state: stateRef.current } }); void save(stateRef.current); }
        if (!host) { const row = await fetchRow(); if (row) apply(row); void channel.send({ type: 'broadcast', event: 'hello', payload: {} }); }
      } else setStatus('connecting');
    });
    // Watchdog: phones keep reading the saved game while the live link is down,
    // and a link that stays down is rebuilt from scratch instead of waiting forever.
    let down = 0;
    const watchdog = setInterval(() => {
      if (stopped) return;
      if (channel.state === 'joined') { down = 0; return; }
      down += 1;
      if (!host) void fetchRow(true).then(r => { if (r) apply(r); });
      if (down >= RETRY_AFTER_CHECKS) { setError('Połączenie przerwane. Łączę ponownie…'); setRetry(r => r + 1); }
    }, CHECK_MS);

    const start = async () => {
      if (!host) return;
      const local = localStorage.getItem(STATE_KEY);
      let s: BankState;
      if (local) { try { s = normalize(JSON.parse(local)); } catch { s = emptyBank(); } }
      else s = (await fetchRow()) ?? emptyBank();
      if (stopped) return;
      apply(s); loaded = true;
      localStorage.setItem(STATE_KEY, JSON.stringify(s));
      void save(s);
    };
    void start();
    reloadRef.current = () => { if (!host) void fetchRow().then(r => { if (r) apply(r); }); };
    return () => {
      stopped = true; clearInterval(watchdog); reloadRef.current = () => {}; channelRef.current = null; setConnections([]);
      void supa.removeChannel(channel).catch(() => {}).finally(() => { try { supa.realtime.disconnect(); } catch { /* already closed */ } });
    };
  }, [choice, retry, commit, save]);

  // Phones refresh immediately on wake / network return; tablet stays awake.
  useEffect(() => {
    if (!choice) return;
    let lock: { release: () => Promise<void> } | null = null;
    const wake = async () => { try { if (choice.role === 'host') lock = await (navigator as any).wakeLock?.request('screen'); } catch { /* unsupported */ } };
    const kick = () => { if (channelRef.current?.state !== 'joined') setRetry(r => r + 1); else reloadRef.current(); };
    const onVisible = () => { if (document.visibilityState === 'visible') { void wake(); kick(); } };
    void wake();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', kick);
    return () => { document.removeEventListener('visibilitychange', onVisible); window.removeEventListener('online', kick); void lock?.release().catch(() => {}); };
  }, [choice]);

  // Keep my chosen player valid and announced.
  useEffect(() => {
    if (!choice || choice.role === 'host' || !full) return;
    const saved = playerRef.current ?? localStorage.getItem(PLAYER_KEY);
    const ok = saved && full.players.some(p => p.id === saved) ? saved : null;
    if (ok !== playerId) { playerRef.current = ok; setPlayerId(ok); void channelRef.current?.track({ host: false, playerId: ok }); }
  }, [full, choice, playerId]);

  const view: RoomView | null = choice && full ? {
    code: ROW_ID, role: choice.role, playerId: choice.role === 'host' ? null : playerId,
    state: choice.role === 'host' ? full : playerView(full, playerId), version,
    settings: getSettings(full), roll: full.roll ?? null,
  } : null;

  const change = (action: Action) => {
    try {
      if (choice?.role === 'host') {
        if (action.type === 'roll' && !canHostRoll(stateRef.current)) throw new Error('Rzut kośćmi jest wyłączony w tym trybie.');
        commit(action);
      } else {
        const ch = channelRef.current;
        if (!ch || ch.state !== 'joined') { setRetry(r => r + 1); throw new Error('Brak połączenia. Łączę ponownie…'); }
        void ch.send({ type: 'broadcast', event: 'action', payload: { action, playerId: playerRef.current, to: meRef.current } });
      }
      setError('');
      return true;
    } catch (e) { setError(e instanceof Error ? e.message : 'Nie udało się zapisać operacji.'); return false; }
  };
  const pick = (id: string | null) => {
    if (id) localStorage.setItem(PLAYER_KEY, id); else localStorage.removeItem(PLAYER_KEY);
    playerRef.current = id; setPlayerId(id); setError('');
    void channelRef.current?.track({ host: false, playerId: id });
  };
  return { view, status, error, connections, savedHost, pending: null as string | null,
    host: () => setChoice({ role: 'host' }),
    join: () => { setFull(null); setChoice({ role: 'player' }); },
    choose: (id: string) => pick(id),
    switchPlayer: () => pick(null),
    change,
    reconnect: () => setRetry(r => r + 1),
    leave: () => { setChoice(null); setFull(null); setStatus('idle'); setError(''); },
    started: Boolean(choice), role: choice?.role,
  };
}
