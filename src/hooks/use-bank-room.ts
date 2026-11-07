import { useCallback, useEffect, useRef, useState } from 'react';
import type { Peer, DataConnection } from 'peerjs';
import { applyAction, canHostRoll, canPlayerAct, emptyBank, getSettings, isLeader, type Action, type BankState, type RoomView } from '@/lib/bank-model';
const STATE_KEY = 'biznes-bank-v1';
type Choice = { role: 'host' | 'player' };
const ROOM_ID = 'euro-bank-a9928e88-f4a6-476d-a5e3-6b8a27dcfd62';
type Wire = { type: 'choose' | 'ready' | 'action' | 'ping'; playerId?: string | null; action?: Action };
/** State a phone may see: leader sees everything, others only their own data (plus names in free mode). */
export function playerView(state: BankState, playerId: string | null): BankState {
  if (isLeader(state, playerId)) return { players: state.players, history: state.history, turn: state.turn ?? null, board: state.board };
  const free = getSettings(state).mode === 'free';
  return playerId ? { players: state.players.filter(p => p.id === playerId || free).map(p => p.id === playerId ? p : { ...p, balance: 0 }), history: state.history.filter(h => h.changes.some(c => c.id === playerId)), turn: state.turn ?? null, board: state.board }
    : { players: state.players.map(p => ({ ...p, balance: 0 })), history: [] };
}
export function useBankRoom() {
  const [choice, setChoice] = useState<Choice | null>(null);
  const [view, setView] = useState<RoomView | null>(null);
  const [status, setStatus] = useState<'idle' | 'connecting' | 'online' | 'offline'>('idle');
  const [error, setError] = useState('');
  const [connections, setConnections] = useState<string[]>([]);
  const [retry, setRetry] = useState(0);
  const peerRef = useRef<Peer | null>(null);
  const connectionRef = useRef<DataConnection | null>(null);
  const clients = useRef(new Map<string, { connection: DataConnection; playerId: string | null }>());
  const stateRef = useRef<BankState>(emptyBank());
  const codeRef = useRef('');
  const [savedHost, setSavedHost] = useState(false);
  const pendingRef = useRef<string | null>(null);
  const pickingRef = useRef(false);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const attemptsRef = useRef(0);
  const lastSeenRef = useRef(0);
  const hostOnlineRef = useRef(false);
  const restartRef = useRef<(msg: string, delay?: number) => void>(() => {});
  const [pending, setPending] = useState<string | null>(null);

  useEffect(() => { setSavedHost(Boolean(localStorage.getItem(STATE_KEY))); }, []);
  const broadcast = useCallback(() => {
    const s = stateRef.current;
    for (const client of clients.current.values()) {
      if (client.connection.open) client.connection.send({ type: 'view', view: { code: codeRef.current, role: 'player', playerId: client.playerId, version: Date.now(), state: playerView(s, client.playerId), settings: getSettings(s), roll: s.roll ?? null } });
    }
    setConnections(Array.from(clients.current.values()).flatMap(c => c.playerId ? [c.playerId] : []));
  }, []);
  const commit = useCallback((action: Action) => {
    const next = applyAction(stateRef.current, action);
    localStorage.setItem(STATE_KEY, JSON.stringify(next));
    stateRef.current = next;
    if (action.type === 'remove') for (const c of clients.current.values()) if (c.playerId === action.playerId) c.playerId = null;
    setView(v => v ? { ...v, state: next, version: v.version + 1, settings: getSettings(next), roll: next.roll ?? null } : v);
    broadcast();
  }, [broadcast]);
  useEffect(() => {
    if (!choice) return;
    let cancelled = false;
    let peer: Peer | undefined;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const intervals: ReturnType<typeof setInterval>[] = [];
    const later = (fn: () => void, ms: number) => { timers.push(setTimeout(() => { if (!cancelled) fn(); }, ms)); };
    const every = (fn: () => void, ms: number) => { intervals.push(setInterval(() => { if (!cancelled) fn(); }, ms)); };
    const markOnline = () => { attemptsRef.current = 0; setStatus('online'); setError(''); };
    /** Tear this attempt down and start a fresh one after a growing pause — never stays stuck. */
    const restart = (msg: string, delay?: number) => {
      if (cancelled) return;
      cancelled = true;
      const wait = delay ?? Math.min(1000 * 2 ** attemptsRef.current, 8000);
      attemptsRef.current += 1;
      setStatus('connecting'); setError(msg);
      try { connectionRef.current?.close(); } catch { /* already closed */ }
      try { peer?.destroy(); } catch { /* already destroyed */ }
      retryTimerRef.current = setTimeout(() => setRetry(r => r + 1), wait);
    };
    restartRef.current = restart;
    setStatus('connecting');
    const setup = async () => {
      const { default: PeerClass } = await import('peerjs');
      if (cancelled) return;
      if (choice.role === 'host') {
        try {
          const stored = JSON.parse(localStorage.getItem(STATE_KEY) ?? 'null');
          stateRef.current = stored ? { players: stored.players ?? [], settings: stored.settings, turn: stored.turn ?? null, board: stored.board, roll: null, history: (stored.history ?? []).map((h: any) => h.changes ? h : { ...h, kind: 'op', changes: [{ id: h.playerId, amount: h.amount }], label: h.name }) } : emptyBank();
        } catch { stateRef.current = emptyBank(); }
        codeRef.current = ROOM_ID;
        setView({ code: ROOM_ID, role: 'host', playerId: null, state: stateRef.current, version: 0, settings: getSettings(stateRef.current), roll: null });
        const hostPeer = new PeerClass(ROOM_ID);
        peer = hostPeer;
        peerRef.current = hostPeer;
        hostPeer.on('connection', connection => {
          // Register immediately so the first message (often 'choose') is never dropped.
          const register = () => { const old = clients.current.get(connection.peer); if (!old || old.connection !== connection) clients.current.set(connection.peer, { connection, playerId: old?.playerId ?? null }); };
          register();
          connection.on('open', () => { register(); broadcast(); });
          connection.on('data', raw => {
            const message = raw as Partial<Wire> & { type?: string };
            register();
            const client = clients.current.get(connection.peer);
            if (!client) return;
            if (message.type === 'ping') { if (connection.open) connection.send({ type: 'pong' }); return; }
            if (message.type === 'ready') { broadcast(); return; }
            if (message.type === 'action' && message.action) {
              const action = { ...message.action, ...(message.action.type === 'roll' ? { playerId: client.playerId ?? undefined } : {}) };
              if (!canPlayerAct(stateRef.current, client.playerId, action)) { connection.send({ type: 'error', message: 'Nie masz uprawnień do tej operacji.' }); return; }
              try { commit(action); } catch (e) { connection.send({ type: 'error', message: e instanceof Error ? e.message : 'Błąd operacji.' }); }
              return;
            }
            if (message.type !== 'choose') return;
            if (message.playerId === null) { client.playerId = null; broadcast(); return; }
            if (typeof message.playerId !== 'string') return;
            if (!stateRef.current.players.some(p => p.id === message.playerId)) return;
            // Several devices may act as one player (e.g. after losing signal and reconnecting).
            client.playerId = message.playerId;
            broadcast();
          });
          const remove = () => { if (clients.current.get(connection.peer)?.connection === connection) clients.current.delete(connection.peer); broadcast(); };
          connection.on('close', remove); connection.on('error', remove);
        });
        hostPeer.on('open', () => { hostOnlineRef.current = true; markOnline(); });
        later(() => { if (!hostPeer.open) restart('Serwer połączeń nie odpowiada. Ponawiam…'); }, 15000);
        // Lost the signalling server (Wi-Fi hiccup, tablet asleep): reconnect, and rebuild if that fails.
        const revive = () => {
          if (hostPeer.destroyed) { restart('Odzyskuję połączenie hosta…', 500); return; }
          if (!hostPeer.disconnected) return;
          setStatus('connecting');
          try { hostPeer.reconnect(); } catch { restart('Odzyskuję połączenie hosta…', 500); return; }
          later(() => { if (hostPeer.disconnected) restart('Odzyskuję połączenie hosta…'); }, 8000);
        };
        hostPeer.on('disconnected', () => later(revive, 1000));
        every(revive, 10000);
        hostPeer.on('error', err => {
          if (err.type === 'unavailable-id' && !hostOnlineRef.current) {
            cancelled = true; hostPeer.destroy(); setStatus('offline');
            setError('Host jest już otwarty na innym urządzeniu. Zamknij drugiego hosta i połącz ponownie (po zamknięciu może to potrwać do minuty).');
            return;
          }
          // Only signalling failures are fatal for the host; a single phone's problem must not kick everyone.
          if (err.type === 'unavailable-id') restart('Odzyskuję połączenie hosta… może to potrwać do minuty.', 5000);
          else if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(err.type)) restart('Problem z połączeniem hosta. Ponawiam…');
        });
        return;
      }
      const playerPeer = new PeerClass();
      peer = playerPeer;
      peerRef.current = playerPeer;
      later(() => { if (!playerPeer.open) restart('Serwer połączeń nie odpowiada. Ponawiam…'); }, 10000);
      playerPeer.on('open', () => {
        if (cancelled) return;
        const connection = playerPeer.connect(ROOM_ID, { reliable: true, serialization: 'json' });
        if (!connection) { restart('Nie można połączyć się z tabletem. Ponawiam…'); return; }
        connectionRef.current = connection;
        lastSeenRef.current = Date.now();
        let opened = false;
        // The channel must open quickly, otherwise start over instead of waiting forever.
        later(() => { if (!opened) restart('Tablet nie odpowiada. Upewnij się, że host jest otwarty. Ponawiam…'); }, 10000);
        // Heartbeat keeps routers/phones from silently killing the channel and detects dead links.
        every(() => {
          if (connection.open) connection.send({ type: 'ping' });
          if (opened && Date.now() - lastSeenRef.current > 12000) restart('Połączenie z tabletem zostało przerwane. Łączę ponownie…', 300);
        }, 3000);
        connection.on('open', () => { opened = true; lastSeenRef.current = Date.now(); const pending = pendingRef.current; connection.send(pending ? { type: 'choose', playerId: pending } : { type: 'ready' }); });
        connection.on('iceStateChanged', state => { if (state === 'failed' || state === 'closed') restart('Połączenie z tabletem zostało przerwane. Łączę ponownie…', 300); });
        connection.on('data', raw => {
          lastSeenRef.current = Date.now();
          const data = raw as { type?: string; view?: RoomView; message?: string; keep?: boolean };
          if (data.type === 'view' && data.view) {
            markOnline();
            if (pendingRef.current && data.view.playerId === pendingRef.current) { pendingRef.current = null; setPending(null); }
            setView(data.view);
            if (!data.view.playerId && !pickingRef.current) {
              const wanted = pendingRef.current ?? localStorage.getItem(`euro-player-${ROOM_ID}`);
              if (wanted && data.view.state.players.some(p => p.id === wanted)) connection.send({ type: 'choose', playerId: wanted });
              else if (pendingRef.current) { pendingRef.current = null; setPending(null); }
            }
          } else if (data.type === 'error') { setError(data.message ?? 'Błąd.'); if (data.keep) localStorage.removeItem(`euro-player-${ROOM_ID}`); }
        });
        connection.on('close', () => restart('Połączenie z tabletem zostało przerwane. Łączę ponownie…', 300));
        connection.on('error', () => restart('Nie można połączyć się z tabletem. Ponawiam…'));
      });
      playerPeer.on('disconnected', () => { if (!cancelled && !playerPeer.destroyed) { try { playerPeer.reconnect(); } catch { /* restart below */ } } });
      playerPeer.on('error', err => restart(err.type === 'peer-unavailable' ? 'Tablet jest niedostępny — otwórz grę jako host. Ponawiam…' : 'Problem z połączeniem. Ponawiam…'));
    };
    void setup().catch(() => restart('Nie udało się uruchomić połączenia. Ponawiam…'));
    return () => {
      cancelled = true;
      timers.forEach(clearTimeout); intervals.forEach(clearInterval); clearTimeout(retryTimerRef.current);
      try { connectionRef.current?.close(); } catch { /* ignore */ }
      connectionRef.current = null;
      try { peer?.destroy(); } catch { /* ignore */ }
      peerRef.current = null;
      clients.current.clear(); setConnections([]);
    };
  }, [choice, retry, broadcast, commit]);
  // Keep the host tablet's screen awake and recover immediately when a device wakes up or regains network.
  useEffect(() => {
    if (!choice) return;
    let lock: { release: () => Promise<void> } | null = null;
    const wake = async () => { try { if (choice.role === 'host') lock = await (navigator as any).wakeLock?.request('screen'); } catch { /* unsupported */ } };
    const check = () => {
      if (choice.role === 'host') {
        const p = peerRef.current;
        if (!p || p.destroyed) { attemptsRef.current = 0; setRetry(r => r + 1); }
        else if (p.disconnected) { try { p.reconnect(); } catch { setRetry(r => r + 1); } }
        return;
      }
      // After sleep the channel often looks open but is dead — rebuild it straight away.
      if (!connectionRef.current?.open || Date.now() - lastSeenRef.current > 6000) { attemptsRef.current = 0; restartRef.current('Łączę ponownie z tabletem…', 0); }
    };
    const onVisible = () => { if (document.visibilityState !== 'visible') return; void wake(); check(); };
    void wake();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', check);
    window.addEventListener('pageshow', onVisible);
    return () => { document.removeEventListener('visibilitychange', onVisible); window.removeEventListener('online', check); window.removeEventListener('pageshow', onVisible); void lock?.release().catch(() => {}); };
  }, [choice]);
  /** Host applies directly; a phone sends the request to the host, which checks permissions. */
  const change = (action: Action) => {
    try {
      if (choice?.role === 'host') {
        if (action.type === 'roll' && !canHostRoll(stateRef.current)) throw new Error('Rzut kośćmi jest wyłączony w tym trybie.');
        commit(action);
      } else {
        if (!connectionRef.current?.open) throw new Error('Brak połączenia z tabletem.');
        connectionRef.current.send({ type: 'action', action });
      }
      setError('');
      return true;
    } catch (e) { setError(e instanceof Error ? e.message : 'Nie udało się zapisać operacji.'); return false; }
  };
  return { view, status, error, connections, savedHost, pending,
    host: () => setChoice({ role: 'host' }),
    join: () => { setView(null); setChoice({ role: 'player' }); },
    choose: (playerId: string) => {
      localStorage.setItem(`euro-player-${ROOM_ID}`, playerId); pickingRef.current = false; setError('');
      // Remember the wish; it is (re)sent on open and on every view until the host confirms.
      pendingRef.current = playerId; setPending(playerId);
      if (connectionRef.current?.open) connectionRef.current.send({ type: 'choose', playerId });
      else { attemptsRef.current = 0; setRetry(r => r + 1); }
    },
    switchPlayer: () => {
      localStorage.removeItem(`euro-player-${ROOM_ID}`); pickingRef.current = true; pendingRef.current = null; setPending(null);
      setView(v => v ? { ...v, playerId: null } : v);
      if (connectionRef.current?.open) connectionRef.current.send({ type: 'choose', playerId: null }); else setRetry(r => r + 1);
    },
    change,
    reconnect: () => { attemptsRef.current = 0; hostOnlineRef.current = false; setRetry(r => r + 1); },
    leave: () => { hostOnlineRef.current = false; attemptsRef.current = 0; setChoice(null); setView(null); setStatus('idle'); setError(''); },
    started: Boolean(choice), role: choice?.role,
  };
}
