import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

/**
 * Security HTTP headers middleware (zero external dependencies).
 */
export function securityHeadersMiddleware(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-XSS-Protection', '0');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
}

/**
 * Lightweight in-memory sliding-window rate limiter to protect Friendbot provisioning
 * and paid gateway routes from abuse.
 */
export function createRateLimiter(options: { windowMs: number; maxRequests: number }) {
  const hits = new Map<string, number[]>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const cutoff = now - options.windowMs;
    const recent = (hits.get(key) || []).filter((ts) => ts > cutoff);

    if (recent.length >= options.maxRequests) {
      res.setHeader('Retry-After', Math.ceil(options.windowMs / 1000).toString());
      res.status(429).json({
        error: 'rate_limit_exceeded',
        message: 'Too many requests. Please retry shortly.',
      });
      return;
    }

    recent.push(now);
    hits.set(key, recent);
    next();
  };
}

/**
 * Generate an HMAC-bound MPP challenge ID (`mpp_<12hex><8hmac>`) <= 24 chars
 * so it fits comfortably inside Stellar's 28-byte Memo.text while preventing forged IDs.
 */
export function createSignedChallengeId(secret: string): string {
  const nonce = crypto.randomBytes(6).toString('hex'); // 12 hex chars
  const mac = crypto.createHmac('sha256', secret).update(nonce).digest('hex').slice(0, 8);
  return `mpp_${nonce}${mac}`; // 4 + 12 + 8 = 24 chars
}

export function verifySignedChallengeId(id: string, secret: string): boolean {
  if (!id.startsWith('mpp_') || id.length !== 24) return false;
  const nonce = id.slice(4, 16);
  const providedMac = id.slice(16, 24);
  const expectedMac = crypto.createHmac('sha256', secret).update(nonce).digest('hex').slice(0, 8);
  return crypto.timingSafeEqual(Buffer.from(providedMac), Buffer.from(expectedMac));
}
