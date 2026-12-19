import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import cors from 'cors';
import {
  evaluateSpendingPolicy,
  formatAuthorizationHeader,
  parseAuthorizationHeader,
  parsePaymentReceiptHeader,
  parseWwwAuthenticate,
  type AgentSpendingPolicy,
  type MppReceipt,
} from '@orbit-pay/mpp-core';
import {
  createAndFundTestnetAccount,
  getAccountBalance,
  getAccountExplorerUrl,
  sendStellarMicropayment,
} from './stellar.js';
import {
  fetchLiveStellarNetworkSnapshot,
  fetchLiveXlmUsdcOrderbook,
  runLiveStellarAccountAudit,
} from './stellar-intel.js';
import { createRateLimiter, securityHeadersMiddleware } from './security.js';
import { createMppMiddleware, MppGatewayStore, type MppVerifierFn } from './mpp-middleware.js';

interface ManagedAgent {
  publicKey: string;
  secretKey: string;
  explorerUrl: string;
  policy: AgentSpendingPolicy;
  lastSettledAuthHeader?: string;
  lastSettledEndpoint?: string;
}

export interface CreateAppOptions {
  recipientPublicKey?: string;
  verifier?: MppVerifierFn;
  vaultContractId?: string;
  disableLiveHorizonIntel?: boolean;
  /** Explicit overrides so callers/tests do not depend on process.env. */
  corsOrigin?: string;
  mppSecretKey?: string;
  nodeEnv?: string;
  trustProxyHops?: string;
}

export interface ResolvedCors {
  allowAny: boolean;
  origins: string[];
}

/**
 * Resolve CORS_ORIGIN (comma-separated). Fail-closed outside explicit development:
 * missing/empty or wildcard values throw (message never echoes configured values).
 */
export function resolveCorsOrigins(raw: string | undefined, nodeEnv: string | undefined): ResolvedCors {
  const isDev = nodeEnv === 'development';
  const entries = (raw ?? '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter((o) => o.length > 0);

  if (entries.length === 0) {
    if (isDev) return { allowAny: false, origins: ['http://localhost:5173'] };
    throw new Error('CORS_ORIGIN must be set to explicit origin(s) outside development.');
  }
  if (entries.includes('*')) {
    if (isDev) return { allowAny: true, origins: [] };
    throw new Error('CORS_ORIGIN must not be a wildcard outside development.');
  }
  return { allowAny: false, origins: entries };
}

/**
 * Number of trusted reverse-proxy hops (Render terminates TLS behind one proxy).
 * Env TRUST_PROXY_HOPS: non-negative integer; invalid -> 1; '0' disables.
 */
export function parseTrustProxyHops(raw: string | undefined): number {
  const v = (raw ?? '').trim();
  return /^\d+$/.test(v) ? Number(v) : 1;
}

export function createOrbitPayApp(options: CreateAppOptions = {}) {
  const app = express();
  app.disable('x-powered-by');
  // Single proxy hop by default so req.ip (and the rate limiter) is the real client, not Render's proxy.
  app.set('trust proxy', parseTrustProxyHops(options.trustProxyHops ?? process.env.TRUST_PROXY_HOPS));
  const nodeEnv = options.nodeEnv ?? process.env.NODE_ENV;
  const corsConfig = resolveCorsOrigins(options.corsOrigin ?? process.env.CORS_ORIGIN, nodeEnv);
  const store = new MppGatewayStore(options.mppSecretKey ?? process.env.MPP_SECRET_KEY, nodeEnv);
  app.use(securityHeadersMiddleware);
  app.use(
    cors({
      origin: corsConfig.allowAny
        ? '*'
        : (origin, cb) => {
            // No Origin header (curl, same-origin, server-to-server) is allowed as before.
            cb(null, !origin || corsConfig.origins.includes(origin.replace(/\/+$/, '')));
          },
      exposedHeaders: ['WWW-Authenticate', 'Payment-Receipt'],
    })
  );
  app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({ status: 'ok' });
  });
  app.use(express.json({ limit: '64kb' }));

  const provisionLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 15 });
  const apiLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 120 });
  app.use('/api', apiLimiter);

  const agents = new Map<string, ManagedAgent>();
  let recipientPublicKey = options.recipientPublicKey || process.env.STELLAR_RECIPIENT_PUBLIC_KEY || '';
  const vaultContractId =
    options.vaultContractId ||
    process.env.ORBIT_VAULT_CONTRACT_ID ||
    'CAJONEJXXVE64YQCIHJNLYIGIDPGH6OSR4DKGHM4W6IOMYM5OYA5NJMB';

  const getRecipient = () => {
    if (!recipientPublicKey) {
      throw new Error('Merchant recipient Stellar account is still initializing.');
    }
    return recipientPublicKey;
  };

  // --- Paid MPP Endpoints (Real Live Stellar Data, Zero Mock Placeholders) ---

  app.post(
    '/api/ai/analyze',
    createMppMiddleware({
      store,
      amountXlm: 0.25,
      description: 'Live Stellar Mainnet Telemetry & XLM/USDC Liquidity Brief',
      intent: 'charge',
      getRecipient,
      getVaultContractId: () => vaultContractId || undefined,
      verifier: options.verifier,
    }),
    async (req: Request, res: Response) => {
      const prompt = String(req.body?.prompt || 'Live Stellar Mainnet liquidity & throughput brief').slice(0, 240);
      const receipt = res.locals.mppReceipt as MppReceipt;

      try {
        if (options.disableLiveHorizonIntel) {
          res.json({
            service: 'OrbitPay Live Stellar Intelligence API',
            prompt,
            generatedAt: new Date().toISOString(),
            receipt,
          });
          return;
        }

        const [network, orderbook] = await Promise.all([
          fetchLiveStellarNetworkSnapshot(),
          fetchLiveXlmUsdcOrderbook(),
        ]);

        const feeStatus =
          network.p90FeeStroops <= 1000
            ? 'LOW CONGESTION — ideal for sub-cent MPP agent micropayments'
            : 'MODERATE FEE PRESSURE — recommend p90 inclusion fee';

        res.json({
          service: 'OrbitPay Live Stellar Intelligence API',
          prompt,
          dataSource: 'Live Stellar Mainnet Horizon (horizon.stellar.org)',
          generatedAt: new Date().toISOString(),
          network,
          orderbook,
          insights: [
            `Mainnet Ledger #${network.latestLedger} (Protocol v${network.protocolVersion}) averaging ${network.avgTxPerLedger} tx/ledger & ${network.avgOpsPerLedger} ops/ledger.`,
            `Live SDEX XLM/USDC mid-price: $${orderbook.midPriceUsdc} (bid $${orderbook.bestBidUsdc} / ask $${orderbook.bestAskUsdc}, spread ${orderbook.spreadBps} bps).`,
            `Fee posture: p50=${network.p50FeeStroops} / p90=${network.p90FeeStroops} stroops (${feeStatus}).`,
          ],
          receipt,
        });
      } catch (err) {
        res.status(502).json({
          error: 'upstream_horizon_error',
          message: err instanceof Error ? err.message : String(err),
          receipt,
        });
      }
    }
  );

  app.post(
    '/api/ai/stream-chunk',
    createMppMiddleware({
      store,
      amountXlm: 0.1,
      description: 'Live Metered Stellar Telemetry Stream Chunk (MPP Session)',
      intent: 'session',
      getRecipient,
      getVaultContractId: () => vaultContractId || undefined,
      verifier: options.verifier,
    }),
    async (req: Request, res: Response) => {
      const chunkIndex = Math.max(1, Math.min(3, Number(req.body?.chunkIndex ?? 1)));
      const receipt = res.locals.mppReceipt as MppReceipt;

      try {
        let content = '';
        let metrics: Record<string, unknown> = {};

        if (chunkIndex === 1) {
          const net = await fetchLiveStellarNetworkSnapshot();
          metrics = { ...net };
          content = `[Chunk 1/3 · Live Mainnet] Ledger #${net.latestLedger} (Protocol v${net.protocolVersion}) closed at ${net.closedAt} — ${net.avgTxPerLedger} tx/ledger, p90 fee ${net.p90FeeStroops} stroops.`;
        } else if (chunkIndex === 2) {
          const ob = await fetchLiveXlmUsdcOrderbook();
          metrics = { ...ob };
          content = `[Chunk 2/3 · Live SDEX] XLM/USDC mid $${ob.midPriceUsdc} | Bid $${ob.bestBidUsdc} / Ask $${ob.bestAskUsdc} | Spread ${ob.spreadBps} bps | Top-10 depth ${ob.bidDepthXlm} / ${ob.askDepthXlm} XLM.`;
        } else {
          const [net, ob] = await Promise.all([
            fetchLiveStellarNetworkSnapshot(),
            fetchLiveXlmUsdcOrderbook(),
          ]);
          const callCostUsd = (0.1 * ob.midPriceUsdc).toFixed(4);
          metrics = { settledLedger: receipt.ledger, estimatedChunkCostUsd: callCostUsd };
          content = `[Chunk 3/3 · Verdict] Each 0.10 XLM MPP chunk costs ~$${callCostUsd} USD at live SDEX mid-price on Protocol v${net.protocolVersion}. Settled on Testnet Ledger #${receipt.ledger ?? 'live'}.`;
        }

        res.json({
          service: 'OrbitPay Live Metered Telemetry Stream',
          chunkIndex,
          costXlm: '0.1000000',
          content,
          metrics,
          receipt,
        });
      } catch (err) {
        res.status(502).json({
          error: 'stream_upstream_error',
          message: err instanceof Error ? err.message : String(err),
          receipt,
        });
      }
    }
  );

  app.post(
    '/api/ai/deep-audit',
    createMppMiddleware({
      store,
      amountXlm: 0.8,
      description: 'Live On-Chain Stellar Account Security & Signer Audit',
      intent: 'charge',
      getRecipient,
      getVaultContractId: () => vaultContractId || undefined,
      verifier: options.verifier,
    }),
    async (req: Request, res: Response) => {
      const targetAddress = String(req.body?.target || getRecipient()).trim();
      const targetNetwork =
        req.body?.network === 'stellar:pubnet' ? 'stellar:pubnet' : 'stellar:testnet';
      const receipt = res.locals.mppReceipt as MppReceipt;

      try {
        const audit = await runLiveStellarAccountAudit(targetAddress, targetNetwork);
        res.json({
          service: 'OrbitPay Live On-Chain Security Auditor',
          audit,
          receipt,
        });
      } catch (err) {
        res.status(400).json({
          error: 'audit_target_error',
          message: err instanceof Error ? err.message : String(err),
          receipt,
        });
      }
    }
  );

  // --- Gateway Status & Agent Management ---

  app.get('/api/status', async (_req: Request, res: Response) => {
    try {
      const merchantBalanceXlm = recipientPublicKey
        ? await getAccountBalance(recipientPublicKey).catch(() => '0.0000')
        : '0.0000';

      const totalSettledXlm = store.receipts
        .reduce((acc, r) => acc + Number.parseFloat(r.amount), 0)
        .toFixed(4);

      res.json({
        name: 'OrbitPay MPP Gateway',
        network: 'stellar:testnet',
        protocol: 'HTTP 402 / Stellar Machine Payments Protocol (MPP)',
        security: {
          challengeAuth: 'HMAC-SHA256 Signed Challenge IDs',
          replayProtection: 'Challenge ID + TxHash Single-Use Lock',
          onChainVerification: 'Stellar Horizon Memo + Amount + Recipient Check',
        },
        merchantPublicKey: recipientPublicKey,
        merchantBalanceXlm,
        merchantExplorerUrl: recipientPublicKey ? getAccountExplorerUrl(recipientPublicKey) : '',
        vaultContractId: vaultContractId || null,
        endpoints: [
          { path: '/api/ai/analyze', priceXlm: 0.25, intent: 'charge', label: 'Live Stellar Market Brief' },
          { path: '/api/ai/stream-chunk', priceXlm: 0.1, intent: 'session', label: 'Live Telemetry Stream' },
          { path: '/api/ai/deep-audit', priceXlm: 0.8, intent: 'charge', label: 'Live Account Security Audit' },
        ],
        stats: {
          totalCallsSettled: store.receipts.length,
          totalSettledXlm,
          activeAgents: agents.size,
        },
        receipts: store.receipts,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/api/agent/provision', provisionLimiter, async (req: Request, res: Response) => {
    try {
      const label = String(req.body?.label || 'Orbit Autonomous Agent').slice(0, 64);
      const maxPerCallXlm = Math.max(0.05, Math.min(100, Number(req.body?.maxPerCallXlm ?? 0.5)));
      const maxSessionBudgetXlm = Math.max(
        maxPerCallXlm,
        Math.min(500, Number(req.body?.maxSessionBudgetXlm ?? 2.0))
      );

      const funded = await createAndFundTestnetAccount();
      const policy: AgentSpendingPolicy = {
        agentPublicKey: funded.publicKey,
        label,
        maxPerCallXlm,
        maxSessionBudgetXlm,
        spentXlm: 0,
        active: true,
        callsCount: 0,
        updatedAt: new Date().toISOString(),
      };

      agents.set(funded.publicKey, {
        publicKey: funded.publicKey,
        secretKey: funded.secretKey,
        explorerUrl: funded.explorerUrl,
        policy,
      });

      res.status(201).json({
        publicKey: funded.publicKey,
        balanceXlm: funded.balanceXlm,
        explorerUrl: funded.explorerUrl,
        policy,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.get('/api/agent/:publicKey', async (req: Request, res: Response) => {
    const publicKey = String(req.params.publicKey);
    const agent = agents.get(publicKey);
    if (!agent) {
      res.status(404).json({ error: 'Agent not found. Provision a Testnet agent first.' });
      return;
    }
    const balanceXlm = await getAccountBalance(agent.publicKey).catch(() => '0.0000');
    res.json({
      publicKey: agent.publicKey,
      balanceXlm,
      explorerUrl: agent.explorerUrl,
      policy: agent.policy,
      canTestReplay: Boolean(agent.lastSettledAuthHeader),
    });
  });

  app.put('/api/agent/:publicKey/policy', (req: Request, res: Response) => {
    const publicKey = String(req.params.publicKey);
    const agent = agents.get(publicKey);
    if (!agent) {
      res.status(404).json({ error: 'Agent not found.' });
      return;
    }

    if (req.body?.maxPerCallXlm !== undefined) {
      const val = Number(req.body.maxPerCallXlm);
      if (Number.isFinite(val) && val > 0 && val <= 100) agent.policy.maxPerCallXlm = val;
    }
    if (req.body?.maxSessionBudgetXlm !== undefined) {
      const val = Number(req.body.maxSessionBudgetXlm);
      if (Number.isFinite(val) && val > 0 && val <= 500) agent.policy.maxSessionBudgetXlm = val;
    }
    if (req.body?.active !== undefined) {
      agent.policy.active = Boolean(req.body.active);
    }
    if (req.body?.resetSpent === true) {
      agent.policy.spentXlm = 0;
      agent.policy.callsCount = 0;
    }
    agent.policy.updatedAt = new Date().toISOString();

    res.json({ policy: agent.policy });
  });

  /**
   * 1-Click Replay Attack Proof:
   * Intentionally replays the agent's last settled Authorization: Payment credential
   * to demonstrate HTTP 409 Conflict double-spend defense live.
   */
  app.post('/api/agent/:publicKey/replay-test', async (req: Request, res: Response) => {
    const publicKey = String(req.params.publicKey);
    const agent = agents.get(publicKey);
    if (!agent || !agent.lastSettledAuthHeader || !agent.lastSettledEndpoint) {
      res.status(400).json({
        error: 'Run at least one settled paid call first before testing replay defense.',
      });
      return;
    }

    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const replayRes = await fetch(`${baseUrl}${agent.lastSettledEndpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: agent.lastSettledAuthHeader,
      },
      body: JSON.stringify({ prompt: 'Simulated replay attack' }),
    });

    const body = await replayRes.json();
    res.status(200).json({
      status: replayRes.status === 409 ? 'replay_blocked' : 'unexpected',
      httpStatus: replayRes.status,
      body,
      wireTrace: [
        {
          step: '1. Attacker Replays Previously Settled Credential',
          status: `POST ${agent.lastSettledEndpoint}`,
          detail: {
            authorizationHeader: agent.lastSettledAuthHeader,
            decodedCredential: parseAuthorizationHeader(agent.lastSettledAuthHeader),
          },
        },
        {
          step: '2. Gateway Replay Defense -> HTTP 409 Conflict',
          status: replayRes.status,
          detail: body as Record<string, unknown>,
        },
      ],
    });
  });

  /**
   * Autonomous Agent Execution Endpoint:
   * Executes the real HTTP 402 -> Spending Policy Check -> Stellar Testnet Payment -> Verified Retry flow.
   */
  app.post('/api/agent/:publicKey/run', async (req: Request, res: Response) => {
    const publicKey = String(req.params.publicKey);
    const agent = agents.get(publicKey);
    if (!agent) {
      res.status(404).json({ error: 'Agent not found. Provision a Testnet agent first.' });
      return;
    }

    const endpoint = String(req.body?.endpoint || '/api/ai/analyze');
    const allowedEndpoints = new Set(['/api/ai/analyze', '/api/ai/stream-chunk', '/api/ai/deep-audit']);
    if (!allowedEndpoints.has(endpoint)) {
      res.status(400).json({ error: `Unsupported endpoint: ${endpoint}` });
      return;
    }

    const payload = req.body?.payload ?? {};
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const targetUrl = `${baseUrl}${endpoint}`;
    const wireTrace: Array<{ step: string; status: number | string; detail: Record<string, unknown> }> = [];

    try {
      // 1. Agent calls protected API without payment
      const initialRes = await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const wwwAuthHeader = initialRes.headers.get('www-authenticate') || '';
      const challenge = parseWwwAuthenticate(wwwAuthHeader);

      wireTrace.push({
        step: '1. Initial Request -> HTTP 402 Challenge (HMAC-Signed)',
        status: initialRes.status,
        detail: {
          endpoint,
          wwwAuthenticate: wwwAuthHeader,
          decodedChallenge: challenge,
          challengeId: challenge?.id,
          amountXlm: challenge?.request.amount,
          intent: challenge?.intent,
          recipient: challenge?.request.recipient,
        },
      });

      if (initialRes.status !== 402 || !challenge) {
        res.status(502).json({ error: 'Expected HTTP 402 MPP challenge from endpoint.', wireTrace });
        return;
      }

      // 2. Agent evaluates Spending-Cap Policy BEFORE signing XDR
      const requestedXlm = Number.parseFloat(challenge.request.amount);
      const decision = evaluateSpendingPolicy(agent.policy, requestedXlm);

      wireTrace.push({
        step: '2. Spending-Cap Policy Guard',
        status: decision.allowed ? 'ALLOWED' : `BLOCKED (${decision.code})`,
        detail: {
          requestedXlm,
          maxPerCallXlm: agent.policy.maxPerCallXlm,
          spentXlm: agent.policy.spentXlm,
          maxSessionBudgetXlm: agent.policy.maxSessionBudgetXlm,
          active: agent.policy.active,
          reason: decision.reason ?? 'Within delegated spending policy',
        },
      });

      if (!decision.allowed) {
        res.status(403).json({
          status: 'policy_blocked',
          code: decision.code,
          reason: decision.reason,
          policy: agent.policy,
          wireTrace,
        });
        return;
      }

      // 3. Agent signs & broadcasts REAL Stellar Testnet payment with memo = challenge.id
      const payment = await sendStellarMicropayment({
        secretKey: agent.secretKey,
        recipient: challenge.request.recipient,
        amountXlm: challenge.request.amount,
        memoText: challenge.id,
      });

      wireTrace.push({
        step: '3. Stellar Testnet Settlement',
        status: `LEDGER #${payment.ledger}`,
        detail: {
          txHash: payment.txHash,
          memo: challenge.id,
          amountXlm: challenge.request.amount,
          explorerUrl: payment.explorerUrl,
        },
      });

      // 4. Agent retries API with Authorization: Payment credential="..."
      const authHeader = formatAuthorizationHeader({
        challengeId: challenge.id,
        txHash: payment.txHash,
        payer: agent.publicKey,
        network: 'stellar:testnet',
        intent: challenge.intent,
      });

      const paidRes = await fetch(targetUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: authHeader,
        },
        body: JSON.stringify(payload),
      });

      const receiptHeader = paidRes.headers.get('payment-receipt') || '';
      const receipt = parsePaymentReceiptHeader(receiptHeader);
      const data = await paidRes.json();

      wireTrace.push({
        step: '4. Horizon On-Chain Verification -> HTTP 200 + Payment-Receipt',
        status: paidRes.status,
        detail: {
          authorizationHeader: authHeader,
          decodedCredential: parseAuthorizationHeader(authHeader),
          paymentReceiptHeader: receiptHeader,
          decodedReceipt: receipt,
          verifiedOnChain: paidRes.ok,
        },
      });

      if (paidRes.ok) {
        agent.policy.spentXlm = Number((agent.policy.spentXlm + requestedXlm).toFixed(7));
        agent.policy.callsCount += 1;
        agent.policy.updatedAt = new Date().toISOString();
        agent.lastSettledAuthHeader = authHeader;
        agent.lastSettledEndpoint = endpoint;
      }

      const balanceXlm = await getAccountBalance(agent.publicKey).catch(() => '0.0000');

      res.status(paidRes.status).json({
        status: paidRes.ok ? 'settled' : 'failed',
        balanceXlm,
        policy: agent.policy,
        canTestReplay: Boolean(agent.lastSettledAuthHeader),
        receipt,
        data,
        wireTrace,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : String(err),
        wireTrace,
      });
    }
  });

  return {
    app,
    store,
    setRecipientPublicKey: (pk: string) => {
      recipientPublicKey = pk;
    },
  };
}

// Start server when executed directly
const isDirectRun =
  process.argv[1] &&
  (process.argv[1].endsWith('index.ts') || process.argv[1].endsWith('index.js'));

if (isDirectRun) {
  const PORT = Number(process.env.PORT || 4020);
  const { app, setRecipientPublicKey } = createOrbitPayApp();

  (async () => {
    if (!process.env.STELLAR_RECIPIENT_PUBLIC_KEY) {
      console.log('[OrbitPay] No STELLAR_RECIPIENT_PUBLIC_KEY set — provisioning fresh Testnet merchant via Friendbot...');
      const merchant = await createAndFundTestnetAccount();
      setRecipientPublicKey(merchant.publicKey);
      console.log(`[OrbitPay] Merchant Testnet Account: ${merchant.publicKey}`);
      console.log(`[OrbitPay] Explorer: ${merchant.explorerUrl}`);
    } else {
      console.log(`[OrbitPay] Using configured Merchant Account: ${process.env.STELLAR_RECIPIENT_PUBLIC_KEY}`);
    }

    app.listen(PORT, '0.0.0.0', () => {
      console.log(`[OrbitPay] Stellar MPP (HTTP 402) Gateway listening on 0.0.0.0:${PORT}`);
    });
  })().catch((err) => {
    console.error('[OrbitPay] Fatal startup error:', err);
    process.exit(1);
  });
}
