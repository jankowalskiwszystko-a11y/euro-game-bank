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
  const heartbeatRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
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
    setStatus('connecting'); setError('');
    const timeout = setTimeout(() => { setStatus(current => { if (current === 'connecting') { setError('Nie udało się połączyć. Otwórz hosta na tablecie i spróbuj ponownie, najlepiej we wspólnym Wi-Fi.'); return 'offline'; } return current; }); }, 20000);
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
        peer = new PeerClass(ROOM_ID);
        peer.on('connection', connection => {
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
      } else {
        peer = new PeerClass();
      }
      peerRef.current = peer;
      peer.on('open', () => {
        if (choice.role === 'host') { clearTimeout(timeout); setStatus('online'); return; }
        const connection = peer?.connect(ROOM_ID, { reliable: true, serialization: 'json' });
        if (!connection) return;
        connectionRef.current = connection;
        let lastSeen = Date.now();
        const restart = (msg: string) => { if (cancelled) return; cancelled = true; clearInterval(beat); setStatus('offline'); setError(msg); setTimeout(() => setRetry(r => r + 1), 1500); };
        // Heartbeat keeps routers/phones from silently killing the channel and detects dead links.
        const beat = setInterval(() => {
          if (connection.open) connection.send({ type: 'ping' });
          if (Date.now() - lastSeen > 15000) restart('Połączenie z tabletem zostało przerwane. Łączę ponownie…');
        }, 4000);
        heartbeatRef.current = beat;
        connection.on('open', () => { lastSeen = Date.now(); const pending = pendingRef.current; connection.send(pending ? { type: 'choose', playerId: pending } : { type: 'ready' }); });
        connection.on('data', raw => {
          lastSeen = Date.now();
          const data = raw as { type?: string; view?: RoomView; message?: string; keep?: boolean };
          if (data.type === 'view' && data.view) {
            clearTimeout(timeout); setStatus('online'); setError('');
            if (pendingRef.current && data.view.playerId === pendingRef.current) { pendingRef.current = null; setPending(null); }
            setView(data.view);
            if (!data.view.playerId && !pickingRef.current) {
              const wanted = pendingRef.current ?? localStorage.getItem(`euro-player-${ROOM_ID}`);
              if (wanted && data.view.state.players.some(p => p.id === wanted)) connection.send({ type: 'choose', playerId: wanted });
              else if (pendingRef.current) { pendingRef.current = null; setPending(null); }
            }
          } else if (data.type === 'error') { setError(data.message ?? 'Błąd.'); if (data.keep) localStorage.removeItem(`euro-player-${ROOM_ID}`); }
        });
        connection.on('close', () => restart('Połączenie z tabletem zostało przerwane. Łączę ponownie…'));
        connection.on('error', () => restart('Nie można połączyć się z tabletem. Ponawiam…'));
      });
      peer.on('disconnected', () => { if (choice.role === 'host') peer?.reconnect(); });
      peer.on('error', err => { setStatus('offline'); setError(err.type === 'unavailable-id' ? 'Host jest już otwarty na innym urządzeniu. Wybierz rolę gracza albo zamknij drugiego hosta.' : err.type === 'peer-unavailable' ? 'Otwórz grę jako host na tablecie, a potem połącz ponownie.' : 'Połączenie niedostępne. Spróbuj tej samej sieci Wi-Fi i połącz ponownie.'); });
    };
    void setup().catch(() => { setStatus('offline'); setError('Nie udało się uruchomić połączenia.'); });
    return () => { clearTimeout(timeout); clearInterval(heartbeatRef.current); cancelled = true; connectionRef.current?.close(); connectionRef.current = null; peer?.destroy(); clients.current.clear(); setConnections([]); };
  }, [choice, retry, broadcast, commit]);
  // Keep the host tablet's screen awake and reconnect when a device wakes up.
  useEffect(() => {
    if (!choice) return;
    let lock: { release: () => Promise<void> } | null = null;
    const wake = async () => { try { if (choice.role === 'host') lock = await (navigator as any).wakeLock?.request('screen'); } catch { /* unsupported */ } };
    const onVisible = () => { if (document.visibilityState !== 'visible') return; void wake(); if (choice.role === 'player' && !connectionRef.current?.open) setRetry(r => r + 1); };
    void wake();
    document.addEventListener('visibilitychange', onVisible);
    return () => { document.removeEventListener('visibilitychange', onVisible); void lock?.release().catch(() => {}); };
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
      else if (status === 'offline') setRetry(r => r + 1);
    },
    switchPlayer: () => {
      localStorage.removeItem(`euro-player-${ROOM_ID}`); pickingRef.current = true; pendingRef.current = null; setPending(null);
      setView(v => v ? { ...v, playerId: null } : v);
      if (connectionRef.current?.open) connectionRef.current.send({ type: 'choose', playerId: null }); else setRetry(r => r + 1);
    },
    change,
    reconnect: () => setRetry(r => r + 1),
    leave: () => { setChoice(null); setView(null); setStatus('idle'); setError(''); },
    started: Boolean(choice), role: choice?.role,
  };
}
