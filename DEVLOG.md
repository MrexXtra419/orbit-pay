# DEVLOG.md — OrbitPay Build Log (Stellar Hacks: Full Orbit)

Chronological log of major milestones, architectural decisions, and on-chain verification artifacts. Teammates: append entries at the top under the current date.

---

## 2026-12-19 — Lane C (`web/`) day 2: settings only, one product name, wording list (Musty)

### Shipped
- **settings-only (`musty/lane-c-day-2`):** contract ID, Soroban RPC address, network passphrase and API address now come only from `VITE_` settings through `web/src/config.ts`; `web/.env.example` lists all four with fake placeholders, and the deploy steps in `web/LANE_C_NOTES.md` give the setting order, what to get from Lane A and Lane B first, and the `CORS_ORIGIN` value for Lane B. A contract redeploy or a new API address is now a settings change.
  - Guards: `web/src/noHardcodedSettings.test.ts` fails on any contract ID (56 chars starting with C) or hardcoded API/RPC address in non-test `web/src`; `web/scripts/checkSettings.mjs` (`npm -w web run check:settings`) fails if `.env.example`, `web/src` and the notes name different settings.
  - Checks run: `npm -w web test` -> 18 files, 66 tests passed. `npm -w web run build` -> built OK. `npm -w web run check:settings` -> in sync. There is no lint script in `web/`, so no lint was run.
- **product-name (`musty/lane-c-day-2`):** the visible product name now comes from `web/src/brand.ts` (`PRODUCT_NAME`). The header and the SDK tab text use it; `index.html` carries a `%PRODUCT_NAME%` placeholder that `web/brand-plugin.ts` fills at build time (page title, description, og tags). The name is unchanged (`OrbitPay`): `README.md` on `origin/main` still shows OrbitPay. Folders, packages (`@orbit-pay/*`), setting names and URLs are untouched. There is no footer in the UI, so none was added.
  - Checks run: `npm -w web test` -> 19 files, 68 tests passed (`src/brand.test.tsx` renders with the name mocked to a test name and asserts OrbitPay appears nowhere, in all three inspector tabs and in the built index.html). `npm -w web run build` -> built OK; built title still reads OrbitPay.
- **wording-for-glory (`musty/lane-c-day-2`):** `web/LANE_C_NOTES.md` now has a "Wording for Glory" list: all 16 places in `web/` where the UI mentions mainnet, audits or auditors (file, line, exact text), each with two replacements (keep the claim, or say Testnet only). No wording was changed: Glory's decision is not on `main` as UI wording (only `AGENTS.md` invariant 1: Testnet-only payments, read-only Mainnet/Testnet telemetry and auditing allowed).
  - Checks run: `npm -w web test` -> 20 files, 70 tests passed (`src/wordingList.test.ts` compares the list with a grep of `web/` for count, place and text). `npm -w web run build` -> built OK.
- **wording-decision (day 3, `musty/lane-c-day-2`):** applied Glory's mainnet/auditor wording decision to the 16 UI places in `web/LANE_C_NOTES.md`: 1 line changed (`EndpointsCard.tsx:41` now says "Testnet Payments; Mainnet & Testnet Data"), 15 kept because they describe what the app does today (read-only Mainnet reads, the auditor view). Each choice and its reason is in the notes. The Mainnet option and all API behavior are unchanged. Name check: `README.md` on `origin/main` still says OrbitPay, so `web/src/brand.ts` is unchanged. `AGENTS.md` diff of PR 8 only adds 3 lines, all in the Lane C note.
  - Checks run: `npm -w web test` -> 21 files, 75 tests passed (`wordingDecision.test.ts` pins the changed line and the documented grep count; mutation: restoring the old text goes red). `npm -w web run build` -> built OK.
- tx hashes: none, UI only.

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
