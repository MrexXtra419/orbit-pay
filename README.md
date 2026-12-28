# StroopGate — Stellar MPP (HTTP 402) AI Agent Micropayments & Spending-Cap Vault

> Built for **Stellar Hacks: Full Orbit (2026 Year in Review)** on DoraHacks.

**StroopGate** lets autonomous AI agents pay APIs per-request (`charge`) or per-streamed-chunk (`session`) over **Stellar Testnet** using the **2026 Stellar Machine Payments Protocol (MPP / HTTP 402)**—while enforcing human-configured **per-call caps, session budgets, and instant kill-switch revocation**.

---

## Why StroopGate?

Autonomous AI agents need to pay for inference, market data, and compute without humans handing over credit cards or unbounded private keys. StroopGate solves this with three layers:

1. **Standard HTTP 402 Wire Protocol (`@orbit-pay/mpp-core`)**
   * `402 Payment Required` with `WWW-Authenticate: Payment id="...", realm="...", method="stellar", intent="charge"|"session", request="<base64url JCS JSON>"`
   * Client retries with `Authorization: Payment credential="<base64url JSON>"` containing the settled Stellar Testnet transaction hash (with on-chain `Memo.text(challengeId)` binding)
   * Server independently verifies the transaction on Stellar Testnet Horizon (recipient, amount, memo, replay protection) and returns `200 OK` + `Payment-Receipt: receipt="<base64url JSON>"`
2. **Spending-Cap Policy Engine & Soroban Vault (`contracts/agent-vault`)**
   * Minimal, audited-pattern Soroban Rust smart contract (`AgentVaultContract`) enforcing `max_per_call`, `max_session_budget`, replay protection (`ChallengeUsed`), and owner kill-switch (`revoke_agent`).
   * Mirrored in `@orbit-pay/mpp-core` so agents reject over-cap calls **before** signing any XDR.
3. **Zero-Setup Live Testnet Dashboard & CLI Agent (`web/` + `server/`)**
   * Auto-provisions a Testnet Merchant account on boot in `development` mode (`npm run dev` sets `NODE_ENV=development` automatically; production fails closed without `CORS_ORIGIN` & `MPP_SECRET_KEY`).
   * 1-Click Friendbot Agent Wallet funding in the UI.
   * Live **HTTP 402 Wire-Protocol Inspector** + clickable **Stellar Expert Testnet** links for every single micropayment.

---

## Quick Start (Judge Verification in < 2 Minutes)

### Prerequisites
* Node.js `>= 22` and `npm` (see [web/README.md](./web/README.md) for frontend-only setup & Cloudflare Pages deploy)

### 1. Install & Run
```bash
npm install
npm run dev
```
* **API Gateway:** `http://localhost:4020`
* **Live Dashboard:** `http://localhost:5173`

### 2. Verify Live on Stellar Testnet (in the Browser)
1. Open `http://localhost:5173`.
2. Click **"1-Click Fund Testnet Agent Wallet"** — creates a real Stellar Testnet keypair and funds it with 10,000 Testnet XLM via Friendbot.
3. Click **"Run Paid Call"** (`0.25 XLM`, `intent: charge`) — watch the real `402 -> Policy Check -> Stellar Testnet Settlement -> 200 OK + Payment-Receipt` trace and click the **Stellar Expert** link to verify the transaction on-chain.
4. Click **"Start Live Stream"** (`3 × 0.10 XLM`, `intent: session`) — bills 3 sequential telemetry chunks live on Stellar Testnet.
5. Click **"Run Audit / Test Cap"** (`0.80 XLM`) — blocked automatically because it exceeds the default `0.50 XLM` per-call cap (0 XLM spent). Raise the cap to `1.00 XLM` and click again to see a live on-chain account audit settle!
6. Click **"Test Replay Attack Defense (409)"** and **"Revoke Agent (Kill-Switch)"** — proves double-spend rejection and instant revocation.

### 3. Run Automated Tests
```bash
npm test
```

### 4. Run Standalone CLI Autonomous Agent Demo
With `npm run dev` running in one terminal, run in another:
```bash
npm run demo:cli
```

---

## Optional: Build & Deploy the Soroban `AgentVault` Contract

If you have Rust + `stellar-cli` installed (`rustup target add wasm32v1-none && cargo install --locked stellar-cli`):

```bash
cd contracts/agent-vault
cargo test
```

Deploy to Stellar Testnet (Windows PowerShell):
```powershell
.\scripts\deploy-contract.ps1
```
Then paste the printed `ORBIT_VAULT_CONTRACT_ID` into `.env`.

---

## Repository Structure

```text
orbit-pay/
├── packages/mpp-core/          # Stellar MPP (HTTP 402) header codec & spending-cap policy engine
├── server/                     # Express HTTP 402 gateway, Horizon Testnet verifier & CLI agent demo
├── web/                        # React + Vite live mission-control dashboard & 402 wire inspector
├── contracts/agent-vault/      # Minimal Soroban Rust spending-cap & kill-switch contract + unit tests
└── scripts/                    # One-command Stellar Testnet deployment script
```

---

## Live Deployment & Verification Artifacts

Verified live on **Stellar Testnet (`stellar:testnet`)** & **Protocol 30 (`soroban-sdk v30.1.0`)**:

* **Deployed Soroban `AgentVault` Contract ID (Hardened v2 — run `cargo test` in `contracts/agent-vault` to verify locally):** [`CAJONEJXXVE64YQCIHJNLYIGIDPGH6OSR4DKGHM4W6IOMYM5OYA5NJMB`](https://stellar.expert/explorer/testnet/contract/CAJONEJXXVE64YQCIHJNLYIGIDPGH6OSR4DKGHM4W6IOMYM5OYA5NJMB) ([Inspect in Stellar Lab](https://lab.stellar.org/r/testnet/contract/CAJONEJXXVE64YQCIHJNLYIGIDPGH6OSR4DKGHM4W6IOMYM5OYA5NJMB))
  * **WASM Upload Tx:** [`d05b2c94314a6d5172c6a33135ee183f082d6242fa8135459f995f8a9fa720b3`](https://stellar.expert/explorer/testnet/tx/d05b2c94314a6d5172c6a33135ee183f082d6242fa8135459f995f8a9fa720b3) (`6,529 bytes` optimized)
  * **Contract Deploy Tx:** [`aee1d82e6d0b46bad8ca7e8879017b419348204b74db6d99c493c6747a96ccc4`](https://stellar.expert/explorer/testnet/tx/aee1d82e6d0b46bad8ca7e8879017b419348204b74db6d99c493c6747a96ccc4)
* **Merchant Testnet Account:** [`GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2`](https://stellar.expert/explorer/testnet/account/GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2)
* **Verified MPP `charge` Settlement (`0.25 XLM`, Ledger `#6333251`, Memo: `mpp_08b78ab130bb01be`):**
  * [`c4c0dc1a83f49510d29e847aa9c9a124b8d9343054668fe0b09596d0aabe491f`](https://stellar.expert/explorer/testnet/tx/c4c0dc1a83f49510d29e847aa9c9a124b8d9343054668fe0b09596d0aabe491f)
* **Verified MPP `session` Streaming Settlement (`0.10 XLM`, Ledger `#6333256`):**
  * [`dde6037bc481667b0e47c9a572f5a93524258a1136646d5061dfbdc7062319bb`](https://stellar.expert/explorer/testnet/tx/dde6037bc481667b0e47c9a572f5a93524258a1136646d5061dfbdc7062319bb)
* **Live Hosted Demo:** Frontend on Cloudflare Pages ([`stroopgate.pages.dev`](https://stroopgate.pages.dev), see [web/README.md](./web/README.md)) + API on Render (`render.yaml`, `Dockerfile`).

---

## What Is Unfinished or Mocked

* **Payments are Stellar Testnet only (`stellar:testnet`):** Real Testnet XLM transactions are signed and verified on Horizon; no Mainnet funds are ever moved. Read-only Horizon telemetry (Market Brief) and the On-Chain Account Auditor can query public Mainnet or Testnet safely.
* **In-memory gateway state:** Active agent wallets, spending counters, and settlement receipts are stored in server memory (Render Free tier spin-down resets in-memory state; the first request after idle sleep can take ~45–60 seconds to wake up).
* **Soroban `AgentVault` contract vs. gateway policy:** `contracts/agent-vault` is deployed on Stellar Testnet (`CAJONEJXXVE64YQCIHJNLYIGIDPGH6OSR4DKGHM4W6IOMYM5OYA5NJMB`) and passes its Rust unit tests, while the live HTTP 402 demo currently enforces the matching spending-cap policy in `@orbit-pay/mpp-core` and settles native Testnet XLM payments directly on Horizon rather than routing each HTTP call through a Soroban `pay_mpp` contract invocation.
* **Contract deploy script:** `scripts/deploy-contract.ps1` is PowerShell-only (no POSIX `.sh` wrapper yet).
* **Mocked in automated tests only:** Unit tests (`npm test`, `npm -w web test`) mock `fetch` / Horizon responses so CI runs deterministically offline; live Testnet settlement is verified via `npm run dev` and `npm run demo:cli`.

---

## Team

| Member | GitHub | Scope |
| :--- | :--- | :--- |
| **ThePelicanator** | [`@TheHydratedPelicanCoder`](https://github.com/TheHydratedPelicanCoder) | Lead, Architecture, Initial Build, Live Deployment & DoraHacks Submission |
| **Musty** | [`@MrexXtra419`](https://github.com/MrexXtra419) | Lane C (`web/` Dashboard, App Shell, Wire Inspector, A11y, Tests & Cloudflare Pages) |
| **Isaiah** | [`@Timigami0`](https://github.com/Timigami0) | Lane A & B (`mpp-core`, Soroban `AgentVault` Hardening, Server Security, CI & Render) |
