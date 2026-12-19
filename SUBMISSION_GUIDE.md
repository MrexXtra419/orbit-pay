# OrbitPay — Team Execution & DoraHacks Submission Playbook

**Deadline:** December 29, 2026 (12:00 PM / 20:00 UTC)  
**Target:** Top 10 of Stellar Hacks: Full Orbit ($10,000 XLM pool) + Stellar Community Fund (SCF) readiness.

## 1. Two-Person Split (Fastest Path to Submission)

* **Dev 1 (Backend, Stellar & Contract):**
  1. Push `orbit-pay/` to a **public GitHub repo**.
  2. Install Rust + `stellar-cli` (optional 10-min setup) and run `.\scripts\deploy-contract.ps1` to get a real **Soroban Testnet Contract ID** for `contracts/agent-vault`.
  3. Deploy `server/` to Railway/Render (free tier) with a fixed `STELLAR_RECIPIENT_PUBLIC_KEY` funded via Friendbot.
  4. Run `npm run demo:cli` against the live server and copy 3 real Stellar Expert transaction links into `README.md`.

* **Dev 2 (Frontend, Demo & DoraHacks BUIDL):**
  1. Deploy `web/` to Vercel or Cloudflare Pages (point `/api` proxy / base URL to Dev 1's live server).
  2. Test the live URL in an incognito browser to confirm **1-click Friendbot funding + Paid Call + Stream + Cap Guard + Kill-Switch** all work cleanly.
  3. Record a crisp **2-minute Loom/screen walkthrough** showing:
     - Problem (AI agents need bounded micropayments, not credit cards)
     - Live 402 -> Stellar Testnet tx -> Stellar Expert verification
     - Cap Guard rejection & Kill-Switch revocation
  4. Submit the BUIDL on DoraHacks with: public repo URL, live demo URL, Contract ID, sample Tx hashes, and demo video link.

## 2. Judge-Proof Checklist (Before Clicking Submit)
- [ ] `npm install && npm test && npm run build` passes cleanly on a fresh clone
- [ ] Live URL loads with zero console errors
- [ ] At least 3 real Stellar Testnet tx hashes linked in `README.md`
- [ ] Deployed Soroban `ORBIT_VAULT_CONTRACT_ID` pasted in `README.md`
- [ ] All team members added to the DoraHacks BUIDL & agreed on XLM payout split
