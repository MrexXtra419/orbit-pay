import {
  Asset,
  Horizon,
  Keypair,
  Memo,
  Networks,
  Operation,
  TransactionBuilder,
} from '@stellar/stellar-sdk';

export const HORIZON_TESTNET_URL =
  process.env.STELLAR_HORIZON_URL || 'https://horizon-testnet.stellar.org';
export const FRIENDBOT_URL = 'https://friendbot.stellar.org';

const horizon = new Horizon.Server(HORIZON_TESTNET_URL);

export interface FundedTestnetAccount {
  publicKey: string;
  secretKey: string;
  balanceXlm: string;
  explorerUrl: string;
}

export interface StellarPaymentResult {
  txHash: string;
  ledger: number;
  explorerUrl: string;
}

export interface OnChainVerificationResult {
  valid: boolean;
  reason?: string;
  payer?: string;
  recipient?: string;
  amountXlm?: string;
  ledger?: number;
  explorerUrl?: string;
  /** On-chain Memo.text of the verified transaction (checked against the challenge ID by the middleware). */
  memo?: string;
}

export function getTxExplorerUrl(txHash: string): string {
  return `https://stellar.expert/explorer/testnet/tx/${txHash}`;
}

export function getAccountExplorerUrl(publicKey: string): string {
  return `https://stellar.expert/explorer/testnet/account/${publicKey}`;
}

export async function createAndFundTestnetAccount(): Promise<FundedTestnetAccount> {
  const keypair = Keypair.random();
  const publicKey = keypair.publicKey();

  const res = await fetch(`${FRIENDBOT_URL}?addr=${encodeURIComponent(publicKey)}`);
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Friendbot funding failed (${res.status}): ${body}`);
  }

  const balanceXlm = await getAccountBalance(publicKey);
  return {
    publicKey,
    secretKey: keypair.secret(),
    balanceXlm,
    explorerUrl: getAccountExplorerUrl(publicKey),
  };
}

export async function getAccountBalance(publicKey: string): Promise<string> {
  const account = await horizon.loadAccount(publicKey);
  const native = account.balances.find((b) => b.asset_type === 'native');
  return native ? Number.parseFloat(native.balance).toFixed(4) : '0.0000';
}

export async function sendStellarMicropayment(params: {
  secretKey: string;
  recipient: string;
  amountXlm: string;
  memoText: string;
}): Promise<StellarPaymentResult> {
  const sourceKeypair = Keypair.fromSecret(params.secretKey);
  const sourceAccount = await horizon.loadAccount(sourceKeypair.publicKey());

  // Stellar Memo.text max length is 28 bytes — our MPP challenge IDs are <= 24 chars
  const safeMemo = params.memoText.slice(0, 28);

  const tx = new TransactionBuilder(sourceAccount, {
    fee: '10000', // 0.001 XLM inclusion fee
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(
      Operation.payment({
        destination: params.recipient,
        asset: Asset.native(),
        amount: Number.parseFloat(params.amountXlm).toFixed(7),
      })
    )
    .addMemo(Memo.text(safeMemo))
    .setTimeout(30)
    .build();

  tx.sign(sourceKeypair);

  const result = await horizon.submitTransaction(tx);
  return {
    txHash: result.hash,
    ledger: result.ledger,
    explorerUrl: getTxExplorerUrl(result.hash),
  };
}

/** Fail-closed memo check: only an exact `text` memo can bind a payment to a challenge. */
export function isTextMemoMatch(
  tx: { memo?: string; memo_type?: string },
  expectedMemo: string
): boolean {
  return tx.memo_type === 'text' && tx.memo === expectedMemo;
}

export async function verifyStellarPaymentOnChain(params: {
  txHash: string;
  expectedRecipient: string;
  expectedMinAmountXlm: number;
  expectedMemo: string;
}): Promise<OnChainVerificationResult> {
  try {
    const tx = await horizon.transactions().transaction(params.txHash).call();
    if (!tx.successful) {
      return { valid: false, reason: 'Stellar transaction did not succeed on-chain.' };
    }

    const expectedMemo = params.expectedMemo.slice(0, 28);
    if (!isTextMemoMatch(tx, expectedMemo)) {
      return {
        valid: false,
        reason: `Transaction memo mismatch: expected "${expectedMemo}", got "${tx.memo ?? ''}".`,
      };
    }

    const opsPage = await horizon.operations().forTransaction(params.txHash).call();
    const paymentOp = opsPage.records.find(
      (op): op is Horizon.ServerApi.PaymentOperationRecord =>
        op.type === 'payment' &&
        op.asset_type === 'native' &&
        op.to === params.expectedRecipient
    );

    if (!paymentOp) {
      return {
        valid: false,
        reason: `No native XLM payment operation found to recipient ${params.expectedRecipient}.`,
      };
    }

    const paidAmount = Number.parseFloat(paymentOp.amount);
    if (paidAmount + 1e-7 < params.expectedMinAmountXlm) {
      return {
        valid: false,
        reason: `Underpayment: paid ${paidAmount} XLM, required ${params.expectedMinAmountXlm} XLM.`,
      };
    }

    return {
      valid: true,
      payer: paymentOp.from,
      recipient: paymentOp.to,
      amountXlm: paidAmount.toFixed(7),
      ledger: tx.ledger_attr,
      explorerUrl: getTxExplorerUrl(params.txHash),
      memo: tx.memo,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { valid: false, reason: `On-chain verification failed: ${message}` };
  }
}
