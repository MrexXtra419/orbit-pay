/**
 * Standalone Autonomous AI Agent CLI Demo
 * Demonstrates an external Node.js agent negotiating HTTP 402 (Stellar MPP)
 * and settling a real Stellar Testnet micropayment automatically.
 *
 * Usage: npm run demo:cli (while server is running on http://localhost:4020)
 */
import {
  formatAuthorizationHeader,
  parsePaymentReceiptHeader,
  parseWwwAuthenticate,
} from '@orbit-pay/mpp-core';
import { createAndFundTestnetAccount, sendStellarMicropayment } from './stellar.js';

const GATEWAY_URL = process.env.ORBIT_GATEWAY_URL || 'http://localhost:4020';

async function main() {
  console.log('\n=== OrbitPay Autonomous Agent CLI (Stellar Testnet MPP) ===\n');

  console.log('1. Provisioning & funding autonomous agent wallet via Stellar Friendbot...');
  const wallet = await createAndFundTestnetAccount();
  console.log(`   Agent Public Key: ${wallet.publicKey}`);
  console.log(`   Starting Balance: ${wallet.balanceXlm} XLM\n`);

  console.log(`2. Calling paid AI endpoint: POST ${GATEWAY_URL}/api/ai/analyze`);
  const firstRes = await fetch(`${GATEWAY_URL}/api/ai/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: 'Summarize Stellar 2026 agent payment rails' }),
  });

  if (firstRes.status !== 402) {
    throw new Error(`Expected HTTP 402, received ${firstRes.status}`);
  }

  const wwwAuth = firstRes.headers.get('www-authenticate') || '';
  const challenge = parseWwwAuthenticate(wwwAuth);
  if (!challenge) {
    throw new Error(`Could not parse WWW-Authenticate header: ${wwwAuth}`);
  }

  console.log(`   <- HTTP 402 Payment Required`);
  console.log(`   Challenge ID: ${challenge.id}`);
  console.log(`   Amount:       ${challenge.request.amount} XLM`);
  console.log(`   Recipient:    ${challenge.request.recipient}\n`);

  console.log('3. Signing & broadcasting real Stellar Testnet payment (memo = challengeId)...');
  const payment = await sendStellarMicropayment({
    secretKey: wallet.secretKey,
    recipient: challenge.request.recipient,
    amountXlm: challenge.request.amount,
    memoText: challenge.id,
  });
  console.log(`   Tx Hash:  ${payment.txHash}`);
  console.log(`   Ledger:   #${payment.ledger}`);
  console.log(`   Explorer: ${payment.explorerUrl}\n`);

  console.log('4. Retrying API request with Authorization: Payment credential...');
  const authHeader = formatAuthorizationHeader({
    challengeId: challenge.id,
    txHash: payment.txHash,
    payer: wallet.publicKey,
    network: 'stellar:testnet',
    intent: challenge.intent,
  });

  const paidRes = await fetch(`${GATEWAY_URL}/api/ai/analyze`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: authHeader,
    },
    body: JSON.stringify({ prompt: 'Summarize Stellar 2026 agent payment rails' }),
  });

  const receipt = parsePaymentReceiptHeader(paidRes.headers.get('payment-receipt') || undefined);
  const body = await paidRes.json();

  console.log(`   <- HTTP ${paidRes.status} OK`);
  console.log(`   Payment-Receipt verified: ${receipt?.status} (tx: ${receipt?.txHash})`);
  console.log('\n   AI Payload Returned:');
  console.log(JSON.stringify(body, null, 2));
}

main().catch((err) => {
  console.error('\nCLI Agent Demo failed:', err);
  process.exit(1);
});
