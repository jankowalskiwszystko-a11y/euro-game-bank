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
- Two connection systems coexist: use-bank-room (old, frozen) and use-bank-room-v2 (new work) with separate signalling identities but the same saved host game, chosen on the entry screen, so the user can fall back while testing on real devices.
