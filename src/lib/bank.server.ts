import { getCookie, setCookie, getRequestUrl, getRequestHeader, setResponseHeader } from '@tanstack/react-start/server';
import { supabaseAdmin as db } from '@/integrations/supabase/client.server';
import type { BankState, RoomView } from './bank-model';
const COOKIE = 'euro-bank-session';
export async function hashToken(token: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), v => v.toString(16).padStart(2, '0')).join('');
}
export function checkOrigin() {
  setResponseHeader('Cache-Control', 'no-store');
  const origin = getRequestHeader('origin');
  const url = getRequestUrl();
  if (origin && origin !== url.origin) throw new Error('Nieprawidłowe źródło żądania.');
}
export async function createSession(roomId: string, role: 'host' | 'player', playerId: string | null = null) {
  const token = crypto.randomUUID() + crypto.randomUUID();
  const { error } = await db.from('bank_sessions').insert({ room_id: roomId, role, player_id: playerId, token_hash: await hashToken(token) });
  if (error) throw new Error('Ten gracz jest już wybrany na innym urządzeniu.');
  setCookie(COOKIE, token, { httpOnly: true, secure: getRequestUrl().protocol === 'https:', sameSite: 'lax', path: '/', maxAge: 90 * 86400 });
}
export async function sessionRoom() {
  checkOrigin();
  const token = getCookie(COOKIE);
  if (!token) return null;
  const { data: session } = await db.from('bank_sessions').select('room_id,role,player_id').eq('token_hash', await hashToken(token)).gt('expires_at', new Date().toISOString()).maybeSingle();
  if (!session) return null;
  const { data: room } = await db.from('bank_rooms').select('id,code,state,version').eq('id', session.room_id).single();
  if (!room) return null;
  return { room, session };
}
export function toView(data: NonNullable<Awaited<ReturnType<typeof sessionRoom>>>): RoomView {
  const state = data.room.state as unknown as BankState;
  const role = data.session.role === 'host' ? 'host' : 'player';
  return { code: data.room.code, role, playerId: data.session.player_id, version: data.room.version,
    state: role === 'host' || !data.session.player_id ? state : {
      players: state.players.filter(p => p.id === data.session.player_id),
      history: state.history.filter(h => h.changes.some(c => c.id === data.session.player_id)),
    } };
}