# Lane C notes (web/)

Devlog and agent notes live in `DEVLOG.md` and `AGENTS.md`. This file holds overlaps,
things to pass to other lanes, deploy steps, wording questions for Glory, and choices made.

## Overlap log
- 2026-12-19 (day 2 start): `git fetch` + GitHub read. No open pull requests and no open issues touch `web/`.
  PRs 2 to 6 are closed; their work is on `main` through merge `8c9913b`.
- 2026-12-19 (day 3 start): `git fetch` + GitHub read. Only open pull request is #8 (mine, `musty/lane-c-day-2` -> `main`,
  tip `9c4b834`, CI green, no reviews or comments). No open issues. `main` unchanged at `8c9913b`. Nothing else touches `web/`.
- Day 3 checks: `git diff origin/main -- AGENTS.md` shows 3 added lines and 0 removed, all in the Lane C note.
  `README.md` on `origin/main` still says OrbitPay, so `web/src/brand.ts` is unchanged (the name test still passes).
- Day 3 start: `git fetch` + GitHub read. No open pull requests. PRs 8 and 9 are merged; `main` was `d7d3e62`.
- Landing check: `web/vercel.json`, `web/src/deployConfig.test.ts` and a `web/.env.example` without an
  onrender.com address are all on `origin/main`, so there was nothing to land.

- Day 4 start: `git fetch` + GitHub read (REST, read only). No open pull requests and no open issues, so there are no review comments to list.
  PRs 10 and 11 are merged; `origin/main` is `994bfd2`. Session account: `MrexXtra419`, repo `TheHydratedPelicanCoder/orbit-pay`.
  Baseline on `994bfd2` (Node v22.23.5, npm 10.9.9): `npx -w web tsc -b` exit 0; `npm run build` OK;
  `npm -w web test` 23 files / 83 tests passed; `npm -w web run check:settings` in sync (4 settings);
  `npm test` (after build) mpp-core 15/15 pass, server 17/17 pass, 0 failed, 0 skipped.
- Day 5 start: `git fetch` + GitHub read (REST, read only). No open pull requests and no open issues, so no comments to list. PR 12 is merged (`c64fa3d`).
  `origin/main` moved to `68b14e1` (Glory: root `README.md`, root `package.json`, `server/package.json`, `server/scripts/dev.mjs`; nothing in `web/`).
  Session account `MrexXtra419`. Baseline on `68b14e1` (Node v22.23.5): `npx -w web tsc -b` exit 0; `npm run build` OK;
  `npm -w web test` 28 files / 117 tests passed; `npm -w web run check:settings` in sync; `npm test` (after build) mpp-core 15/15, server 17/17, 0 failed, 0 skipped.
- Day 6 start: `git fetch` + GitHub read (REST, read only). No open pull requests and no open issues touching `web/`, so no comments to list. PR 13 is merged;
  `origin/main` is `7aa2c31`. Session account `MrexXtra419`, repo `TheHydratedPelicanCoder/orbit-pay` (origin, not a fork). Branch `lane-c/day6-app-shell`.
  Baseline on `7aa2c31` (Node v22): `npx -w web tsc -b` exit 0; `npm run build` OK; `npm -w web test` 47 files / 224 tests passed;
  `npm -w web run check:settings` in sync; `npm test` (after build) mpp-core 15/15, server 17/17, 0 failed, 0 skipped.
- Day 8 start: no open PRs, issue 17 is not web/ (read only; session account `MrexXtra419`, branch `lane-c/day8-ui-polish`).

## For other lanes
- **Glory (root README, ready to paste, from the day 4 judge run-through).** Replace README steps "1. Install & Run" with:
  ```
  ### 1. Install & Run
  Requires Node.js 22 (>= 20 works) and npm.
  npm install
  npm run build          # builds packages/mpp-core; the API cannot start without it
  NODE_ENV=development npm run dev
  ```
  (`NODE_ENV=development` is needed because the API refuses to start without explicit `CORS_ORIGIN` and `MPP_SECRET_KEY`;
  in development it creates a Friendbot-funded Testnet merchant, so the machine must reach `friendbot.stellar.org`.)
  Use the real button names in "2. Verify": "Start Live Stream", "Run Audit / Test Cap" (`web/src/components/EndpointsCard.tsx:134,148`).
  Add this section (the README has none; it is a judging requirement):
  ```
  ## What is unfinished or mocked
  - Payments are Stellar Testnet only. Mainnet is read-only (market telemetry and the account auditor).
  - The web dashboard never signs or holds keys; the API funds and pays for the demo agent.
  - Gateway state (agents, policies, replay locks) is in memory and resets on restart; the hosted API sleeps when idle
    and the first call can take about a minute.
  - Web settings `VITE_SOROBAN_RPC_URL` and `VITE_NETWORK_PASSPHRASE` are reserved and not used by the UI yet.
  - Tests mock `fetch` and the network; live Testnet flows are verified by hand.
  ```
  Also point to `web/README.md` for the dashboard. Lines 5 and 9-11 still say OrbitPay.
- **Isaiah (Lane B), explorer links (day 4):** the web now builds every Stellar Expert link itself from the raw values the API returns
  (`merchantPublicKey`, `vaultContractId`, `receipts[].txHash`, stream chunk `txHash`, agent `publicKey`); the API's `explorerUrl` and
  `merchantExplorerUrl` fields are no longer read by the web (keep or drop them, no web change needed).
  Questions: (1) The API returns payment tx hashes (`receipts[].txHash`) but **no transaction hash for any vault contract call**, so the page
  can show none. Will the API return vault tx hashes? Until it does, none are linked or invented. (2) `/api/status` returns `vaultContractId`
  only if `ORBIT_VAULT_CONTRACT_ID` is set on Render (`render.yaml`, `sync: false`); if it is unset, the Vault pill and its link do not appear
  on the live site unless `VITE_VAULT_CONTRACT_ID` was set at build time. Please confirm it is set.
- **Lane A (contract):** after each redeploy send Musty the new contract ID, the Soroban RPC address and the
  network passphrase (all Testnet). They go into settings 2 to 4 below. No web code change is needed.
- **Lane B (server, no owner yet):** send the live API address. Then set `CORS_ORIGIN` on the API to
  **the deployed web URL exactly as the browser shows it** (scheme + host, no path, no trailing slash, e.g.
  `https://<project>.vercel.app` or `https://<project>.pages.dev`). Today it is `*` (any origin).
  Redeploy the API after changing it.
- **Lane B (text a user can see):** the server's default realm `orbitpay.local` (`server/src/mpp-middleware.ts`) shows up
  in the Wire Trace tab. Consider a StroopGate-based default.
- **Glory / whoever owns `.github/`:** CI runs `npm test`, which does not include the web tests. That is how a stale
  test name reached `main`. Consider adding `npm -w web test` and `npm -w web run check:settings` to the CI workflow.
- **Server (optional):** `/api/status` already reports `vaultContractId`; keep that field so the web
  settings override stays optional.
- **Glory / Isaiah (found in the day 6 judge dry run, not mine to change).** (1) In a sandbox with no route to `friendbot.stellar.org`, `npm run dev` on `main` starts the web app but the API exits at startup with
  `Fatal startup error: fetch failed (ENOTFOUND friendbot.stellar.org)` (no `STELLAR_RECIPIENT_PUBLIC_KEY` set, so it asks Friendbot for a merchant account). The README Quick Start does not mention this; one line
  ("needs internet access to Friendbot, or set `STELLAR_RECIPIENT_PUBLIC_KEY`") would help judges. (2) Server log lines still start with `[OrbitPay]` (old name).

## Rename sweep (day 3, product name StroopGate)
Grep used (repo root), count before and after the sweep:
`grep -rniE 'orbit ?pay' web --exclude-dir=node_modules --exclude-dir=dist --exclude=package-lock.json | wc -l` -> **13 on `main`** (12 once the health-check fix to `App.test.tsx` is in), **6 after the sweep**.
Same without this notes file and without tests (what a user or deployer can see): **2 before, 0 after**.
Guard: `web/src/renameSweep.test.tsx` fails if the old name is in `index.html`, the built page, any non-test source,
`public/`, `.env.example`, or the rendered dashboard (all inspector tabs). Mutation: putting it back in one place goes red.

Changed: the comment in `web/src/config.ts` and `web/.env.example` no longer name the product; test fixtures use
`Test Gateway`; `web/src/App.test.tsx` follows `PRODUCT_NAME` (it had the old name hardcoded and failed on `main`).

Old matches left in place, with reasons:
- `web/src/brand.test.tsx` (4 lines): assertions that the old name is absent. They are the guard, so they name it.
- `web/LANE_C_NOTES.md` (2 lines): history entries.
- Not matched by the grep but kept on purpose (package/folder/import names, per Glory): `@orbit-pay/web` in
  `web/package.json`, `@orbit-pay/server` in the SDK snippet (`web/src/components/Inspector.tsx:9`), and
  `realm="orbit-pay"` in the wire-inspector test fixtures (a sample header).

Questions for Glory (branding-looking names left unchanged):
1. The SDK tab shows `import ... from '@orbit-pay/server'`, so users read the old package name in the UI. Keep it (package name unchanged on purpose) or add a note?
2. `web/src/App.tsx:121` sends the agent label `Orbit Autonomous AI Agent` to the API when funding. It is not shown in the UI today. Rename it?
3. `README.md` still names `@orbit-pay/mpp-core` and `orbit-pay/`; fine if the package and folder names stay.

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
See **Deploy: Cloudflare Pages on a fork** below (tested recipe, fork sync, upload-from-a-computer path).

### After deploying (check in an incognito window)
- Page loads with no console errors and the header shows the merchant account (not "Offline").
- 1-click fund -> Run Paid Call -> Start Live Stream -> cap guard -> Revoke work.
- Then give Lane B the web URL for `CORS_ORIGIN`.

## Choices made (logged, not mine to decide)
- Contract ID, RPC address, network passphrase and API address come only from `VITE_` settings
  (`web/src/config.ts`). RPC address and passphrase are listed but unused by the UI today.
- `VITE_VAULT_CONTRACT_ID`, when set, wins over the ID reported by the API; empty falls back to the API's ID.
- Product name: StroopGate (Glory renamed it on `main`, `web/src/brand.ts`). To rename again, change `PRODUCT_NAME` in `web/src/brand.ts` (one line). The UI has no footer, so none was added.

## Wording for Glory
Every place in `web/` where the UI mentions mainnet, audits or auditors. **Glory's decision (relayed by Musty, day 3) is applied: 1 line changed (entry 4), 15 kept.**
Rule applied: keep a line if it describes what the app does today (read-only Mainnet reads, the auditor view,
an audit trail); use the Testnet-only line if it says or implies payments or funds on Mainnet, says Mainnet is
ready or live, or says the project has been audited; if a change would alter what a screen does (for example the
Mainnet toggle), leave it and list it as a question. Payments are Testnet-only (`AGENTS.md` invariant 1, which also
allows read-only Mainnet/Testnet telemetry and auditing). The API still offers a Mainnet option and it stays.

How the list is counted (and tested by `web/src/wordingList.test.ts`): lines in non-test `web/src/**/*.ts(x)` and
`web/index.html` that contain the whole word mainnet, audit, audits, auditor or auditing outside identifiers
(not preceded by `.`, `-`, `/` or a letter, not followed by `?`, `-`, `/`, a letter or `.word`).
Code identifiers (`auditTarget`, `lastRun.data.audit`, the `stellar:pubnet` value) are not UI text and are not listed.

Raw grep (includes code identifiers, so it is larger than the UI list):
`grep -rniE 'mainnet|audit' web/src web/index.html --include=*.ts --include=*.tsx --include=index.html | grep -v '\.test\.' | wc -l`
Raw grep count: 54 lines. UI-text list below: 16 entries (UI count tested by `web/src/wordingList.test.ts`,
decisions and the changed line tested by `web/src/wordingDecision.test.ts`).

1. `web/src/components/Inspector.tsx:103` · text: `Open the Run tab and run a paid call to inspect live Stellar Mainnet telemetry, SDEX`
   - Keep the claim: unchanged, or add 'read-only': '...inspect live Stellar Mainnet telemetry (read-only), SDEX'
   - Say Testnet only: Run any paid endpoint above to inspect live Stellar Testnet telemetry, SDEX (the API would also have to read Testnet)
   - Decision: keep — describes what the app does today: it reads live Mainnet telemetry (read-only). The Testnet-only line would be false while the market brief reads Mainnet.
2. `web/src/components/Inspector.tsx:104` · text: `orderbook depth, or a real on-chain account security audit.`
   - Keep the claim: unchanged
   - Say Testnet only: ...or a real Testnet account security audit.
   - Decision: keep — describes the account audit the auditor view returns; it is not a claim that the project was audited.
3. `web/src/components/Inspector.tsx:156` · text: `<div className="label">Mainnet Ledger</div>`
   - Keep the claim: unchanged, or 'Mainnet Ledger (read-only)'
   - Say Testnet only: Testnet Ledger (only if the API's market brief reads Testnet)
   - Decision: keep — labels a Mainnet ledger number the market brief reads (read-only); no payment or readiness claim.
4. `web/src/components/EndpointsCard.tsx:165` · text: `<p className="card-sub">(Testnet Payments; Mainnet &amp; Testnet Data)</p>`
   - Keep the claim: unchanged, or '3. Metered Stellar APIs (Read-only Mainnet Data, Testnet Payments)'
   - Say Testnet only: 3. Metered Stellar APIs (Testnet Payments; Mainnet & Testnet Data) (applied; the plain 'Testnet Only' version would misstate the Mainnet data)
   - Decision: Testnet-only — sits next to 'Metered' and 'Live Mainnet', so it can read as paid calls on Mainnet. Now says payments are Testnet and only the data is Mainnet. The shorter 'Testnet Only' line was not used because the screen still shows Mainnet data.
5. `web/src/components/EndpointsCard.tsx:115` · text: `'Pulls live Mainnet Horizon ledger throughput, fee percentiles, and XLM/USDC SDEX orderbook spread.',`
   - Keep the claim: unchanged, or 'Reads live Mainnet Horizon ledger throughput (read-only), ...'
   - Say Testnet only: Pulls live Testnet Horizon ledger throughput, fee percentiles, and XLM/USDC SDEX
   - Decision: keep — describes the read-only Mainnet Horizon read the market brief performs today.
6. `web/src/components/EndpointsCard.tsx:32` · text: `payload: { prompt: 'Live Stellar Mainnet throughput & XLM/USDC liquidity' },`
   - Keep the claim: unchanged (text sent to the API as the prompt)
   - Say Testnet only: Live Stellar Testnet throughput & XLM/USDC liquidity
   - Decision: keep — this is the prompt text sent to the API, not a UI claim; changing it would change the request.
7. `web/src/components/EndpointsCard.tsx:145` · text: `intent: 'cap test / auditor',`
   - Keep the claim: unchanged
   - Say Testnet only: cap test / Testnet auditor
   - Decision: keep — badge for the auditor view; no payment or readiness claim.
8. `web/src/components/EndpointsCard.tsx:41` · text: `label: 'On-Chain Account Auditor',`
   - Keep the claim: unchanged
   - Say Testnet only: Testnet Account Auditor
   - Decision: keep — feature name of the auditor view the app offers today.
9. `web/src/components/EndpointsCard.tsx:144` · text: `description: 'Audits any Stellar G... address (signers, thresholds, flags). Exceeds 0.50 XLM default cap!',`
   - Keep the claim: unchanged
   - Say Testnet only: Audits any Stellar Testnet G... address (signers, thresholds,
   - Decision: keep — describes what the auditor does today (reads any address).
10. `web/src/components/EndpointsCard.tsx:222` · text: `aria-label="Stellar address to audit"`
   - Keep the claim: unchanged
   - Say Testnet only: Stellar Testnet address to audit
   - Decision: keep — accessibility label for the audit address field; describes the field.
11. `web/src/components/EndpointsCard.tsx:240` · text: `<option value="stellar:testnet">Audit on Testnet</option>`
   - Keep the claim: unchanged
   - Say Testnet only: Audit on Testnet (unchanged)
   - Decision: keep — Testnet option; already accurate.
12. `web/src/components/EndpointsCard.tsx:241` · text: `<option value="stellar:pubnet">Audit on Mainnet</option>`
   - Keep the claim: unchanged, or 'Audit on Mainnet (read-only)'
   - Say Testnet only: remove the option (and the pubnet value in the same file)
   - Decision: keep — this is the Mainnet toggle: removing or rewording it would change what the screen does, so it stays and is listed as a question. It is read-only.
13. `web/src/components/EndpointsCard.tsx:149` · text: `runLabel: 'Run Audit / Test Cap',`
   - Keep the claim: unchanged
   - Say Testnet only: unchanged (generic verb)
   - Decision: keep — generic verb for the audit action (button label).
14. `web/src/components/EndpointsCard.tsx:150` · text: `busyLabel: 'Auditing...',`
   - Keep the claim: unchanged
   - Say Testnet only: unchanged (generic verb)
   - Decision: keep — generic verb for the audit action (progress label).
15. `web/src/App.tsx:446` · text: `<Activity size={13} /> Live Mainnet Telemetry &amp; On-Chain Account Auditor`
   - Keep the claim: unchanged, or 'Live Mainnet Telemetry (read-only) & On-Chain Account Auditor'
   - Say Testnet only: Live Testnet Telemetry & Testnet Account Auditor
   - Decision: keep — security-strip chip naming read-only Mainnet telemetry and the auditor feature; no payment, readiness or audited claim. A Testnet-only line would misstate the telemetry source.
16. `web/index.html:8` · text: `content="%PRODUCT_NAME%: Stellar MPP (HTTP 402) micropayments for AI agents, with a live wire inspector, spending-cap policy guard and on-chain account auditor."`
   - Keep the claim: unchanged
   - Say Testnet only: ...and Testnet account auditor.
   - Decision: keep — page description names the auditor as a feature, not an audit of the project.


### Questions for Isaiah and Glory
- **Isaiah / Glory:** the Mainnet option (`Audit on Mainnet`, entry 12, value `stellar:pubnet`) stays because it is a screen
  behavior, and the API still offers it. If the project ever goes Testnet-only, the API (Lane B) and this toggle must change together.
- **Glory:** 15 lines keep "Mainnet" wording because the Testnet-only version would be false while the market brief and
  auditor read Mainnet (read-only). If you want those lines to say "read-only" explicitly (for example
  "Live Mainnet Telemetry (read-only)"), say so and it is a one-commit text change.
- **Glory:** entry 4 changed to "(Testnet Payments; Mainnet & Testnet Data)". Say if you prefer different words.

## Deploy: Cloudflare Pages on a fork
Musty does the account and deploy parts. The API (Isaiah, Render) goes first; the web build needs its address.

**Recipe tested on day 3** in a fresh empty folder outside the repo: `git clone --depth 1 --branch main` of the repo
(`d7d3e62`), then `cd web`, `npm ci` (added 142 packages, hoisted into the repo-root `node_modules`; ~3 s), then
`VITE_API_BASE_URL=https://example.invalid npm run build` with no other setting in the environment
(`env -i`, Node v22.23.5). Result: built OK, `web/dist/` holds `index.html`, `assets/` and `favicon.svg`, the
`<title>` reads "StroopGate — Stellar MPP (HTTP 402) AI Agent Micropayments", and the example address was found in the
JS bundle. The temporary clone was deleted afterwards. Not tested: the Cloudflare dashboard itself (needs the account).

| Field | Value |
|---|---|
| Production branch | `main` (of your fork) |
| Root directory | `web` |
| Framework preset | Vite (or None with the commands below) |
| Install command | `npm ci` (tested from inside `web/`; it installs the whole workspace. Set it explicitly instead of relying on a default.) |
| Build command | `npm run build` (runs `tsc -b && vite build`) |
| Build output directory | `dist` (that is `web/dist`) |
| Node version | repo has `web/.nvmrc` = `22` (also Node 22 in `.github/workflows/ci.yml` and the `Dockerfile`; no `engines` field). Also set the variable `NODE_VERSION` = `22` to be safe. |

**Settings the build needs** (Settings -> Variables and Secrets, for Production and Preview; all public, never a secret):
- `VITE_API_BASE_URL` = the Render API address. **Required.** Without it the site calls `/api` on its own address and shows "API server offline".
- Optional, can stay unset: `VITE_VAULT_CONTRACT_ID`, `VITE_SOROBAN_RPC_URL`, `VITE_NETWORK_PASSPHRASE`
  (see the Settings table above; names must match `web/.env.example`).
- Do **not** set `NODE_ENV=production`: the install would skip dev dependencies and `tsc -b` fails
  (tested: `npm ci --omit=dev` then `npm run build` fails).
- Any change to a setting needs a new deployment (values are baked in at build time).

**Sync the fork before each deploy** (the fork must have the latest `main` of TheHydratedPelicanCoder/orbit-pay):
1. GitHub: open your fork -> "Sync fork" -> "Update branch". Or on a computer:
   `git remote add upstream https://github.com/TheHydratedPelicanCoder/orbit-pay` (once),
   `git fetch upstream`, `git checkout main`, `git merge upstream/main`, `git push origin main` (never force-push).
2. Pages deploys the fork's `main` on every push. Check the build log shows the commit you expect.

**Second path: build on a computer and upload the output folder** (no Git connection needed):
1. `git fetch origin && git checkout main && git pull`, then `npm ci`.
2. `VITE_API_BASE_URL=<Render address> npm -w web run build` (use `$env:VITE_API_BASE_URL="<address>"; npm -w web run build` in PowerShell).
3. Upload the `web/dist` folder: Cloudflare dashboard -> Workers & Pages -> Create -> Pages -> "Upload assets" (drag the
   folder), or `npx wrangler pages deploy web/dist --project-name <your-project>` after `npx wrangler login`
   (wrangler is fetched by `npx`; it is not a dependency of this repo). Not tested here: needs your account.
4. Repeat steps 1 to 3 for every update.

**After the deploy:** open the site in an incognito window (no console errors, header shows the merchant, not "Offline"),
then send the live web address to Isaiah so he can set `CORS_ORIGIN` on the API to exactly that address
(scheme and host, no path, no trailing slash).

## API wake-up check
Read only; **no behavior was changed.** Question: Render can put an idle API to sleep, and the first call after sleep can
take about a minute. What does a visitor see?

How the web app calls the API (all through `web/src/api.ts`):
- Every call is one `fetch` with **no timeout and no abort signal**: `web/src/api.ts:34` (`res = await fetch(apiUrl(path), init);`).
  The only limit is the browser's own, so a slow call simply stays pending.
- **No retry** on action calls. Network failures throw `web/src/api.ts:36` (`Could not reach the API server. Check your connection and try again.`);
  non-JSON replies throw `web/src/api.ts:21` (`Server returned an unreadable response`).
- The status poll is the only repeated call: `web/src/App.tsx:93` (`setInterval(fetchGatewayStatus, 8000)`). It does not wait for the
  previous poll, so during a long wake-up one more pending `/api/status` request is added every 8 s.

What a user sees, in order (assuming the host holds the first request until the API is awake; if it answers early with a 502/503
page or the connection fails, skip to the offline banner):
1. Page loads at once (static site). The Merchant pill shows `web/src/App.tsx:378` (`<strong>Booting... (the API may take up to a minute to wake up)</strong>`) and nothing else
   changes (the explanation was added on day 4), no timer, for as long as the first poll is pending (about a minute).
2. All buttons that need an agent stay disabled until an agent exists; "1-Click Fund" is clickable. Clicking it while the API sleeps shows
   `web/src/components/WalletCard.tsx:41` (`? 'Funding via Stellar Friendbot...'`) with every button disabled (busy) until the call ends. There is no
   cancel and no "still waiting" message.
3. If a poll fails (early 502/503, dropped connection), the amber banner `web/src/App.tsx:550` (`API server offline`) appears with
   "retrying…" and the pill reads Offline; it clears by itself on the first successful poll. This is accurate but reads like an outage, not a wake-up.
4. When the API wakes, the pending polls return, the pill shows the merchant address and the banner (if any) disappears.

### Questions
- **Smallest fix (DONE day 4, text only; Glory's OK still wanted because the visible text changed):** change `web/src/App.tsx:378` from `Booting...` to
  `Booting... (the API may take up to a minute to wake up)`, and extend the offline banner at `web/src/App.tsx:550` the same way.
  No logic change, no new state, no new dependency. Needs Glory's OK because it changes visible text.
- **Next smallest (logic):** give `web/src/api.ts:34` an abort timeout (for example 90 s) so a stuck call ends with a readable message instead of staying pending, and skip a poll while the previous one is still pending (`web/src/App.tsx:93`).
- **Outside web/ (for Isaiah or Glory):** keep the API warm (an uptime pinger on the server's health endpoint every few minutes, or a plan that does not sleep), and
  warm it by opening the status URL once before a demo or a judge visit. Not tested here: needs the real Render service.

## Judge run-through (day 4)
Done in a fresh empty folder outside the repo: `git clone --depth 1` of `main` (`994bfd2`), doing only what the root `README.md` says.
Node v22.23.5, npm 10.9.9, Linux sandbox, no `.env`, no `NODE_ENV`. The clone was deleted and every server stopped afterwards.
**Sandbox limit (not a project fault):** Node could not resolve `friendbot.stellar.org` (`ENOTFOUND`) and the proxy refused
`horizon-testnet.stellar.org` (HTTP 403), so every live Testnet step could not run here.

| # | Command (README line) | Exit | Result |
|---|---|---|---|
| 1 | `npm install` (README:34) | 0 | 298 packages; npm warns "2 high severity vulnerabilities" |
| 2 | `npm run dev` (README:35), fresh clone | web up, API crashed | Vite on :5173 answered 200. API died: `ERR_MODULE_NOT_FOUND: node_modules/@orbit-pay/mpp-core/dist/index.js` (from `server/src/index.ts`), so :4020 never listened |
| 3 | `npm test` (README:50), before any build | 1 | mpp-core 15 pass; server **3 tests, 0 pass, 3 fail** (same missing `dist/index.js`) |
| 4 | `npm run build` (not in the README; run as a workaround) | 0 | mpp-core, server and web built |
| 5 | `npm test`, after the build | 0 | mpp-core 15/15, server 17/17 (32 pass, 0 fail, 0 skipped) |
| 6 | `npm run dev`, after the build | web up, API crashed | `Error: CORS_ORIGIN must be set to explicit origin(s) outside development.` (`server/src/index.ts:66`) |
| 7 | `NODE_ENV=development npm run dev` | API crashed | tried to provision a merchant via Friendbot, then `TypeError: fetch failed` (`ENOTFOUND friendbot.stellar.org`): sandbox limit |
| 8 | `NODE_ENV=development STELLAR_RECIPIENT_PUBLIC_KEY=<fake test key> npm run dev` (my workaround) | up | gateway on 0.0.0.0:4020, `/health` returns 200 `{"status":"ok"}` |
| 9 | Chromium page load of `http://localhost:5173` with #8 running | 0 | title "StroopGate — Stellar MPP (HTTP 402) AI Agent Micropayments", all dashboard buttons present, no console errors, no failed requests |
| 10 | Click "1-Click Fund Testnet Agent Wallet" | n/a | wallet stays NOT FUNDED (Friendbot blocked here); paid call, stream, cap guard and revoke could not be tested |
| 11 | `npm run demo:cli` (README:56) | 1 | `ENOTFOUND friendbot.stellar.org` (sandbox limit) |

Not run: `cargo test` and `scripts/deploy-contract.ps1` (README:66-72; no Rust or Windows here), the hosted URLs.

### Findings
Other lanes (**these stop a judge from running the project, Musty was told**):
1. **Fresh clone: `npm run dev` leaves the API dead** (README:34-35). `packages/mpp-core/dist/` is not built after `npm install`, and the README never says to run `npm run build`. Owner: Glory (README) and Lane B (`packages/`). Fix options: a root `postinstall` or `predev` that builds mpp-core (`package.json:12`), or add `npm run build` to README:34.
2. **Fresh clone: `npm test` fails 3 of 3 server tests** (README:50), same cause. After `npm run build`: 32 of 32 pass. Fix: root `package.json:14` (a `pretest` build), or README order.
3. **API will not start without `.env` or `NODE_ENV=development`** (`server/src/index.ts:66`), but README:21 says it "auto-provisions a Testnet Merchant account on boot if `.env` is omitted". README:32-38 never mentions `.env.example` or `NODE_ENV`. Owner: Glory (README), Lane B (`server/src/index.ts:66,91`).
4. README:42-46 button names differ from the UI ("Start Stream" vs "Start Live Stream", `web/src/components/EndpointsCard.tsx:134`; "Test Cap Guard" vs "Run Audit / Test Cap", `EndpointsCard.tsx:148`). Owner: Glory (README). I could not check "Run Paid Call (0.25 XLM)" or the revoke button after funding.
5. README:5 and README:9-11 still say OrbitPay while the page says StroopGate; `render.yaml` and the `@orbit-pay` package names also keep the old name. Owner: Glory.
6. README:30 gives `Node >= 20` only; web pins 22 (`web/.nvmrc`). Node 22 worked. Minor. Owner: Glory.
7. README:70-72 offers the contract deploy only as PowerShell (`scripts/deploy-contract.ps1`); no POSIX script. Owner: Lane A (`scripts/`).
8. README:103 mentions `web/vercel.json` but the live site is Cloudflare Pages; README:93 and :95 cite "10/10 Rust tests" (not verified). Owner: Glory.
9. README has **no "what is unfinished or mocked" section** (a judging requirement). Ready-to-paste text is under "For other lanes".
Web-only:
10. **No web how-to-run**: there was no `web/README.md`, and nothing said what `VITE_API_BASE_URL` does. Fixed by Task 2 (`web/README.md`).
11. The header showed stray text "fetch failed" when Horizon was unreachable (seen once in the sandbox, maybe a sandbox artifact). Not investigated further; not fixed. Open for a later day.
12. `web/src/App.tsx:446` says "Live Mainnet Telemetry & On-Chain Account Auditor" next to the Testnet-only claim. Already decided by Glory on day 3 ("Wording for Glory", entry 15: keep). No change.

README checklist (`README.md` on `994bfd2`): what it does present (README:5, 11-23); who it is for partly (README:11, 27, no explicit audience line);
how to run present but broken on a fresh clone (findings 1-3); one demo command present (`npm run dev`, `npm run demo:cli`) but neither works as written on a fresh clone;
unfinished or mocked **missing**; contract ID and tx hashes present (README:95-102, not checked on-chain here).

## Explorer links (day 4)
Every link goes to `https://stellar.expert/explorer/testnet/{account|contract|tx}/<value>` (`web/src/explorer.ts`, rendered by
`web/src/components/ExplorerLink.tsx`) with `target="_blank"` and `rel="noopener noreferrer"`. Values come only from the API
(or `VITE_VAULT_CONTRACT_ID` for the contract). An empty value shows `—` and no link. Linked: merchant pill (account), Soroban Vault
pill (contract), settlement Ledger "Proof" and stream chunk hashes (tx), the agent's public key in the wallet card (account).
The Inspector and Wire Trace show no hash, contract ID or public key as text, so nothing is linked there.
Tests: `explorer.test.ts`, `ExplorerLink.test.tsx`, `Ledger.test.tsx`, `WalletCard.test.tsx`, `EndpointsCard.test.tsx`, `App.vault.test.tsx`.
Open (web-only, not fixed): on a 390 px phone the Ledger table scrolls sideways and the "Proof" (Stellar Expert) column is off-screen until the
table is scrolled (the Payer column is clipped; the table wrapper already has `overflow-x: auto`). Stream chunk links are visible. A later fix could hide Payer on narrow screens.
Line references in this file were moved to follow the code (`App.tsx` and `EndpointsCard.tsx` shifted by an import line, `WalletCard.tsx` by one).

## 90-second demo click path (day 4, notes only)
For the live site `https://stroopgate.pages.dev` (API: `https://orbitpay-mpp-gateway.onrender.com`; both addresses were given by Musty, they are not in the repo).
Every line ends with `[src: ...]`, the file and line (or command) that shows it; `web/src/demoPath.test.ts` checks the files, the line numbers and that each contract ID or hash exists at the cited line.

- **Before (about 2 minutes earlier):** open `https://orbitpay-mpp-gateway.onrender.com/health` once so the sleeping API wakes up; the first call can take about a minute. [src: `server/src/index.ts:104` (health route), `web/LANE_C_NOTES.md` "API wake-up check"]
- **0:00 to 0:10:** open the site. Header pills show `stellar:testnet`, the merchant account (a link to Stellar Expert), Settled XLM and the Soroban Vault pill if the API reports a contract. Until the API answers the merchant pill says "Booting... (the API may take up to a minute to wake up)". [src: `web/src/App.tsx:378`]
- **0:10 to 0:20:** click "1-Click Fund Testnet Agent Wallet" (Friendbot funds a Testnet agent, banner "Funded real Stellar Testnet agent ..."). [src: `web/src/components/WalletCard.tsx:42`, `web/src/App.tsx:134`]
- **0:20 to 0:35:** click "Run Paid Call" (0.25 XLM). The banner says "... settled 0.25 XLM on Stellar Testnet (Ledger #...)"; the Inspector opens "Live API Output". [src: `web/src/components/EndpointsCard.tsx:119`, `web/src/App.tsx:226`]
- **0:35 to 0:45:** open the "HTTP 402 Wire Trace" tab (402 challenge, policy check, settlement, receipt), then click "Stellar Expert" in the Settlement Ledger row: the link is built from the tx hash and opens the Testnet transaction in a new tab. [src: `web/src/components/Inspector.tsx:30`, `web/src/components/Ledger.tsx:62`, `web/src/explorer.ts`]
- **0:45 to 1:00:** click "Start Live Stream" (3 x 0.10 XLM); three chunks appear, each with a verified tx link. [src: `web/src/components/EndpointsCard.tsx:134`, `web/src/components/EndpointsCard.tsx:119`]
- **1:00 to 1:10:** click "Run Audit / Test Cap" (0.80 XLM, above the 0.50 XLM default cap): the Policy Guard blocks it and nothing is spent. [src: `web/src/components/EndpointsCard.tsx:148`, `web/src/App.tsx:218`]
- **1:10 to 1:20:** click "Test Replay Attack Defense (409)": the API rejects the reused payment, banner "Replay Attack Defeated (HTTP 409)". It is enabled only after a settled call. [src: `web/src/components/PolicyCard.tsx:199`, `web/src/App.tsx:274`]
- **1:20 to 1:30:** click "Revoke Agent (Kill-Switch)": banner "Kill-switch activated: Agent spending authority revoked." Then show the Soroban Vault pill and the on-chain IDs below. [src: `web/src/components/PolicyCard.tsx:218`, `web/src/App.tsx:166`]
- **0:00 to 0:10 (read, day 5):** under the title read the one-line explainer, the amber "Testnet: no real money" badge and the "Try it in 4 steps" strip; steps 1 to 3 tick by themselves as you click, step 4 is a hint. [src: `web/src/App.tsx:391`, `web/src/App.tsx:399`, `web/src/App.tsx:385`, `web/src/components/TryItSteps.tsx:28`]
- **After every paid call (day 5):** one status line under the three paid-call cards says Running, Done or a plain error; the three buttons are `aria-busy` while it runs. Ledger rows are stacked rows at every width (day 6) with the Stellar Expert link on the row. [src: `web/src/components/EndpointsCard.tsx:202`, `web/src/styles.css:2002`]
- **After the revoke (day 5):** the Policy card banner reads "Revoked: ..." and the wallet shows a "Frozen" line (the TESTNET LIVE badge stays, it is a locked label). [src: `web/src/components/PolicyCard.tsx:73`, `web/src/components/WalletCard.tsx:56`]
- **IDs to show (already in the repo, nothing invented):** vault contract `CAJONEJXXVE64YQCIHJNLYIGIDPGH6OSR4DKGHM4W6IOMYM5OYA5NJMB` [src: `README.md:95`]; contract deploy tx `aee1d82e6d0b46bad8ca7e8879017b419348204b74db6d99c493c6747a96ccc4` [src: `README.md:97`]; merchant account `GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2` [src: `README.md:98`]; `charge` settlement tx `c4c0dc1a83f49510d29e847aa9c9a124b8d9343054668fe0b09596d0aabe491f` [src: `README.md:100`]; `session` settlement tx `dde6037bc481667b0e47c9a572f5a93524258a1136646d5061dfbdc7062319bb` [src: `README.md:102`]. (`DEVLOG.md:81` lists an older contract ID, `CDSSMGAK...`; do not show it.)

What is checked and what is not:
- Checked (command: `npm -w web test`): each screen and message above is covered by a component test with a mocked `fetch` (`App.test.tsx`, `App.wakeup.test.tsx`, `App.vault.test.tsx`, `WalletCard.test.tsx`, `EndpointsCard.test.tsx`, `PolicyCard.test.tsx`, `Ledger.test.tsx`, `Inspector.tabs.test.tsx`, `ExplorerLink.test.tsx`, and for day 5: `App.steps.test.tsx`, `App.capResult.test.tsx`, `App.callStatus.test.tsx`, `Ledger.task5.test.tsx`).
- Not checked: the live site and the live API were not opened from this sandbox (the network refuses `stroopgate.pages.dev` and the Render host). Friendbot and Horizon are also unreachable here, so no live fund, paid call, stream, cap block, replay or revoke was run. The IDs and hashes above were copied from the repo and not looked up on Stellar Expert. Whether the Vault pill shows on the live site depends on `ORBIT_VAULT_CONTRACT_ID` being set on Render (question for Isaiah above). Do a full dry run on the live site before the demo.

## UI audit (day 5)
Method: `web/dist` served with `vite preview`, Playwright chromium, every `/api/*` call mocked with fake data (nothing added to the repo).
Seen at 390x844, 768x1024 and 1280x800 in: empty, funded, after a paid call (3 receipts), wire tab, revoked, API offline, policy blocked.
Screenshots of 390 and 1280 were looked at; 768 was measured only. Not captured: the live stream run, the audit result view, the replay result,
the SDK tab, and the "Booting..." first-load state (the mock answers at once). No reference site was consulted (Mobbin did not connect).
Line numbers are for `68b14e1` and will shift as day 5 changes land.

Measured: no page-level horizontal overflow at any width; the only content wider than the screen is the Ledger table at 390 px (542 px wide).
Every button is 37 to 38 px high (tabs 29, inputs 33, explorer links 19), so none reaches 44 px. Focus ring is visible on all 15 controls tried (2 px, `styles.css:713-731`).
Contrast: danger text on the elevated card 4.31, REVOKED badge 3.89, disabled primary button 2.01, borders about 1.5 (all below the target); muted text 6.3 to 7.8 (fine).
There is no `prefers-reduced-motion` rule.

The 10 worst problems for a first-time judge (ranked):
1. **Ledger "Proof" column is off-screen at 390 px** (the Stellar Expert link, the main proof). Cause: `web/src/components/Ledger.tsx:24-52` (table wrap `:24`, Proof column `:32`), `web/src/styles.css:544-546,555-560`. Fix: stacked cards under 768 px. (Task 5)
2. **Nothing says what the product is or what to do first**, and four security chips fill 160 to 200 px before any control. Cause: `web/src/App.tsx:271` (subtitle), `:312-325` (chips). Fix: one-line explainer, Testnet badge, 4-step strip, compact chips. (Task 3)
3. **Empty state misleads**: the Policy card shows a green ENFORCED badge with no agent, the wallet says NOT FUNDED in neutral blue, and many buttons are dim with no reason. Cause: `web/src/components/PolicyCard.tsx:31-32` (badge), `:71,79` (disabled buttons), `EndpointsCard.tsx:63,91,133`. Fix: neutral "no agent" badge and one hint line. (Task 4)
4. **Revoked state is weak**: the wallet still says green TESTNET LIVE, the revoke banner is green, paid-call buttons look unchanged. Cause: `WalletCard.tsx:26-28`, `App.tsx:107-109` (message) and `:334` (success banner), `PolicyCard.tsx:91-93`. Fix: frozen badge and line, warning-colored banner; button logic unchanged. (Task 4)
5. **Result of a paid call is out of sight on a phone**: at 390 px the Inspector is about 450 px below the buttons and the banner is at the top. Cause: `App.tsx:334-337` (banners) and the card order at `:342-370`. Fix: per-call running, success and error lines next to the buttons (aria-live). (Task 5)
6. **Weak contrast on disabled and secondary controls** (2.01 and about 1.5). Cause: `styles.css:243-246,258-262,345`. Fix: solid muted fill instead of opacity 0.5, stronger input border. (Task 2)
7. **Badges mean different things in different places and some fail contrast**: blue for NOT FUNDED, ZERO MOCK DATA and wire "blocked" (`WireTrace.tsx:11-19`), REVOKED 3.89. Cause: `styles.css:196-223,628-648`. Fix: one StatusBadge with dot and text, darker danger tint. (Tasks 2 and 5)
8. **Cramped 390 px header and cards**: pills stack to about 160 px, card titles wrap to 3 lines, the audit placeholder is cut off. Cause: `styles.css:94-99,187-194`, `EndpointsCard.tsx:41-43,112`. Fix: pills in a compact row or grid, icon `flex: none`, shorter title with the detail as a subtitle (titles stay unchanged because tests match them: detail goes in a new line). (Tasks 3 and 4)
9. **No copy for addresses and no strong Testnet signal**: keys are short links only (`format.ts:1-4`, `WalletCard.tsx:53-55`, header pills `App.tsx:279-304`, `Ledger.tsx:43`). Fix: ShortId with copy and explorer link, Testnet badge. (Tasks 2 and 3)
10. **Offline state is a plain banner; Fund stays enabled with no hint.** Cause: `App.tsx:328-331`, `WalletCard.tsx:41`. Fix: keep the banner, add a muted line near Fund; no behavior change. (Task 5)

Also seen: touch targets under 44 px everywhere (fix with min-height on the new shared button style in Task 2); no `aria-busy` while a call runs; the meter has an `aria-label` only (`WalletCard.tsx:68`).

Fix order: Task 2 shared pieces (scale, status colors, focus and disabled styles, reduced motion, StatusBadge, CopyButton, ShortId) -> Task 3 top of page (problems 2, 8, 9) ->
Task 4 Wallet and Policy cards (3, 4, 8) -> Task 5 Inspector, paid calls, Ledger (1, 5, 7, 10).

## Try it in 4 steps (day 5)
`web/src/components/TryItSteps.tsx`, placed under the banners in `web/src/App.tsx`. Ticks come from real app state:
1. Fund the wallet: ticked when an agent exists. 2. Run a paid call: ticked after a single call or stream chunk returned a receipt this session.
3. Test the cap: ticked after a run returned `policy_blocked` this session. 4. Verify on Stellar Expert: **no reliable signal** (the app cannot know a link was opened),
so it is a hint and is never ticked. Exactly one step has `aria-current="step"`: the first un-ticked of 1 to 3, then step 4. The ticks reset on page reload (UI state only, nothing is stored).
The explainer line and the "Testnet: no real money" badge sit in the header; all old header pills are unchanged.
Tests: `TryItSteps.test.tsx`, `App.steps.test.tsx`.

## UI references (day 5)
Patterns only, taken from products the plan named. **Not confirmed on Mobbin** (the Mobbin connection was refused by the session network, so no screen was checked).
No brand, text, icon, palette or layout is copied; every element below is built from this repo's own styles.
* **Stripe Dashboard:** a test-mode badge -> the "Testnet: no real money" badge (`web/src/App.tsx:399`); status badges 200 / 402 / 409 -> `StatusBadge` in the Wire Trace tab (`web/src/components/WireTrace.tsx`);
  copy buttons on ids and code -> `CopyButton`, `ShortId`; a clean request log -> the Ledger rows (stacked cards on a phone).
* **Ramp:** limit fields with a usage meter -> the budget meter in the Policy card (`web/src/meter.ts`); a clear frozen state -> the Enforced / Revoked banner and the wallet's Frozen line (no new switch).
* **Phantom:** a big balance -> the hero balance in the Wallet card; a short address with copy and explorer -> `ShortId` with the Stellar Expert link; one obvious Fund button when the wallet is empty -> the existing fund button plus a Testnet-money helper line.
Tests: `web/src/uiReferences.test.ts` (this section names all three, and says "not confirmed on Mobbin").

## Known gaps after day 5 (logged, not fixed)
- Phone header (390 px) is tighter per pill but not clearly shorter: the explainer and Testnet badge add height, and no before-measurement was taken (checkers measured 337 px for the header element and 306 px for `.topbar`). A 2-column pill grid under 780 px would help.
- On a phone the call status line sits under the third paid-call card, below the fold for the first button (it is still announced by the live region). At exactly 768 px the Ledger is still a table and scrolls sideways inside its box a little; the stacked cards start under 768 px.
- In the revoked state the helper under the kill-switch button still describes both actions; it could switch text with the state.
- The Ledger payer shows a short id with copy but no explorer link, because an old Ledger test requires no link in a row without a tx hash.
- The provision banner shows the raw server error (an old test requires it); other flows map raw network text to plain words (`web/src/errors.ts`).
- Mobbin was not reachable, so none of the patterns were confirmed on real screens. Contrast of the focus ring on the blue button gradient was not measured (the ring sits outside the button, offset 2 px).

## Day 6 fixes and open items
### Fixed (day 6 follow-up run)
* **Task 2 unblocked (Home blocked box).** The red Next up box now reads "Blocked before signing. 0.80 is over your 0.50 cap. No money moved." (real price and cap; when money did move it says "Blocked by the cap. X.XX XLM was spent by this call."), padding 8px 10px at <=400 px, no ellipsis. Measured: Home after a blocked call is 800/800 at 360 and 390. Code: `web/src/components/NextUpCard.tsx`, test `App.home.test.tsx` ("blocked box shows the agent's real per-call cap", "blocked box with money spent ...").
* **Run after a stream.** The chunk list is a collapsed `<details class="stream-box">` with a one-line summary ("Stream: 3 of 3 chunks settled", 44 px). Opened, it has its own scroll (110 px); on phones it floats over the rows above the summary, so the page never grows. Measured at 360 and 390: 800/800 collapsed and open. Tests: `EndpointsCard.stream.test.tsx`, `App.stream.test.tsx`, `fitCss.test.ts`.
* **Success banner.** The overlay grows to fit its text (no 56 px cap, long strings wrap). Measured at 360: 3 lines, 84 px, nothing clipped; page height unchanged. Tests: `fitCss.test.ts`, `App.banner.test.tsx`.
### Still open (accepted or out of scope)
* At 768 px some states scroll the page 20 to 60 px (Run closed 827, Caps 820, Activity with 6 receipts); accepted. At 768 the open stream list is not floating (the floating rule is for under 768 px).
* Manrope is named first in the font stack but not bundled (untestable here; adding it could re-wrap the 360 px screens).
* Tests were not run on Windows (written path-safe; Glory runs them).
* **Flaky desktop test (fixed, root cause found).** CI run 31 (commit `594c263`) failed once on `App.desktop.test.tsx` "Open Activity switches column 3 ..."; `(f)` and `App.sheet` had failed once each locally. Cause: the funded banner appears before the status refetch ends and `busy` clears, so the run controls are still disabled when the test clicks "Open Run/Caps". Reproduced under CPU load (3 of 6 runs failed); the test now waits for "Run Paid Call" to be enabled (`idle()` helper), then 8 of 8 passed under the same load. One later full-suite run still failed once on this same test (cause not captured); about 30 further runs, many under heavy CPU load, all passed. Watch for a repeat. The 4 s testing-library timeout in `web/src/test/setup.ts` stays.
* **Hub check (day 6):** `gh issue view 1 --repo TheHydratedPelicanCoder/studio-hq` failed with `HTTP 403: GitHub GraphQL is not available from Claude Code sessions`. Not read, no workaround tried.
* **Judge dry run (day 6, Glory's main `52b1849`, empty folder):** clone and `npm install` worked; `npm run dev` served the page on 5173 (HTTP 200); the API on 4020 exited at startup (no Friendbot route in the sandbox, see "For other lanes"). The page loaded (old day 5 look, since main has no day 6 UI) and showed the offline banner. Nothing was clicked.

## Day 8 UI polish (optional pass)
Draft pull request, optional, Glory decides. CSS, copy, aria labels and small display states only; no existing control, flow, tab name or button label changed; one "Dismiss message" button was added.
* **Task 2, words and states:** the Run heading lost the old "3." and its ellipsis; error banners and the blocked status are solid red with white text; a running call shows "Waking the server. The first call after a pause can take up to a minute." after 3 seconds; the Run address and network fields have visible labels; "above/below/(Step 1)" wording and missing units fixed.
* **Task 3, phone fit:** 20 px side padding, shorter pinned header, tighter Home, Run and Caps spacing, the tablet Activity list scrolls inside its card, and the banner has a "Dismiss message" button.
* **Task 4, motion and focus:** hover lift only for a mouse (1 px), press effect on clickable surfaces, only opacity and transform animate, every duration 150 ms (sheet slide-in 0.22 s is the one documented exception), reduced motion removes lift and press, focus rings are no longer clipped on the Activity row link and the latest receipt.
* **Task 5, final pass:** `scroll-padding: 8px` on the desktop columns so a focused control is not scrolled flush under the edge; the reduced-motion test now checks that every selector with a hover lift or press effect is also reset; 360 px Run options and status spacing tightened (Run waking state is now 740 at 360x740); offline notice gap 8 px on phones; two focus-ring colors use a token instead of a literal.
* **Measured heights (headless Chrome, mocked data):** at 360x740 every tab is 740/740 (no page scroll) except Run after a blocked call, 765 (25 px over). Home with the API-offline notice is 740. At 390x800 every state is 800/800. At 768x1024 every state is 1024/1024. At 1280x840 every state is 840/840. No sideways scroll at any width; smallest tap target 44 px; smallest text 12 px.
* **Findings count (design check):** MUST 7, SHOULD 8, SKIP 4. 6 of the 7 MUST items are fixed (stale number, red errors, waking notice, visible labels, stale above/below words, units). The message banner still overlays content until it is dismissed; a "Dismiss message" button was added but the banner was not moved. The "real" wording is only partly changed (see questions). SHOULD: plain error text, empty gap, motion and hover rules, phone fit are fixed; the reading-text size (16 px everywhere) and hard-coded colors are left. SKIP items (nested scroll regions, Manrope font, the screens that already pass) are untouched.
* **Left on purpose:** Run after a blocked call at 360x740 still scrolls 25 px because the three-line reason sits under the options (text not shortened, tap targets and 12 px floor kept). Home and Run states otherwise fit.
### Questions for Glory
* The strings "Funded real Stellar Testnet agent" and "real Stellar Testnet" (ledger and wallet text), and the "ZERO MOCK DATA" badge on the Run card, are your call; they were not changed because they can read as a claim about real money or data.
* The Run address box shows the label "Account address" but its aria-label is "Stellar address to audit". The visible label should be at the start of the accessible name. Smallest fix: make the aria-label start with the visible text. Tests and the wording list pin the current text, so it was not changed.
* Manrope is named first in the font stack but never loads (no font file or link). Adding one is an asset decision; it could re-wrap the 360 px screens.
* 70 hard-coded color literals remain in styles.css outside the `:root` tokens (baseline in the audit was 71).
* Home and Run states that still scroll at 360x740: Run after a blocked call (765 px).
