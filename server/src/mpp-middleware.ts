import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import {
  challengeMemoMatches,
  formatPaymentReceiptHeader,
  formatWwwAuthenticate,
  isChallengeExpired,
  parseAuthorizationHeader,
  xlmToStroops,
  type MppChallenge,
  type MppIntent,
  type MppReceipt,
} from '@orbit-pay/mpp-core';
import { createSignedChallengeId, verifySignedChallengeId } from './security.js';
import { verifyStellarPaymentOnChain, type OnChainVerificationResult } from './stellar.js';

export interface StoredChallenge {
  challenge: MppChallenge;
  settled: boolean;
  createdAt: number;
}

export interface MppVerifierFn {
  (params: {
    txHash: string;
    expectedRecipient: string;
    expectedMinAmountXlm: number;
    expectedMemo: string;
  }): Promise<OnChainVerificationResult>;
}

export class MppGatewayStore {
  public readonly challenges = new Map<string, StoredChallenge>();
  public readonly usedTxHashes = new Set<string>();
  public readonly receipts: MppReceipt[] = [];
  private readonly hmacSecret: string;

  constructor(hmacSecret?: string, nodeEnv: string | undefined = process.env.NODE_ENV) {
    if (hmacSecret) {
      this.hmacSecret = hmacSecret;
    } else if (nodeEnv === 'development') {
      // Dev-only ephemeral secret; challenges do not survive restarts.
      this.hmacSecret = crypto.randomBytes(32).toString('hex');
    } else {
      throw new Error('MPP_SECRET_KEY must be set outside development.');
    }
  }

  public isValidSignedId(id: string): boolean {
    return verifySignedChallengeId(id, this.hmacSecret);
  }

  public createChallenge(params: {
    amountXlm: number;
    description: string;
    endpoint: string;
    intent: MppIntent;
    recipient: string;
    realm: string;
    vaultContractId?: string;
  }): MppChallenge {
    const id = createSignedChallengeId(this.hmacSecret);
    const amountStr = params.amountXlm.toFixed(7);
    const challenge: MppChallenge = {
      id,
      realm: params.realm,
      method: 'stellar',
      intent: params.intent,
      request: {
        amount: amountStr,
        amountStroops: xlmToStroops(amountStr).toString(),
        asset: 'XLM',
        recipient: params.recipient,
        network: 'stellar:testnet',
        description: params.description,
        endpoint: params.endpoint,
        expiresAt: Math.floor(Date.now() / 1000) + 300,
        vaultContractId: params.vaultContractId || undefined,
      },
    };
    this.challenges.set(id, {
      challenge,
      settled: false,
      createdAt: Date.now(),
    });
    return challenge;
  }

  public recordReceipt(receipt: MppReceipt): void {
    this.receipts.unshift(receipt);
    if (this.receipts.length > 50) {
      this.receipts.pop();
    }
  }
}

export function createMppMiddleware(options: {
  store: MppGatewayStore;
  amountXlm: number;
  description: string;
  intent?: MppIntent;
  getRecipient: () => string;
  getVaultContractId?: () => string | undefined;
  verifier?: MppVerifierFn;
}) {
  const verifyFn = options.verifier ?? verifyStellarPaymentOnChain;
  const intent: MppIntent = options.intent ?? 'charge';

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    res.setHeader('Access-Control-Expose-Headers', 'WWW-Authenticate, Payment-Receipt');

    const authHeader = req.header('Authorization');
    const credential = parseAuthorizationHeader(authHeader);

    // Step 1: No payment credential -> emit standard HTTP 402 + HMAC-bound WWW-Authenticate: Payment
    if (!credential) {
      const challenge = options.store.createChallenge({
        amountXlm: options.amountXlm,
        description: options.description,
        endpoint: req.originalUrl,
        intent,
        recipient: options.getRecipient(),
        realm: req.hostname || 'orbitpay.local',
        vaultContractId: options.getVaultContractId?.(),
      });

      const wwwAuth = formatWwwAuthenticate(challenge);
      res.setHeader('WWW-Authenticate', wwwAuth);
      res.status(402).json({
        error: 'payment_required',
        protocol: 'stellar-mpp/2026',
        message: `Payment of ${challenge.request.amount} XLM required on Stellar Testnet.`,
        challenge,
        wwwAuthenticate: wwwAuth,
      });
      return;
    }

    // Step 2: Cryptographic HMAC check on challenge ID (blocks forged IDs)
    if (!options.store.isValidSignedId(credential.challengeId)) {
      res.status(402).json({
        error: 'invalid_challenge_signature',
        message: 'MPP challenge ID failed HMAC authenticity verification.',
      });
      return;
    }

    // Step 3: Validate challenge existence, expiry, and replay protection
    const stored = options.store.challenges.get(credential.challengeId);
    if (!stored) {
      res.status(402).json({
        error: 'unknown_challenge',
        message: `MPP challenge "${credential.challengeId}" was not found or expired.`,
      });
      return;
    }

    if (stored.settled || options.store.usedTxHashes.has(credential.txHash)) {
      res.status(409).json({
        error: 'replay_detected',
        message: 'Replay attack blocked: challenge ID or Stellar transaction hash was already settled.',
        challengeId: credential.challengeId,
        txHash: credential.txHash,
      });
      return;
    }

    if (isChallengeExpired(stored.challenge)) {
      res.status(402).json({
        error: 'challenge_expired',
        message: 'MPP challenge expired. Request a fresh 402 challenge.',
      });
      return;
    }

    // Step 4: Independently verify payment on Stellar Testnet Horizon
    const verification = await verifyFn({
      txHash: credential.txHash,
      expectedRecipient: stored.challenge.request.recipient,
      expectedMinAmountXlm: Number.parseFloat(stored.challenge.request.amount),
      expectedMemo: stored.challenge.id,
    });

    if (!verification.valid) {
      res.status(402).json({
        error: 'payment_verification_failed',
        message: verification.reason || 'On-chain verification failed.',
      });
      return;
    }

    // Fail-closed: the on-chain memo must be exactly the challenge ID, even for injected verifiers.
    if (!challengeMemoMatches(stored.challenge.id, verification.memo)) {
      res.status(402).json({
        error: 'memo_mismatch',
        message: 'Transaction memo does not match the MPP challenge ID.',
      });
      return;
    }

    // Step 5: Mark settled & attach Payment-Receipt header
    stored.settled = true;
    options.store.usedTxHashes.add(credential.txHash);

    const receipt: MppReceipt = {
      status: 'settled',
      challengeId: stored.challenge.id,
      txHash: credential.txHash,
      payer: verification.payer || credential.payer,
      recipient: stored.challenge.request.recipient,
      amount: verification.amountXlm || stored.challenge.request.amount,
      asset: 'XLM',
      network: 'stellar:testnet',
      ledger: verification.ledger,
      settledAt: new Date().toISOString(),
      explorerUrl:
        verification.explorerUrl || `https://stellar.expert/explorer/testnet/tx/${credential.txHash}`,
    };

    options.store.recordReceipt(receipt);
    res.setHeader('Payment-Receipt', formatPaymentReceiptHeader(receipt));
    res.locals.mppReceipt = receipt;
    next();
  };
}
