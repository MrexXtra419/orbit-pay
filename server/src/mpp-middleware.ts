import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import {
  formatPaymentReceiptHeader,
  formatWwwAuthenticate,
  parseAuthorizationHeader,
  xlmToStroops,
  type MppChallenge,
  type MppIntent,
  type MppReceipt,
} from '@orbit-pay/mpp-core';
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

  public createChallenge(params: {
    amountXlm: number;
    description: string;
    endpoint: string;
    intent: MppIntent;
    recipient: string;
    realm: string;
    vaultContractId?: string;
  }): MppChallenge {
    const id = `mpp_${crypto.randomBytes(8).toString('hex')}`;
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

    // Step 1: No payment credential -> emit standard HTTP 402 + WWW-Authenticate: Payment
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

    // Step 2: Validate challenge existence, expiry, and replay protection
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
        message: 'Challenge or Stellar transaction hash has already been settled.',
      });
      return;
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (nowSec > stored.challenge.request.expiresAt) {
      res.status(402).json({
        error: 'challenge_expired',
        message: 'MPP challenge expired. Request a fresh 402 challenge.',
      });
      return;
    }

    // Step 3: Independently verify payment on Stellar Testnet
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

    // Step 4: Mark settled & attach Payment-Receipt header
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
      explorerUrl: verification.explorerUrl || `https://stellar.expert/explorer/testnet/tx/${credential.txHash}`,
    };

    options.store.recordReceipt(receipt);
    res.setHeader('Payment-Receipt', formatPaymentReceiptHeader(receipt));
    res.locals.mppReceipt = receipt;
    next();
  };
}
