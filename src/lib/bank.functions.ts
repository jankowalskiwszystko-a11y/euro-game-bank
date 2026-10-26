import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { applyAction, emptyBank, requireHost } from './bank-model';
const actionSchema = z.object({ type: z.enum(['add','remove','op','start','transfer','undo','reset']), playerId: z.string().optional(), targetId: z.string().optional(), amount: z.number().int().min(-100000000).max(100000000).optional(), name: z.string().max(40).optional(), entryId: z.string().optional() });
export const readRoom = createServerFn({ method: 'POST' }).handler(async () => {
  const { sessionRoom, toView } = await import('./bank.server');
  const result = await sessionRoom();
  return result ? toView(result) : null;
});
export const createRoom = createServerFn({ method: 'POST' }).handler(async () => {
  const { checkOrigin, createSession } = await import('./bank.server');
  checkOrigin();
  const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const code = Array.from(bytes, b => alphabet[b % alphabet.length]).join('');
  const { data, error } = await db.from('bank_rooms').insert({ code, state: emptyBank() }).select('id').single();
  if (error || !data) throw new Error('Nie udało się utworzyć gry. Spróbuj ponownie.');
  await createSession(data.id, 'host');
  return { code };
});
export const joinRoom = createServerFn({ method: 'POST' }).inputValidator(z.object({ code: z.string().trim().toUpperCase().regex(/^[A-Z2-9]{8}$/) })).handler(async ({ data }) => {
  const { checkOrigin, createSession } = await import('./bank.server');
  checkOrigin();
  const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
  const { data: room } = await db.from('bank_rooms').select('id').eq('code', data.code).maybeSingle();
  if (!room) throw new Error('Nie znaleziono gry. Sprawdź kod hosta.');
  await createSession(room.id, 'player');
  return { ok: true };
});
export const choosePlayer = createServerFn({ method: 'POST' }).inputValidator(z.object({ playerId: z.string() })).handler(async ({ data }) => {
  const { sessionRoom, hashToken } = await import('./bank.server');
  const current = await sessionRoom();
  if (!current || current.session.role !== 'player') throw new Error('Najpierw dołącz do gry.');
  const { players } = current.room.state as unknown as ReturnType<typeof emptyBank>;
  if (!players.some(p => p.id === data.playerId)) throw new Error('Gracz nie jest już w grze.');
  const { getCookie } = await import('@tanstack/react-start/server');
  const token = getCookie('euro-bank-session');
  if (!token) throw new Error('Dołącz ponownie do gry.');
  const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
  const { error } = await db.from('bank_sessions').update({ player_id: data.playerId }).eq('token_hash', await hashToken(token));
  if (error) throw new Error('Ten gracz jest już wybrany. Wybierz swoje imię.');
  return { ok: true };
});
export const changeBank = createServerFn({ method: 'POST' }).inputValidator(actionSchema).handler(async ({ data }) => {
  const { sessionRoom } = await import('./bank.server');
  const current = await sessionRoom();
  if (!current) throw new Error('Wróć do swojej gry.');
  requireHost(current.session.role);
  const next = applyAction(current.room.state as unknown as ReturnType<typeof emptyBank>, data);
  const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
  const { data: saved, error } = await db.rpc('bank_save_state', { p_room: current.room.id, p_version: current.room.version, p_state: next });
  if (error || !saved) throw new Error('Gra się zmieniła. Spróbuj ponownie.');
  if (data.type === 'remove') await db.from('bank_sessions').update({ player_id: null }).eq('room_id', current.room.id).eq('player_id', data.playerId ?? '');
  return { ok: true };
});
export const leaveRoom = createServerFn({ method: 'POST' }).handler(async () => {
  const { checkOrigin, hashToken } = await import('./bank.server');
  checkOrigin();
  const { getCookie, deleteCookie } = await import('@tanstack/react-start/server');
  const token = getCookie('euro-bank-session');
  if (token) {
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    await db.from('bank_sessions').delete().eq('token_hash', await hashToken(token)).eq('role', 'player');
  }
  deleteCookie('euro-bank-session', { path: '/' });
  return { ok: true };
});