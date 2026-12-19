# Lane C notes (web/)

Devlog and agent notes now live in `DEVLOG.md` and `AGENTS.md`. This file only holds
things to pass to other lanes and deploy steps.

## Needs from other lanes
- Lane B: confirm the real Render URL once the API is live (it was hardcoded in `web/.env.example`).
- Lane B: when the API is live, set `CORS_ORIGIN` to the deployed web URL (currently any origin is allowed).
