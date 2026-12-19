# Lane C notes (web/)

Devlog and agent notes live in `DEVLOG.md` and `AGENTS.md`. This file holds overlaps,
things to pass to other lanes, deploy steps, wording questions for Glory, and choices made.

## Overlap log
- 2026-12-19 (day 2 start): `git fetch` + GitHub read. No open pull requests and no open issues touch `web/`.
  PRs 2 to 6 are closed; their work is on `main` through merge `8c9913b`.
- Landing check: `web/vercel.json`, `web/src/deployConfig.test.ts` and a `web/.env.example` without an
  onrender.com address are all on `origin/main`, so there was nothing to land.

## For other lanes
- **Lane A (contract):** after each redeploy send Musty the new contract ID, the Soroban RPC address and the
  network passphrase (all Testnet). They go into settings 2 to 4 below. No web code change is needed.
- **Lane B (server, no owner yet):** send the live API address. Then set `CORS_ORIGIN` on the API to
  **the deployed web URL exactly as the browser shows it** (scheme + host, no path, no trailing slash, e.g.
  `https://<project>.vercel.app` or `https://<project>.pages.dev`). Today it is `*` (any origin).
  Redeploy the API after changing it.
- **Server (optional):** `/api/status` already reports `vaultContractId`; keep that field so the web
  settings override stays optional.

## Settings (web/.env.example is the source of truth)
`web/scripts/checkSettings.mjs` (`npm -w web run check:settings`, also run by a vitest test) fails if this list,
`web/.env.example` and `web/src` do not name the same settings. Nothing is hardcoded in `web/src`
(guarded by `web/src/noHardcodedSettings.test.ts`). All values are public: never put a secret in them.

| Order | Setting | From | Used for |
|---|---|---|---|
| 1 | `VITE_API_BASE_URL` | Lane B (live API address) | every `/api/*` call |
| 2 | `VITE_VAULT_CONTRACT_ID` | Lane A (new ID after a redeploy) | the Soroban Vault pill; optional, falls back to the ID the API reports |
| 3 | `VITE_SOROBAN_RPC_URL` | Lane A | reserved for direct contract calls (not used by the UI yet) |
| 4 | `VITE_NETWORK_PASSPHRASE` | Lane A | reserved for direct contract calls (not used by the UI yet) |

## Deploy steps (web/) — Musty does the account and deploy parts
Order matters: the web deploy waits until the API is live, because the settings are baked into the build.

**Get first:** from Lane B the live API address (setting 1); from Lane A the contract ID, RPC address and
network passphrase (settings 2 to 4). Without Lane A's values you can still deploy: leave 2 to 4 empty.

1. Lane B deploys the API (Render, see `render.yaml`) and shares its public address.
2. Create the web project (below) and set the four settings in the order of the table.
3. Deploy, note the web URL, and give it to Lane B for `CORS_ORIGIN` (see "For other lanes").
4. After a contract redeploy or a new API address: change the setting(s) and redeploy. No code change.

### Vercel
1. New Project -> import `TheHydratedPelicanCoder/orbit-pay`.
2. Root Directory: `web`. Framework preset: Vite (also set by `web/vercel.json`).
   Leave "Include source files outside of the Root Directory" on (the lockfile is at the repo root).
3. Environment Variables (Production and Preview): the four settings above.
4. Deploy. Redeploy after any change (settings are read at build time).

### Cloudflare Pages
1. Workers & Pages -> Create -> Pages -> connect the repo.
2. Root directory: `web`. Build command: `npm run build`. Build output directory: `dist`.
3. Environment variables (Production and Preview): the four settings above.
   Use Node 20 or later (set `NODE_VERSION=22` if needed).
4. Deploy. With no `404.html`, Pages serves `index.html` for unknown paths, so no redirect file is needed.

### After deploying (check in an incognito window)
- Page loads with no console errors and the header shows the merchant account (not "Offline").
- 1-click fund -> Run Paid Call -> Start Live Stream -> cap guard -> Revoke work.
- Then give Lane B the web URL for `CORS_ORIGIN`.

## Choices made (logged, not mine to decide)
- Contract ID, RPC address, network passphrase and API address come only from `VITE_` settings
  (`web/src/config.ts`). RPC address and passphrase are listed but unused by the UI today.
- `VITE_VAULT_CONTRACT_ID`, when set, wins over the ID reported by the API; empty falls back to the API's ID.
- Product name: `README.md` on `origin/main` still shows OrbitPay, so the name stays OrbitPay. When Glory picks the new name, change `PRODUCT_NAME` in `web/src/brand.ts` (one line). The UI has no footer, so none was added.
