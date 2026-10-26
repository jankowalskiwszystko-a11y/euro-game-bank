CREATE TABLE public.bank_rooms (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 code text NOT NULL UNIQUE,
 state jsonb NOT NULL DEFAULT '{"players":[],"history":[]}'::jsonb,
 version integer NOT NULL DEFAULT 0,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.bank_rooms TO service_role;
ALTER TABLE public.bank_rooms ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.bank_sessions (
 token_hash text PRIMARY KEY,
 room_id uuid NOT NULL REFERENCES public.bank_rooms(id) ON DELETE CASCADE,
 role text NOT NULL CHECK (role IN ('host','player')),
 player_id text,
 expires_at timestamptz NOT NULL DEFAULT now() + interval '90 days'
);
GRANT ALL ON public.bank_sessions TO service_role;
ALTER TABLE public.bank_sessions ENABLE ROW LEVEL SECURITY;
CREATE INDEX bank_sessions_room_idx ON public.bank_sessions(room_id);
CREATE UNIQUE INDEX bank_sessions_player_idx ON public.bank_sessions(room_id,player_id) WHERE player_id IS NOT NULL;
CREATE FUNCTION public.bank_save_state(p_room uuid, p_version integer, p_state jsonb) RETURNS boolean LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 UPDATE public.bank_rooms SET state=p_state, version=version+1 WHERE id=p_room AND version=p_version;
 RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION public.bank_save_state(uuid,integer,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.bank_save_state(uuid,integer,jsonb) TO service_role;