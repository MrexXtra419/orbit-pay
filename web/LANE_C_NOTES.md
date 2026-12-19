# Lane C notes (web/)

Devlog and agent notes now live in `DEVLOG.md` and `AGENTS.md`. This file only holds
things to pass to other lanes and deploy steps.

## Needs from other lanes
- Lane B: confirm the real Render URL once the API is live (it was hardcoded in `web/.env.example`).
- Lane B: when the API is live, set `CORS_ORIGIN` to the deployed web URL (currently any origin is allowed).

## Deploy steps (web/) — Musty does the account and deploy parts

Order matters: the web deploy waits until the API is live, because the API URL is baked
into the web build.

0. Lane B deploys the API (Render, see `render.yaml`) and shares its public URL.
1. Once the web URL is known, Lane B sets `CORS_ORIGIN` on the API to that web URL
   (today it is `*`, i.e. any origin). Redeploy the API after changing it.

### Vercel
1. New Project -> import `TheHydratedPelicanCoder/orbit-pay`.
2. Root Directory: `web`. Framework preset: Vite (also set by `web/vercel.json`).
   Leave "Include source files outside of the Root Directory" on (the lockfile is at the repo root).
3. Environment Variable: `VITE_API_BASE_URL` = the live API URL (Production and Preview).
4. Deploy. If you change the variable later, redeploy (it is read at build time).

### Cloudflare Pages
1. Workers & Pages -> Create -> Pages -> connect the repo.
2. Root directory: `web`. Build command: `npm run build`. Build output directory: `dist`.
3. Environment variable (Production and Preview): `VITE_API_BASE_URL` = the live API URL.
   Use Node 20 or later (set `NODE_VERSION=22` if needed).
4. Deploy. With no `404.html`, Pages serves `index.html` for unknown paths, so no redirect file is needed.

### After deploying (check in an incognito window)
- Page loads with no console errors and the header shows the merchant account (not "Offline").
- 1-click fund -> Run Paid Call -> Start Live Stream -> cap guard -> Revoke work.
- Then give Lane B the web URL for `CORS_ORIGIN`.

### Build check (run in this task)
`VITE_API_BASE_URL=https://api.placeholder.example npm -w web run build` built OK and the
placeholder URL was found in `dist/assets/*.js`. Without the variable the build also works,
but the app then calls `/api` on its own origin, which only works behind the Vite dev proxy.
