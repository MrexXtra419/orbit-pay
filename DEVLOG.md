# DEVLOG.md — OrbitPay Build Log (Stellar Hacks: Full Orbit)

Chronological log of major milestones, architectural decisions, and on-chain verification artifacts. Teammates: append entries at the top under the current date.

---

## 2026-12-19 — Lane B (`server/`): challenge expiry + memo binding wired, deploy-readiness audit

- **Branch/base:** session-pinned `claude/blissful-shannon-8kaati` (not `feat/server-...`), based on `main` @ `8c9913b`; changes uncommitted.
- **Done:** `isChallengeExpired` and `challengeMemoMatches` wired into `server/src/mpp-middleware.ts` (fail-closed `challenge_expired` / `memo_mismatch`, both HTTP 402); 6 new tests in `server/tests/challenge-binding.test.ts`; mutation check red on removal of either call.
- **Blockers/deploy note:** `CORS_ORIGIN` stays unset/`*` in `render.yaml` until Mustapha creates the web project and shares its URL (no guessed URL); no `/health` route yet; all gateway state is in-memory (lost on Render Free spin-down/restart).
- **Next files to touch:** `server/src/index.ts` (CORS fail-closed, `0.0.0.0` bind, `/health`), `render.yaml` (`CORS_ORIGIN`, `MPP_SECRET_KEY`) — needs approval.
- **Status:** LB-01 ACCEPTED, LB-02 audit reported; nothing committed. Also touched `server/src/stellar.ts` (additive optional `memo` field on the verification result). The read-only Mainnet telemetry/auditor option is kept as-is; only MPP settlement is Testnet-only.

---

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
