# DEVLOG.md — StroopGate Build Log (Stellar Hacks: Full Orbit)

Chronological log of major milestones, architectural decisions, and on-chain verification artifacts. Teammates: append entries at the top under the current date.

---

## 2026-12-20 — Lead Sync: PRs #10–#13 Merged, Fresh-Clone Judge Fix, DoraHacks BUIDL Live & Decisions

> **5-line handoff snapshot (Lead / Main)**
> 1. Branch `main` @ `ea72a4e` (0 open PRs).
> 2. Done: merged PR #10 (`994bfd2`), PR #11 (`ee76867`), PR #12 (`c64fa3d`), PR #13 (`d7bb8e3`); added fresh-clone `predev`/`pretest` + cross-platform `server/scripts/dev.mjs` + judge-ready `README.md` (`68b14e1`); fixed Windows path match in `web/src/uiAudit.test.ts` (`ea72a4e`).
> 3. DoraHacks BUIDL live & updated to **StroopGate**: `https://dorahacks.io/build/55541` (live site `https://stroopgate.pages.dev`, hardened Soroban contract `CAJONEJXXVE64YQCIHJNLYIGIDPGH6OSR4DKGHM4W6IOMYM5OYA5NJMB`).
> 4. Decisions locked: (a) keep `"Testnet: no real money"` badge + 4-step strip, (b) keep `web/src/uiAudit.test.ts` (now cross-platform on Windows + Linux), (c) keep read-only Mainnet telemetry & account auditor while all payments stay Testnet-only, (d) UI freeze on Dec 26.
> 5. Checked: `npm -w web test` 224/224 (47 files), `npm -w web run check:settings` in sync, `npm test` 32/32 (`mpp-core` 15/15, `server` 17/17), `npm run build` OK. NOT TESTED: live phone dry run on `stroopgate.pages.dev` (Musty next) and Isaiah's upcoming CI PR (`npm -w web test` + `check:settings`).

---

## 2026-12-19 — Lane C (`web/`) day 3: health check, rename sweep, deploy recipe, API wake-up (Musty)

### Shipped
- **health-check (`musty/lane-c-day-3`):** full Lane C check on `main` at `d7d3e62`. One failure: `web/src/App.test.tsx` still expected the heading "OrbitPay" after the rename to StroopGate (CI runs `npm test`, which does not include the web tests, so it was not caught). Root cause: a hardcoded old name in a web test. Fix: the test now reads `PRODUCT_NAME` from `web/src/brand.ts`, so it follows any future rename.
  - Checks run (after the fix): `npx -w web tsc -b` -> exit 0. `npm run build` -> built OK. `npm -w web test` -> 21 files, 75 tests passed. `npm -w web run check:settings` -> in sync. `npm test` (after build) -> mpp-core 15 passed, server 17 passed. Before the fix: `npm -w web test` -> 20 files passed, 1 failed (74 of 75 tests).
- **rename-sweep (`musty/lane-c-day-3`):** searched `web/` for the old name (OrbitPay / Orbit Pay / orbitpay). The visible name already came from `PRODUCT_NAME`; the leftovers were two comments (`config.ts`, `.env.example`) and test fixtures, now neutral. `web/src/renameSweep.test.tsx` fails if the old name is in `index.html`, the built page, non-test source, `public/`, `.env.example` or the rendered dashboard. Kept on purpose: package, folder and import names (`@orbit-pay/*`), env var names. Branding-looking names (SDK snippet package name, the agent label, the server realm) are questions for Glory in `web/LANE_C_NOTES.md`.
  - Grep count (`grep -rniE 'orbit ?pay' web ...`): 13 on `main` (12 after the health-check fix), 6 after (4 are the guard assertions in `brand.test.tsx`, 2 are history in the notes).
  - Checks run: `npm -w web test` -> 22 files, 79 tests passed. `npx -w web tsc -b` -> exit 0. `npm run build` -> built OK. `npm -w web run check:settings` -> in sync.
- **deploy-recipe (`musty/lane-c-day-3`):** tested what a Cloudflare Pages build does in a fresh empty folder outside the repo (clone of `main` at `d7d3e62`, `cd web`, `npm ci`, `npm run build` with only `VITE_API_BASE_URL=https://example.invalid`): built OK, `dist/index.html` title reads "StroopGate — ...", the setting is baked into the bundle. Also tested that `npm ci --omit=dev` then the build fails (so `NODE_ENV=production` must not be set). Added `web/.nvmrc` (`22`, same as CI) and a "Deploy: Cloudflare Pages on a fork" section in `web/LANE_C_NOTES.md`: root directory, commands, output folder, Node version, settings, fork sync, and a build-on-a-computer-and-upload path. Temporary clone deleted. Not tested: the Cloudflare dashboard and `wrangler` (need the account).
  - Checks run: `npm -w web test` -> 22 files, 81 tests passed (`deployConfig.test.ts` pins `.nvmrc` to the CI Node version and the notes' commands). `npm -w web run build` -> built OK. `npm -w web run check:settings` -> in sync.
- **api-wakeup (`musty/lane-c-day-3`):** read how the web app calls the API (no timeout, no retry on actions, 8 s status poll) and described what a visitor sees when Render wakes from sleep ("Booting..." for about a minute, or the offline banner if the host answers early). Notes name the files and lines (`api.ts:34`, `App.tsx:47`, `App.tsx:278`, `App.tsx:318`, `WalletCard.tsx:44`) and propose a smallest fix under Questions. No behavior changed. `web/src/apiWakeupNotes.test.ts` fails if a cited line moves or the notes lose the timeout statement.
  - Checks run: `npm -w web test` -> 23 files, 83 tests passed. `npm -w web run build` -> built OK.
- tx hashes: none, UI only.

## 2026-12-19 — Brand Rename (`StroopGate`) & PR #8 + PR #9 Merged

- Renamed visible product name to **`StroopGate`** (`web/src/brand.ts`, `README.md`) to avoid collision with another `OrbitPay` entry in Stellar Hacks: Full Orbit (verified 0 collisions on `dorahacks.io`). Package names, folders, and URLs remain unchanged.
- Merged PR #8 (Lane C day 2, `01c65c9`) and PR #9 (Lane B LB-01 + LB-03, `aae7778`) cleanly into `main`.

---

## 2026-12-19 — Lane B (`server/`): challenge expiry + memo binding wired, Render fail-closed hardening

- **Branch/base:** session-pinned `claude/blissful-shannon-8kaati` on `main` @ `8c9913b`; LB-01 `5381a35` + LB-03 commit on top, merged via PR #9.
- **Done:** `isChallengeExpired` and `challengeMemoMatches` are wired into `server/src/mpp-middleware.ts` (402 `challenge_expired` / `memo_mismatch`); LB-03 adds `GET /health`, an explicit `0.0.0.0` bind, fail-closed `CORS_ORIGIN` and `MPP_SECRET_KEY` outside `NODE_ENV=development`, `trust proxy` (`TRUST_PROXY_HOPS`, default 1), a `memo_type === 'text'` check, and `render.yaml` (`npm ci`, `healthCheckPath`).
- **Deploy sequence (no deadlock):** (1) deploy Render first with `CORS_ORIGIN=https://pending-web.invalid`; (2) send the live `*.onrender.com` URL to Musty; (3) swap `CORS_ORIGIN` in the Render Dashboard to his live web URL once `web/` is deployed.
- **`npm run dev` caveat:** `.env.example` sets `NODE_ENV=development` and `CORS_ORIGIN`. With no `.env`, `npm run dev` needs `NODE_ENV=development`.

---

## 2026-12-19 — Lane C (`web/`) day 2: settings only, one product name, wording list (Musty)

### Shipped
- **settings-only (`musty/lane-c-day-2`):** contract ID, Soroban RPC address, network passphrase and API address now come only from `VITE_` settings through `web/src/config.ts`; guards via `noHardcodedSettings.test.ts` and `npm -w web run check:settings`.
- **product-name (`musty/lane-c-day-2`):** visible product name centralized in `web/src/brand.ts` (`PRODUCT_NAME`) + `web/brand-plugin.ts` (`%PRODUCT_NAME%` in `index.html`).
- **wording-decision (day 3, `musty/lane-c-day-2`):** applied Glory's mainnet/auditor wording decision (1 line changed at `EndpointsCard.tsx:41`, 15 kept for read-only Mainnet telemetry & auditor view).
- Checks run: `npm -w web test` -> 21 files, 75 tests passed. `tx hashes: none, UI only.`

## 2026-12-19 — Lane C (`web/`): test runner, component split, error states, wire inspector, a11y & deploy config (Musty)

### Shipped
- **`musty/web-test-setup`:** added vitest, jsdom, @testing-library/react, jest-dom and user-event as `web` devDependencies. Added `npm -w web test` and smoke test.
- **`musty/web-split-components`:** split `web/src/App.tsx` (977 -> 348 lines) into `types.ts`, `api.ts`, `format.ts` and `components/` (WalletCard, PolicyCard, EndpointsCard, Inspector, Ledger), each with a `*.test.tsx`.
- **`musty/web-error-states`:** added `readJson` and `requestJson` in `web/src/api.ts` plus offline `/api/status` retry banner.
- **`musty/web-wire-inspector`:** added `web/src/wire.ts` and collapsible `WireTrace.tsx` displaying decoded headers, raw headers, copy buttons, and status badges.
- **`musty/web-ui-polish`:** ARIA tabs pattern, always-mounted live regions, `:focus-visible` rings, 375px mobile overflow fixes, OG meta tags, and `favicon.svg`.
- **`musty/web-deploy-config`:** immutable asset cache headers in `web/vercel.json`, placeholder `web/.env.example`, and deploy guide in `web/LANE_C_NOTES.md`.
- Checks run: `npm -w web test` -> 14 files, 58 tests passed. `tx hashes: none, UI only.`

---

## 2026-12-19 — Lane A: mpp-core hardening, AgentVault source fixes, deploy-script audit & hardened Testnet deploy

- Merged via PR #7 (`121db8a`) and **redeployed live to Stellar Testnet** (`b097061`):
  - **Hardened Contract ID:** `CAJONEJXXVE64YQCIHJNLYIGIDPGH6OSR4DKGHM4W6IOMYM5OYA5NJMB`
  - **Deploy Tx:** `aee1d82e6d0b46bad8ca7e8879017b419348204b74db6d99c493c6747a96ccc4` (`6,529 bytes` optimized)
- **Verification:** `mpp-core` 15/15, `server` 2/2, `cargo test` 10/10.

---

## 2026-12-19 — Day 1: Core Architecture, Live Testnet Proof, Security Hardening & Protocol 30 Contract Deploy

### Shipped
- **Monorepo Scaffold (`6d8f28f`):** Created `@orbit-pay/mpp-core` (2026 Stellar Machine Payments Protocol / HTTP 402 header codec + spending-cap policy engine), `@orbit-pay/server` (Express gateway + Horizon Testnet verifier + CLI agent demo), `@orbit-pay/web` (React + Vite mission-control dashboard), and `contracts/agent-vault` (Soroban Rust vault).
- **Live Stellar Testnet Settlement Verification (`11d2ba6`):**
  - Merchant Testnet Account: `GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2`
  - Verified `charge` (`0.25 XLM`, Ledger `#6333251`): `c4c0dc1a83f49510d29e847aa9c9a124b8d9343054668fe0b09596d0aabe491f`
  - Verified `session` (`0.10 XLM`, Ledger `#6333256`): `dde6037bc481667b0e47c9a572f5a93524258a1136646d5061dfbdc7062319bb`
  - Verified Policy Cap Guard blocking `0.80 XLM` call against `0.50 XLM` cap with `HTTP 403 EXCEEDS_PER_CALL_CAP` (0 XLM spent).
- **Security Hardening, Live Data & Deploy Configs (`38aeb9e`):**
  - Replaced all static endpoint payloads with live Stellar Mainnet Horizon ledger/fee telemetry, live XLM/USDC SDEX orderbook spread, and a real On-Chain Account Security Auditor (Testnet + Mainnet).
  - Added HMAC-SHA256 signed challenge IDs, timing-safe signature verification, rate limiting, security HTTP headers, 1-click Replay Attack (`409 Conflict`) tester, 3-line Developer SDK tab, and Render/Docker/Vercel deploy configs.
- **Protocol 30 Soroban Contract Live Deploy (`0e6e374`):**
  - Upgraded `contracts/agent-vault` to `soroban-sdk v30.1.0`, passed `cargo test`, compiled `6,282-byte` optimized WASM, and deployed live to Stellar Testnet:
  - **Contract ID:** `CDSSMGAK5VMGIZURMWCR7QTTUIZS3V4VNLKU3TXPQS2IIYTDRW5NQT5V`
  - **Deploy Tx:** `de41703bf72fc2a65b29623341f63a8098e21f0188a151ffdc2121c2abc3bed4`
- **Collaboration & Wire Inspector Polish:**
  - Added `decodedChallenge`, `decodedCredential`, and `decodedReceipt` objects to `wireTrace` in `server/src/index.ts`.
  - Added `AGENTS.md` and `DEVLOG.md` to `main` and invited `MrexXtra419` (Lane C: `web/`) and `Shinigami52`.

### Next Up
- Deploy `server/` on Render (`render.yaml`) and `web/` on Vercel (`web/vercel.json`) to publish a live HTTPS URL.
- Polish `web/` UX & visual inspection for decoded HTTP 402 headers (Lane C).
- Record 2-minute walkthrough video and finalize DoraHacks BUIDL submission before Dec 29, 2026.

## 2026-12-20 Lane C day 4 (web/)
- Judge run-through of `main` (`994bfd2`) in a fresh folder: two failures outside `web/` stop a judge (API needs `npm run build` first; `npm test` fails 3 server tests before the build). Details and owners in `web/LANE_C_NOTES.md` "Judge run-through".
- Added `web/README.md` plus a test that fails if a script it names is missing.
- API wake-up: the Booting pill and offline banner now say the API may take up to a minute (text only).
- Stellar Expert links (account, contract, tx) are built from API values with `rel="noopener noreferrer"`; no tx hash is shown for vault contract calls (question for Isaiah in the notes).
- Notes hold a 90-second demo click path with sources, checked by `web/src/demoPath.test.ts`.

## 2026-12-20 Lane C day 5 (web/)
- UI audit: 10 worst problems for a first-time judge, with file and line, in `web/LANE_C_NOTES.md` "UI audit (day 5)".
- Shared pieces: spacing, type and status color tokens, reduced motion, 44 px buttons, solid disabled style, `StatusBadge`, `CopyButton`, `ShortId`.
- Top of the page: explainer, "Testnet: no real money" badge, "Try it in 4 steps" strip (steps 1 to 3 tick from real state, step 4 is a hint).
- Wallet and Policy cards: hero balance, short key with copy, empty and frozen states, usage meter, status banner, Test Cap result line.
- Inspector, paid calls, Ledger: status badges in the Wire Trace, copy buttons, running/success/error line with plain error text, Ledger rows become stacked cards under 768 px (fixes the day 4 phone problem).
- UI patterns are listed in the notes as not confirmed on Mobbin (the connection was refused). Known gaps are logged there too.
