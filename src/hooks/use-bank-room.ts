import { useCallback, useEffect, useRef, useState } from 'react';
import type { Peer, DataConnection } from 'peerjs';
import { applyAction, emptyBank, requireHost, type Action, type BankState, type RoomView } from '@/lib/bank-model';
const STATE_KEY = 'biznes-bank-v1';
type Choice = { role: 'host' | 'player' };
const ROOM_ID = 'euro-bank-a9928e88-f4a6-476d-a5e3-6b8a27dcfd62';
type Wire = { type: 'choose' | 'ready'; playerId?: string };
export function playerView(state: BankState, playerId: string | null): BankState {
  return playerId ? { players: state.players.filter(p => p.id === playerId), history: state.history.filter(h => h.changes.some(c => c.id === playerId)) }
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

  useEffect(() => {
    setSavedHost(Boolean(localStorage.getItem(STATE_KEY)));

  }, []);
  const broadcast = useCallback(() => {
    for (const client of clients.current.values()) {
      if (client.connection.open) client.connection.send({ type: 'view', view: { code: codeRef.current, role: 'player', playerId: client.playerId, version: Date.now(), state: playerView(stateRef.current, client.playerId) } });
    }
    setConnections(Array.from(clients.current.values()).flatMap(c => c.playerId ? [c.playerId] : []));
  }, []);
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
          stateRef.current = stored ? { players: stored.players ?? [], history: (stored.history ?? []).map((h: any) => h.changes ? h : { ...h, kind: 'op', changes: [{ id: h.playerId, amount: h.amount }], label: h.name }) } : emptyBank();
        } catch { stateRef.current = emptyBank(); }
        const code = ROOM_ID;
        codeRef.current = code;
        setView({ code, role: 'host', playerId: null, state: stateRef.current, version: 0 });
        peer = new PeerClass(ROOM_ID);
        peer.on('connection', connection => {
          connection.on('open', () => {
            clients.current.set(connection.peer, { connection, playerId: null });
            broadcast();
          });
          connection.on('data', raw => {
            const message = raw as Partial<Wire>;
            const client = clients.current.get(connection.peer);
            if (!client) return;
            if (message.type === 'ready') { broadcast(); return; }
            if (message.type !== 'choose' || typeof message.playerId !== 'string') return;
            if (!stateRef.current.players.some(p => p.id === message.playerId)) return;
            if (Array.from(clients.current.values()).some(c => c !== client && c.playerId === message.playerId)) {
              connection.send({ type: 'error', message: 'Ten gracz jest już połączony. Wybierz swoje imię.' }); return;
            }
            client.playerId = message.playerId;
            broadcast();
          });
          const remove = () => { clients.current.delete(connection.peer); broadcast(); };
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
        connection.on('open', () => { connection.send({ type: 'ready' }); });
        connection.on('data', raw => {
          const data = raw as { type?: string; view?: RoomView; message?: string };
          if (data.type === 'view' && data.view) {
            clearTimeout(timeout); setStatus('online'); setError('');
            setView(data.view);
            if (!data.view.playerId) {
              const saved = localStorage.getItem(`euro-player-${ROOM_ID}`);
              if (saved && data.view.state.players.some(p => p.id === saved)) connection.send({ type: 'choose', playerId: saved });
            }
          } else if (data.type === 'error') { setError(data.message ?? 'Nie udało się wybrać gracza.'); localStorage.removeItem(`euro-player-${ROOM_ID}`); }
        });
        connection.on('close', () => { setStatus('offline'); setError('Połączenie z tabletem zostało przerwane.'); });
        connection.on('error', () => { setStatus('offline'); setError('Nie można połączyć się z tabletem.'); });
      });
      peer.on('disconnected', () => { setStatus('offline'); if (choice.role === 'host') peer?.reconnect(); });
      peer.on('error', err => { setStatus('offline'); setError(err.type === 'unavailable-id' ? 'Host jest już otwarty na innym urządzeniu. Wybierz rolę gracza albo zamknij drugiego hosta.' : err.type === 'peer-unavailable' ? 'Otwórz grę jako host na tablecie, a potem połącz ponownie.' : 'Połączenie niedostępne. Spróbuj tej samej sieci Wi-Fi i połącz ponownie.'); });
    };
    void setup().catch(() => { setStatus('offline'); setError('Nie udało się uruchomić połączenia.'); });
    return () => { clearTimeout(timeout); cancelled = true; connectionRef.current?.close(); peer?.destroy(); clients.current.clear(); setConnections([]); };
  }, [choice, retry, broadcast]);
  const change = (action: Action) => {
    try {
      requireHost(choice?.role ?? '');
      const next = applyAction(stateRef.current, action);
      localStorage.setItem(STATE_KEY, JSON.stringify(next));
      stateRef.current = next;
      if (action.type === 'remove') for (const c of clients.current.values()) if (c.playerId === action.playerId) c.playerId = null;
      setView(v => v ? { ...v, state: next, version: v.version + 1 } : v);
      broadcast(); setError('');
      return true;
    } catch (e) { setError(e instanceof Error ? e.message : 'Nie udało się zapisać operacji.'); return false; }
  };
  return { view, status, error, connections, savedHost,
    host: () => setChoice({ role: 'host' }),
    join: () => { setView(null); setChoice({ role: 'player' }); },
    choose: (playerId: string) => { if (!view || !connectionRef.current?.open) return; localStorage.setItem(`euro-player-${view.code}`, playerId); connectionRef.current.send({ type: 'choose', playerId }); setError(''); },
    change,
    reconnect: () => setRetry(r => r + 1),
    leave: () => { setChoice(null); setView(null); setStatus('idle'); setError(''); },
    started: Boolean(choice), role: choice?.role,
  };
}