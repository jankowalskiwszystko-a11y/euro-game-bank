<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Multiplayer uses dynamically imported PeerJS/WebRTC with public signalling; game state stays in host localStorage and is never sent to Cloud, because the host device owns the game.
- Shared game rules live in bank-model; only the host applies actions, while peers receive filtered personal state and may only select a player.
- A fixed project-specific signalling peer identity connects the single host automatically; there is no room-code workflow, and a second concurrent host must be rejected.
- Field-counting rules live in src/lib/board.ts and run through bank-model's 'board' action, so only the host applies them.
- Physical board geometry lives in src/lib/board-layout.ts separately from game rules, so rendering preserves the photographed corners without changing field numbers or saved games.
- Three connection systems coexist, chosen on the entry screen, sharing the same host localStorage game: use-bank-room (old, frozen), use-bank-room-v2 (PeerJS) and use-bank-room-db (default), so the user can fall back while testing on real devices.
- use-bank-room-db syncs through the user's own Supabase on Vercel (VITE_SUPABASE_* env there; table public.game_rooms row 'main' + realtime broadcast/presence on channel bank-room-main), because P2P links kept dropping; the host still alone applies actions.
- Mobile game (/mobile) rules live in src/lib/mobile-game.ts (pure, saved in localStorage 'mobile-game-v1'), separate from bank-model, so the digital game never touches the physical-board bank state.
- Mobile game bots decide in src/lib/mobile-game.ts botStep (pure, tested); the route only schedules them with timeouts, so the later network mode can run bots on one device.
- use-bank-room-db opens a fresh Supabase client per connection attempt and a watchdog rebuilds a link that stays down, because reusing the client returns the dead channel of the same name and reconnects hang forever.
