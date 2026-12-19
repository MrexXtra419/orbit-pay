# DEVLOG.md — OrbitPay Build Log (Stellar Hacks: Full Orbit)

Chronological log of major milestones, architectural decisions, and on-chain verification artifacts. Teammates: append entries at the top under the current date.

---

## 2026-12-19 — Lane C (`web/`): test runner and component split (Musty)

### Shipped
- **`musty/web-test-setup`:** added vitest, jsdom, @testing-library/react, jest-dom and user-event as `web` devDependencies (approved by Musty; root `package-lock.json` changed only because of them). Added `npm -w web test` and a smoke test (App renders with `fetch` mocked). Untracked `web/tsconfig.tsbuildinfo`; `web/.gitignore` now ignores `*.tsbuildinfo`.
  - Checks run: `npm -w web test` -> 1 file, 1 test passed. `npm -w web run build` -> built OK.
- **`musty/web-split-components`:** split `web/src/App.tsx` (977 -> 348 lines) into `types.ts`, `api.ts`, `format.ts` and `components/` (WalletCard, PolicyCard, EndpointsCard, Inspector, Ledger). State and handlers stay in `App.tsx`. One render test file per component. No behavior change.
  - Checks run: `npm -w web test` -> 6 files, 23 tests passed. `npm -w web run build` -> built OK.
  - Independent check: DOM output of base vs branch identical at 4 steps (load, fund, paid call, wire tab) with the API mocked.
- **`musty/web-error-states`:** added `readJson` and `requestJson` in `web/src/api.ts` so non-JSON or empty responses (for example an HTTP 502 HTML page) show "Server returned an unreadable response (HTTP 502)" in the banner, and network failures show a friendly message. `App.tsx` uses them for every API call. The 8000 ms `/api/status` poll now counts failures: a separate "API server offline — retrying…" notice (`.banner.offline`) appears and clears on the next successful poll, last known gateway data stays on screen, and the Merchant pill shows "Offline" instead of "Booting..." once a poll has failed. New tests: `api.test.ts`, `App.error.test.tsx`. Mainnet and payment behavior untouched.
  - Checks run: `npm -w web test` -> 8 files, 32 tests passed. `npm -w web run build` -> built OK.
- **`musty/web-wire-inspector`:** upgraded the "HTTP 402 Wire Trace" tab into a wire inspector. New `web/src/wire.ts` has pure, never-throwing decoders (`decodeBase64Url`, `parseWwwAuthenticate`, `decodeCredentialHeader`, `decodeReceiptHeader`) that handle `-`/`_` and missing padding. New `web/src/components/WireTrace.tsx`: each step is a collapsible `<button aria-expanded>` with a status badge (2xx green, 402 amber, 4xx/5xx red, other neutral), Expand all / Collapse all, a Headers section (request and response, including `detail.requestHeaders` / `detail.responseHeaders`), Decoded JSON blocks, copy buttons with a "Copied" state, and a collapsible Raw detail. It uses the server's `decodedChallenge` / `decodedCredential` / `decodedReceipt` when present, decodes the raw header client-side when not, and shows only raw detail when a step has no headers. No new dependencies; Mainnet and payment behavior untouched. Existing Inspector tests pass unchanged.
  - Checks run: `npm -w web test` -> 10 files, 48 tests passed. `npm -w web run build` -> built OK.
- **`musty/web-ui-polish`:** accessibility and mobile polish, no redesign and no wording changes. Inspector tabs follow the ARIA tabs pattern (labelled tablist, `aria-controls` / `aria-labelledby`, roving tabindex, Arrow/Home/End with wrap-around and automatic activation). The action banner now renders inside always-mounted live regions (`role="status"` polite for success, `role="alert"` for errors; the offline notice is unchanged). Added `:focus-visible` rings in the accent color. Fixed horizontal page overflow at 375px (grid children could not shrink: `min-width: 0` plus wrapping of long values): `scrollWidth` 611 -> 375 on load and 1756 -> 375 with stream, audit and wire tabs open. Added meta description, theme-color, og tags and `web/public/favicon.svg`. New tests: `Inspector.tabs.test.tsx`, `App.a11y.test.tsx`, `indexHtml.test.ts`.
  - Checks run: `npm -w web test` -> 13 files, 56 tests passed. `npm -w web run build` -> built OK. Playwright scratch check at 375px (mocked API): no page overflow in 6 states.
- **`musty/web-deploy-config`:** `web/.env.example` now uses a placeholder API URL instead of the hardcoded Render URL; `web/vercel.json` gets immutable cache headers for `/assets/*` (SPA rewrite kept). Deploy steps for Vercel and Cloudflare Pages are in `web/LANE_C_NOTES.md`. The web deploy waits until the API is live; `CORS_ORIGIN` should be set to the deployed web URL afterwards. Musty creates the accounts and deploys.
  - Checks run: `npm -w web test` -> 14 files, 58 tests passed. `VITE_API_BASE_URL=https://api.placeholder.example npm -w web run build` -> built OK, placeholder found in `dist/assets/*.js`. Build without the variable -> built OK.
- tx hashes: none, UI only.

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
