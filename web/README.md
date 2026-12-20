# StroopGate web dashboard

A React + Vite single-page dashboard for the StroopGate API gateway. It shows how an AI agent pays
for API calls with Stellar HTTP 402 (MPP) micropayments, under a spending cap. It is built for
judges and developers who want to evaluate that flow by clicking through it.

## What the dashboard does

- **Title area**: a one-line explainer, a "Testnet: no real money" badge and a "Try it in 4 steps" strip
  (fund, paid call, test the cap, verify on Stellar Expert). Steps 1 to 3 tick from real app state; step 4 is a hint.
- **Header pills**: network (`stellar:testnet`), the merchant account (links to the explorer),
  total settled XLM and call count, and the Soroban vault contract ID when one is known.
  The merchant pill shows `Booting...` at first and `Offline` if the API cannot be reached.
- **1. Autonomous Agent Wallet**: one button asks the API to create a Testnet keypair funded
  through Friendbot. After that it shows the public key, the live Testnet balance and session
  budget use.
- **2. Spending-Cap Policy Guard**: edit the max per call and max budget (XLM), update the policy,
  revoke or re-enable the agent, and replay the last settled payment to see the API reject it
  with HTTP 409. The badge shows ENFORCED or REVOKED.
- **3. Metered Stellar APIs**: three paid calls: Live Stellar Market Brief, Live Telemetry Stream,
  and On-Chain Account Auditor (enter a `G...` address, audit on Testnet or Mainnet).
- **Inspector**, with three tabs: Live API Output, HTTP 402 Wire Trace, 3-Line Developer SDK.
- **Verified On-Chain Settlement Ledger**: one row per settled payment (challenge ID, amount,
  ledger, payer).

## Requirements

- Node 22 (pinned in `.nvmrc`; Cloudflare Pages reads it). The root `AGENTS.md` says Node >= 20.
- npm. Run everything below from the repository root.

## Commands

```
npm ci                          # install all workspaces
npm run build                   # once, first: builds packages/mpp-core, which the API needs
npm run dev                     # starts the API and the web app together
npm -w web run dev              # web app only, http://localhost:5173
                                # (build also covers the server and web; web output is in web/dist)
npm -w web test                 # web tests (Vitest, jsdom)
npm -w web run check:settings   # checks the deploy settings files agree
npm test                        # mpp-core and server tests; run after the build
```

Type check only: `npx -w web tsc -b`.

On a fresh clone the API does not start until `packages/mpp-core` is built (`npm run build`), and it also needs
either a `.env` with `CORS_ORIGIN` and `MPP_SECRET_KEY` or `NODE_ENV=development` (see `.env.example` at the repo root).
Checked on a fresh clone of `main` `994bfd2`; see "Judge run-through" in `LANE_C_NOTES.md`. The dev API also
needs to reach Friendbot (to fund its merchant) unless `STELLAR_RECIPIENT_PUBLIC_KEY` is set.

## Settings

All settings are `VITE_*` variables, public and baked into the build. Never put a secret in them.
Fake placeholders are in `.env.example`.

- `VITE_API_BASE_URL`: public address of the API gateway. **When unset or empty**, requests go
  to `/api/...` on the page's own origin. In local dev Vite proxies `/api` to
  `http://localhost:4020` (see `vite.config.ts`). On a static site with no API behind that origin,
  the calls fail and the page shows the "API server offline" banner and the `Offline` pill.
- `VITE_VAULT_CONTRACT_ID`: Soroban vault contract ID on Testnet. Optional; when empty the
  dashboard shows the ID the API reports.
- `VITE_SOROBAN_RPC_URL` and `VITE_NETWORK_PASSPHRASE`: reserved for direct contract calls.
  The UI does not use them yet.

Deploy steps and the API wake-up notes are in `LANE_C_NOTES.md`.

## Mocked or unfinished

- The web app never signs a transaction and holds no keys. It only calls the API, which does
  the funding and payments.
- Payments are Testnet only. The market brief and the account auditor can read Mainnet data
  (read only).
- The Soroban RPC and passphrase settings are unused (above).
- Tests replace `fetch` with mocks, so they do not call a live API or the network.
