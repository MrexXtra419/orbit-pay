# AGENTS.md — OrbitPay Engineering & Run Guide

This file documents the workspace layout, team lane boundaries, security invariants, and exact run commands for both human collaborators and AI coding agents working on **OrbitPay** (Stellar Hacks: Full Orbit).

---

## How to Run

### Prerequisites
- Node.js `>= 20` and `npm`
- *(Optional, for Soroban contract changes only)* Rust (`stable` + `wasm32v1-none`) and `stellar-cli` (`v30.1.0+`)

### Single-Command Local Dev
```bash
npm install
npm run dev
```
- **API Gateway:** `http://localhost:4020` (auto-provisions a Friendbot-funded Stellar Testnet merchant if `STELLAR_RECIPIENT_PUBLIC_KEY` is omitted)
- **Web Dashboard:** `http://localhost:5173` (proxies `/api/*` to `:4020` locally; uses `VITE_API_BASE_URL` in production)

### Automated Tests & Production Build
```bash
npm run build
npm test
```

### Standalone Live Testnet CLI Agent
With `npm run dev` running in one terminal:
```bash
npm run demo:cli
```

---

## Workspace & Lane Boundaries (Avoid Merge Clashes)

| Lane | Owner / Scope | Directory | Notes |
| --- | --- | --- | --- |
| **Lane A** | Soroban Smart Contract | `contracts/agent-vault/`, `scripts/` | Protocol 30 (`soroban-sdk v30.1.0`). Deployed Hardened Testnet ID: `CAJONEJXXVE64YQCIHJNLYIGIDPGH6OSR4DKGHM4W6IOMYM5OYA5NJMB` |
| **Lane B** | Protocol & API Gateway | `packages/mpp-core/`, `server/` | Express HTTP 402 gateway, HMAC challenge auth, Horizon Testnet verifier, live Mainnet telemetry & account auditor |
| **Lane C** | Web Dashboard & UX | `web/` | React 19 + Vite UI, live wire inspector, SDK snippets, responsive layout |

### Branching Convention
- Create a feature branch per lane (`feat/web-...`, `feat/server-...`, `feat/contract-...`) and open a PR into `main` so teammates don't overwrite each other.
- Append notable milestones, tx hashes, or decisions to `DEVLOG.md`.

---

## Security & Architecture Invariants (Do Not Break)
1. **Payments are Testnet-only (`stellar:testnet`):** Never prompt users for Mainnet private keys. Read-only Horizon telemetry (`stellar-intel.ts`) and the On-Chain Account Auditor may read Mainnet or Testnet safely.
2. **Never expose secret keys:** Agent `secretKey` values stay strictly inside server memory; never serialize them into HTTP responses, logs, or commits.
3. **HMAC-bound challenges + Replay Lock:** Every 402 challenge ID (`mpp_<12hex><8hmac>`) is verified with `timingSafeEqual` and locked single-use by both `challengeId` and `txHash` (`HTTP 409 Conflict` on replay).
4. **CORS headers:** Always expose `WWW-Authenticate` and `Payment-Receipt` via `Access-Control-Expose-Headers`.

---

## Lane A Status (2026-12-19, branch `claude/nifty-mendel-mohv8q`, uncommitted)

- **`@orbit-pay/mpp-core`:** hardened and fail-closed. Existing exports and signatures are unchanged, so `server/` still compiles and passes its tests. New additive exports: `isChallengeExpired`, `challengeMemoMatches`, `MAX_STROOPS`, `MAX_MEMO_TEXT_BYTES`, and policy code `INVALID_POLICY`. Parsers return `null` instead of throwing. `xlmToStroops` rejects float drift, scientific notation and sub-stroop precision, so pass decimal strings or numbers rounded with `toFixed(7)`. Expiry is not checked at parse time; call `isChallengeExpired`.
- **`AgentVaultContract` (source):** `NotOwner = 7` and `NonceOverflow = 8` added, owner-only policy updates that preserve `spent`, persistent `ChallengeUsed` with TTL extension. `cargo test` has 10 tests. **The deployed Testnet contract `CDSSMGAK5VMGIZURMWCR7QTTUIZS3V4VNLKU3TXPQS2IIYTDRW5NQT5V` is still the pre-fix bytecode.** Do not redeploy without team approval.
- **Gotchas:** `cargo test` regenerates `contracts/agent-vault/test_snapshots/`. `scripts/deploy-contract.ps1` was only statically audited (no `pwsh` or `stellar` here). Persistent contract entries incur rent and can be archived. This session branch differs from the `feat/...` convention above.
