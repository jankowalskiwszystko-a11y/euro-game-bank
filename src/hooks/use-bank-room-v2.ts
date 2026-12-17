import { useCallback, useEffect, useRef, useState } from 'react';
import type { Peer, DataConnection, PeerOptions } from 'peerjs';
import { applyAction, canHostRoll, canPlayerAct, emptyBank, getSettings, type Action, type BankState, type RoomView } from '@/lib/bank-model';
import { playerView } from '@/hooks/use-bank-room';

/**
 * Connection system V2: never gives up, reconnects only the broken link,
 * host heartbeats every phone and drops dead links so they can come back.
 * Uses its own signalling identity, so V1 and V2 devices never mix.
 */
const STATE_KEY = 'biznes-bank-v1'; // the same saved game as V1
const ROOM_ID = 'euro-bank-v2-a9928e88-f4a6-476d-a5e3-6b8a27dcfd62';
const PLAYER_KEY = `euro-player-${ROOM_ID}`;
const PEER_OPTIONS: PeerOptions = { debug: 0, config: { iceServers: [
  { urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' },
] } };
/** Without a working link for this long, the whole connection is rebuilt instead of waiting forever. */
export const STUCK_MS = 25000;
const PING_MS = 3000;
const DEAD_MS = 12000;
const HOST_CLAIM_MS = 60000;
type Choice = { role: 'host' | 'player' };
type Client = { connection: DataConnection; playerId: string | null; lastSeen: number };
type Wire = { type?: string; playerId?: string | null; action?: Action };
const backoff = (attempt: number) => Math.min(1000 * 2 ** attempt, 6000);

function loadState(): BankState {
  try {
    const stored = JSON.parse(localStorage.getItem(STATE_KEY) ?? 'null');
    return stored ? { players: stored.players ?? [], settings: stored.settings, turn: stored.turn ?? null, board: stored.board, roll: null, history: (stored.history ?? []).map((h: any) => h.changes ? h : { ...h, kind: 'op', changes: [{ id: h.playerId, amount: h.amount }], label: h.name }) } : emptyBank();
  } catch { return emptyBank(); }
}

export function useBankRoomV2() {
  const [choice, setChoice] = useState<Choice | null>(null);
  const [view, setView] = useState<RoomView | null>(null);
  const [status, setStatus] = useState<'idle' | 'connecting' | 'online' | 'offline'>('idle');
  const [error, setError] = useState('');
  const [connections, setConnections] = useState<string[]>([]);
  const [retry, setRetry] = useState(0);
  const [savedHost, setSavedHost] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const connectionRef = useRef<DataConnection | null>(null);
  const clients = useRef(new Map<string, Client>());
  const stateRef = useRef<BankState>(emptyBank());
  const pendingRef = useRef<string | null>(null);
  const pickingRef = useRef(false);
  const kickRef = useRef<() => void>(() => {});

  useEffect(() => { setSavedHost(Boolean(localStorage.getItem(STATE_KEY))); }, []);

  const sendView = useCallback((client: Client) => {
    const s = stateRef.current;
    if (!client.connection.open) return;
    try { client.connection.send({ type: 'view', view: { code: ROOM_ID, role: 'player', playerId: client.playerId, version: Date.now(), state: playerView(s, client.playerId), settings: getSettings(s), roll: s.roll ?? null } }); } catch { /* link is dying; heartbeat drops it */ }
  }, []);
  const refreshConnections = useCallback(() => {
    setConnections(Array.from(new Set(Array.from(clients.current.values()).flatMap(c => c.connection.open && c.playerId ? [c.playerId] : []))));
  }, []);
  const broadcast = useCallback(() => { for (const c of clients.current.values()) sendView(c); refreshConnections(); }, [sendView, refreshConnections]);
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
    let stopped = false;
    let peer: Peer | null = null;
    let attempt = 0;
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const later = (fn: () => void, ms: number) => { const t = setTimeout(() => { timers.delete(t); if (!stopped) fn(); }, ms); timers.add(t); };
    setStatus('connecting'); setError('');
    const slow = setTimeout(() => { if (!stopped) setError(e => e || 'Łączenie trwa dłużej niż zwykle. Sprawdź, czy tablet ma otwartą grę i czy wszyscy są w tym samym Wi-Fi.'); }, 20000);
    let beat: ReturnType<typeof setInterval> | undefined;

    const run = async () => {
      const { default: PeerClass } = await import('peerjs');
      if (stopped) return;

      if (choice.role === 'host') {
        stateRef.current = loadState();
        setView({ code: ROOM_ID, role: 'host', playerId: null, state: stateRef.current, version: 0, settings: getSettings(stateRef.current), roll: null });
        const claimStart = Date.now();
        let halted = false; // a second host was rejected: wait for the user instead of retrying
        let downSince: number | null = null;
        const attach = (connection: DataConnection) => {
          const key = connection.connectionId;
          const client: Client = { connection, playerId: null, lastSeen: Date.now() };
          clients.current.set(key, client);
          const drop = () => { if (clients.current.get(key) === client) { clients.current.delete(key); refreshConnections(); } };
          connection.on('open', () => { client.lastSeen = Date.now(); sendView(client); refreshConnections(); });
          connection.on('data', raw => {
            client.lastSeen = Date.now();
            const m = raw as Wire;
            if (m.type === 'ping') { try { connection.send({ type: 'pong' }); } catch { /* ignore */ } return; }
            if (m.type === 'pong') return;
            if (m.type === 'ready') { sendView(client); return; }
            if (m.type === 'action' && m.action) {
              const action = { ...m.action, ...(m.action.type === 'roll' ? { playerId: client.playerId ?? undefined } : {}) };
              if (!canPlayerAct(stateRef.current, client.playerId, action)) { connection.send({ type: 'error', message: 'Nie masz uprawnień do tej operacji.' }); return; }
              try { commit(action); } catch (e) { connection.send({ type: 'error', message: e instanceof Error ? e.message : 'Błąd operacji.' }); }
              return;
            }
            if (m.type !== 'choose') return;
            if (m.playerId === null) { client.playerId = null; broadcast(); return; }
            if (typeof m.playerId !== 'string' || !stateRef.current.players.some(p => p.id === m.playerId)) { sendView(client); return; }
            client.playerId = m.playerId;
            broadcast();
          });
          connection.on('close', drop); connection.on('error', drop);
          connection.on('iceStateChanged', s => { if (s === 'failed' || s === 'closed') { drop(); connection.close(); } });
        };
        const create = () => {
          peer?.destroy();
          const p = new PeerClass(ROOM_ID, PEER_OPTIONS);
          peer = p;
          p.on('open', () => { attempt = 0; clearTimeout(slow); setStatus('online'); setError(''); });
          p.on('connection', attach);
          // Signalling lost: existing phone links keep working, just re-register.
          p.on('disconnected', () => { setStatus('connecting'); later(() => { if (!p.destroyed && p.disconnected) p.reconnect(); }, backoff(attempt++)); });
          p.on('error', err => {
            if (stopped || err.type === 'peer-unavailable') return;
            if (err.type === 'unavailable-id') {
              // After a refresh the old tablet session can hold the ID for a while: keep claiming it.
              if (Date.now() - claimStart > HOST_CLAIM_MS) { halted = true; setStatus('offline'); setError('Host jest już otwarty na innym urządzeniu. Zamknij drugiego hosta i naciśnij „Połącz ponownie”.'); return; }
              setStatus('connecting'); setError('Przejmuję połączenie hosta… (po odświeżeniu strony może to potrwać do minuty)');
              later(create, 3000); return;
            }
            setStatus('connecting');
            later(() => { if (p.destroyed) create(); else if (p.disconnected) p.reconnect(); }, backoff(attempt++));
          });
        };
        create();
        beat = setInterval(() => {
          const now = Date.now();
          for (const [key, c] of clients.current) {
            if (now - c.lastSeen > DEAD_MS) { clients.current.delete(key); c.connection.close(); continue; }
            if (c.connection.open) { try { c.connection.send({ type: 'ping' }); } catch { /* ignore */ } }
          }
          refreshConnections();
          // Watchdog: a signalling link that stays down without any error is rebuilt from scratch.
          if (peer?.open && !peer.disconnected) downSince = null;
          else if (!halted) {
            downSince ??= now;
            if (now - downSince > STUCK_MS) { downSince = now; setStatus('connecting'); create(); }
          }
        }, PING_MS);
        kickRef.current = () => { if (peer && !peer.destroyed && peer.disconnected) peer.reconnect(); else if (!peer || peer.destroyed) create(); };
        return;
      }

      // Player phone: keep one peer, rebuild only the link to the tablet.
      let conn: DataConnection | null = null;
      let lastSeen = 0;
      let lastView = Date.now();
      let failCurrent = () => {};
      let connectTimer: ReturnType<typeof setTimeout> | undefined;
      const scheduleConnect = (ms: number) => { clearTimeout(connectTimer); connectTimer = setTimeout(() => { if (!stopped) connect(); }, ms); };
      const connect = () => {
        if (!peer || peer.destroyed) { createPeer(); return; }
        if (peer.disconnected) { peer.reconnect(); return; } // 'open' calls connect again
        if (conn) { const old = conn; conn = null; old.close(); }
        const c = peer.connect(ROOM_ID, { reliable: true, serialization: 'json' });
        if (!c) { scheduleConnect(backoff(attempt++)); return; }
        conn = c; connectionRef.current = c; lastSeen = Date.now();
        const fail = () => {
          if (conn !== c || stopped) return;
          conn = null; connectionRef.current = null; clearTimeout(openTimer);
          setStatus('connecting');
          scheduleConnect(backoff(attempt++));
        };
        failCurrent = fail;
        const openTimer = setTimeout(() => { if (!c.open) { fail(); c.close(); } }, 10000);
        c.on('open', () => {
          clearTimeout(openTimer); attempt = 0; lastSeen = Date.now();
          const wanted = pendingRef.current ?? (pickingRef.current ? null : localStorage.getItem(PLAYER_KEY));
          c.send(wanted ? { type: 'choose', playerId: wanted } : { type: 'ready' });
        });
        c.on('data', raw => {
          lastSeen = Date.now();
          const data = raw as { type?: string; view?: RoomView; message?: string };
          if (data.type === 'ping') { try { c.send({ type: 'pong' }); } catch { /* ignore */ } return; }
          if (data.type === 'view' && data.view) {
            lastView = Date.now();
            clearTimeout(slow); setStatus('online'); setError('');
            if (pendingRef.current && data.view.playerId === pendingRef.current) { pendingRef.current = null; setPending(null); }
            setView(data.view);
            if (!data.view.playerId && !pickingRef.current) {
              const wanted = pendingRef.current ?? localStorage.getItem(PLAYER_KEY);
              if (wanted && data.view.state.players.some(p => p.id === wanted)) c.send({ type: 'choose', playerId: wanted });
              else if (pendingRef.current) { pendingRef.current = null; setPending(null); }
            }
          } else if (data.type === 'error') setError(data.message ?? 'Błąd.');
        });
        c.on('close', fail); c.on('error', fail);
        c.on('iceStateChanged', s => { if (s === 'failed' || s === 'closed') { fail(); c.close(); } });
      };
      const createPeer = () => {
        peer?.destroy();
        const p = new PeerClass(PEER_OPTIONS);
        peer = p;
        p.on('open', () => connect());
        p.on('disconnected', () => later(() => { if (!p.destroyed && p.disconnected) p.reconnect(); }, backoff(attempt++)));
        p.on('error', err => {
          if (stopped) return;
          if (err.type === 'peer-unavailable') { setError('Czekam na tablet hosta… Otwórz na nim grę jako host (wersja nowa).'); failCurrent(); return; }
          setStatus('connecting');
          later(() => { if (p.destroyed) createPeer(); else if (p.disconnected) p.reconnect(); else if (!conn) connect(); }, backoff(attempt++));
        });
      };
      createPeer();
      beat = setInterval(() => {
        // Watchdog: no game data for a long time means some step hung silently — start over from scratch.
        if (Date.now() - lastView > STUCK_MS && !conn?.open) {
          lastView = Date.now(); clearTimeout(connectTimer);
          const old = conn; conn = null; connectionRef.current = null; old?.close();
          setStatus('connecting'); setError('Połączenie przerwane. Łączę ponownie…');
          createPeer(); return;
        }
        if (!conn) return;
        if (conn.open) { try { conn.send({ type: 'ping' }); } catch { /* ignore */ } }
        if (Date.now() - lastSeen > DEAD_MS) { const c = conn; failCurrent(); c.close(); }
      }, PING_MS);
      kickRef.current = () => { if (!conn?.open) { attempt = 0; scheduleConnect(0); } };
      const stopConnect = () => clearTimeout(connectTimer);
      cleanupExtra = () => { stopConnect(); conn?.close(); };
    };
    let cleanupExtra = () => {};
    void run().catch(() => { setStatus('offline'); setError('Nie udało się uruchomić połączenia.'); });
    return () => {
      stopped = true; clearTimeout(slow); clearInterval(beat);
      for (const t of timers) clearTimeout(t);
      cleanupExtra(); kickRef.current = () => {};
      connectionRef.current = null; peer?.destroy(); clients.current.clear(); setConnections([]);
    };
  }, [choice, retry, broadcast, commit, sendView, refreshConnections]);

  // Keep the tablet awake; reconnect immediately when a device wakes up or goes back online.
  useEffect(() => {
    if (!choice) return;
    let lock: { release: () => Promise<void> } | null = null;
    const wake = async () => { try { if (choice.role === 'host') lock = await (navigator as any).wakeLock?.request('screen'); } catch { /* unsupported */ } };
    const onVisible = () => { if (document.visibilityState !== 'visible') return; void wake(); kickRef.current(); };
    const onOnline = () => kickRef.current();
    void wake();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    return () => { document.removeEventListener('visibilitychange', onVisible); window.removeEventListener('online', onOnline); void lock?.release().catch(() => {}); };
  }, [choice]);

  const change = (action: Action) => {
    try {
      if (choice?.role === 'host') {
        if (action.type === 'roll' && !canHostRoll(stateRef.current)) throw new Error('Rzut kośćmi jest wyłączony w tym trybie.');
        commit(action);
      } else {
        if (!connectionRef.current?.open) { kickRef.current(); throw new Error('Brak połączenia z tabletem. Łączę ponownie…'); }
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
      localStorage.setItem(PLAYER_KEY, playerId); pickingRef.current = false; setError('');
      pendingRef.current = playerId; setPending(playerId);
      if (connectionRef.current?.open) connectionRef.current.send({ type: 'choose', playerId }); else kickRef.current();
    },
    switchPlayer: () => {
      localStorage.removeItem(PLAYER_KEY); pickingRef.current = true; pendingRef.current = null; setPending(null);
      setView(v => v ? { ...v, playerId: null } : v);
      if (connectionRef.current?.open) connectionRef.current.send({ type: 'choose', playerId: null }); else kickRef.current();
    },
    change,
    reconnect: () => setRetry(r => r + 1),
    leave: () => { setChoice(null); setView(null); setStatus('idle'); setError(''); },
    started: Boolean(choice), role: choice?.role,
  };
}
