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

## Wording for Glory
Every place in `web/` where the UI mentions mainnet, audits or auditors. **No wording was changed.**
Glory's decision is not in `DEVLOG.md` or `AGENTS.md` on `main` as UI wording. The closest rule is
`AGENTS.md` invariant 1: payments are Testnet-only, and read-only Horizon telemetry and the On-Chain Account
Auditor "may read Mainnet or Testnet safely". Two options are given per place: keep the claim, or say Testnet only.
Pick one for the whole list and Musty applies it (a one-commit change). If Testnet only wins, the API (Lane B)
must also stop offering Mainnet reads (`stellar:pubnet` value in `web/src/components/EndpointsCard.tsx`).

How the list is counted (and tested by `web/src/wordingList.test.ts`): lines in non-test `web/src/**/*.ts(x)` and
`web/index.html` that contain the whole word mainnet, audit, audits, auditor or auditing outside identifiers
(not preceded by `.`, `-`, `/` or a letter, not followed by `?`, `-`, `/`, a letter or `.word`).
Code identifiers (`auditTarget`, `lastRun.data.audit`, the `stellar:pubnet` value) are not UI text and are not listed.

1. `web/src/components/Inspector.tsx:91` · text: `Run any paid endpoint above to inspect live Stellar Mainnet telemetry, SDEX`
   - Keep the claim: unchanged, or add 'read-only': '...inspect live Stellar Mainnet telemetry (read-only), SDEX'
   - Say Testnet only: Run any paid endpoint above to inspect live Stellar Testnet telemetry, SDEX (the API would also have to read Testnet)
2. `web/src/components/Inspector.tsx:92` · text: `orderbook depth, or a real on-chain account security audit.`
   - Keep the claim: unchanged
   - Say Testnet only: ...or a real Testnet account security audit.
3. `web/src/components/Inspector.tsx:144` · text: `<div className="label">Mainnet Ledger</div>`
   - Keep the claim: unchanged, or 'Mainnet Ledger (read-only)'
   - Say Testnet only: Testnet Ledger (only if the API's market brief reads Testnet)
4. `web/src/components/EndpointsCard.tsx:41` · text: `<Activity size={17} /> 3. Metered Stellar APIs (Live Mainnet &amp; Testnet Data)`
   - Keep the claim: unchanged, or '3. Metered Stellar APIs (Read-only Mainnet Data, Testnet Payments)'
   - Say Testnet only: 3. Metered Stellar APIs (Testnet Only)
5. `web/src/components/EndpointsCard.tsx:55` · text: `Pulls live Mainnet Horizon ledger throughput, fee percentiles, and XLM/USDC SDEX`
   - Keep the claim: unchanged, or 'Reads live Mainnet Horizon ledger throughput (read-only), ...'
   - Say Testnet only: Pulls live Testnet Horizon ledger throughput, fee percentiles, and XLM/USDC SDEX
6. `web/src/components/EndpointsCard.tsx:66` · text: `{ prompt: 'Live Stellar Mainnet throughput & XLM/USDC liquidity' },`
   - Keep the claim: unchanged (text sent to the API as the prompt)
   - Say Testnet only: Live Stellar Testnet throughput & XLM/USDC liquidity
7. `web/src/components/EndpointsCard.tsx:100` · text: `<span className="badge warn">cap test / auditor</span>`
   - Keep the claim: unchanged
   - Say Testnet only: cap test / Testnet auditor
8. `web/src/components/EndpointsCard.tsx:103` · text: `<h3 style={{ marginTop: 8 }}>On-Chain Account Auditor</h3>`
   - Keep the claim: unchanged
   - Say Testnet only: Testnet Account Auditor
9. `web/src/components/EndpointsCard.tsx:105` · text: `Audits any Stellar <span className="mono">G...</span> address (signers, thresholds,`
   - Keep the claim: unchanged
   - Say Testnet only: Audits any Stellar Testnet G... address (signers, thresholds,
10. `web/src/components/EndpointsCard.tsx:110` · text: `aria-label="Stellar address to audit"`
   - Keep the claim: unchanged
   - Say Testnet only: Stellar Testnet address to audit
11. `web/src/components/EndpointsCard.tsx:124` · text: `<option value="stellar:testnet">Audit on Testnet</option>`
   - Keep the claim: unchanged
   - Say Testnet only: Audit on Testnet (unchanged)
12. `web/src/components/EndpointsCard.tsx:125` · text: `<option value="stellar:pubnet">Audit on Mainnet</option>`
   - Keep the claim: unchanged, or 'Audit on Mainnet (read-only)'
   - Say Testnet only: remove the option (and the pubnet value in the same file)
13. `web/src/components/EndpointsCard.tsx:137` · text: `'On-Chain Account Auditor'`
   - Keep the claim: unchanged
   - Say Testnet only: Testnet Account Auditor
14. `web/src/components/EndpointsCard.tsx:142` · text: `{busy === '/api/ai/deep-audit' ? 'Auditing...' : 'Run Audit / Test Cap'}`
   - Keep the claim: unchanged
   - Say Testnet only: unchanged (generic verb)
15. `web/src/App.tsx:312` · text: `<Activity size={13} /> Live Mainnet Telemetry &amp; On-Chain Account Auditor`
   - Keep the claim: unchanged, or 'Live Mainnet Telemetry (read-only) & On-Chain Account Auditor'
   - Say Testnet only: Live Testnet Telemetry & Testnet Account Auditor
16. `web/index.html:8` · text: `content="%PRODUCT_NAME%: Stellar MPP (HTTP 402) micropayments for AI agents, with a live wire inspector, spending-cap policy guard and on-chain account auditor."`
   - Keep the claim: unchanged
   - Say Testnet only: ...and Testnet account auditor.
