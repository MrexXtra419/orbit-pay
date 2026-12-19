import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  createOrbitPayApp,
  parseTrustProxyHops,
  resolveCorsOrigins,
} from '../src/index.js';
import { MppGatewayStore } from '../src/mpp-middleware.js';
import { isTextMemoMatch } from '../src/stellar.js';

const base = {
  corsOrigin: 'https://web.example.test',
  mppSecretKey: 'test-fixture-hmac-secret',
  nodeEnv: 'test',
  disableLiveHorizonIntel: true,
};

// fetch() (undici) may drop the forbidden Origin header, so use node:http for CORS checks.
function getWithOrigin(url: string, origin?: string): Promise<http.IncomingHttpHeaders & { status: number }> {
  return new Promise((resolve, reject) => {
    http
      .get(url, { headers: origin ? { Origin: origin } : {} }, (res) => {
        res.resume();
        resolve({ ...res.headers, status: res.statusCode ?? 0 });
      })
      .on('error', reject);
  });
}

async function withServer<T>(
  opts: Parameters<typeof createOrbitPayApp>[0],
  fn: (baseUrl: string) => Promise<T>
): Promise<T> {
  const { app } = createOrbitPayApp(opts);
  const server = app.listen(0);
  const { port } = server.address() as AddressInfo;
  try {
    return await fn(`http://127.0.0.1:${port}`);
  } finally {
    server.close();
  }
}

test('GET /health returns 200 {status:"ok"} without auth or env values', async () => {
  await withServer(base, async (url) => {
    const res = await fetch(`${url}/health`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { status: 'ok' });
  });
});

test('CORS_ORIGIN fail-closed: missing/empty/wildcard throws outside development', () => {
  for (const nodeEnv of ['production', 'staging', 'test', undefined]) {
    for (const raw of [undefined, '', '  ', ',', '*', 'https://a.test,*']) {
      assert.throws(
        () => resolveCorsOrigins(raw, nodeEnv),
        (err: Error) => err.message.includes('CORS_ORIGIN') && !err.message.includes('a.test'),
        `nodeEnv=${nodeEnv} raw=${raw}`
      );
    }
  }
  assert.throws(
    () => createOrbitPayApp({ ...base, corsOrigin: '' }),
    /CORS_ORIGIN/
  );
  assert.throws(
    () => createOrbitPayApp({ ...base, corsOrigin: '*' }),
    /CORS_ORIGIN/
  );
});

test('CORS_ORIGIN parsing: comma split, trim, trailing-slash strip; dev defaults', () => {
  assert.deepEqual(
    resolveCorsOrigins(' https://a.test/ , https://b.test// ,,', 'production'),
    { allowAny: false, origins: ['https://a.test', 'https://b.test'] }
  );
  assert.deepEqual(resolveCorsOrigins(undefined, 'development'), {
    allowAny: false,
    origins: ['http://localhost:5173'],
  });
  assert.equal(resolveCorsOrigins('*', 'development').allowAny, true);
});

test('CORS matches exact origins only and exposes required headers', async () => {
  await withServer(
    { ...base, corsOrigin: 'https://a.test/, https://b.test' },
    async (url) => {
      const ok = await getWithOrigin(`${url}/health`, 'https://a.test');
      assert.equal(ok['access-control-allow-origin'], 'https://a.test');
      const exposed = String(ok['access-control-expose-headers'] || '');
      assert.match(exposed, /WWW-Authenticate/);
      assert.match(exposed, /Payment-Receipt/);

      const bad = await getWithOrigin(`${url}/health`, 'https://a.test.evil.test');
      assert.equal(bad['access-control-allow-origin'], undefined);

      const none = await fetch(`${url}/health`);
      assert.equal(none.status, 200);
    }
  );
});

test('MPP_SECRET_KEY fail-closed: missing/empty secret throws outside development', () => {
  for (const nodeEnv of ['production', 'staging', 'test', undefined]) {
    for (const secret of [undefined, '']) {
      assert.throws(
        () => new MppGatewayStore(secret, nodeEnv),
        /MPP_SECRET_KEY/,
        `nodeEnv=${nodeEnv}`
      );
    }
  }
  assert.throws(
    () => createOrbitPayApp({ ...base, mppSecretKey: '' }),
    /MPP_SECRET_KEY/
  );
  // development keeps an ephemeral fallback; an explicit key is always honoured
  assert.doesNotThrow(() => new MppGatewayStore(undefined, 'development'));
  assert.doesNotThrow(() => new MppGatewayStore('explicit-key', 'production'));
});

test('parseTrustProxyHops defaults to 1 and accepts non-negative integers', () => {
  assert.equal(parseTrustProxyHops(undefined), 1);
  assert.equal(parseTrustProxyHops(''), 1);
  assert.equal(parseTrustProxyHops('garbage'), 1);
  assert.equal(parseTrustProxyHops('-2'), 1);
  assert.equal(parseTrustProxyHops('1.5'), 1);
  assert.equal(parseTrustProxyHops('0'), 0);
  assert.equal(parseTrustProxyHops('2'), 2);
});

test('rate limiter keys per client IP via X-Forwarded-For when trust proxy = 1', async () => {
  await withServer({ ...base, trustProxyHops: '1' }, async (url) => {
    const hit = (ip: string) => fetch(`${url}/api/status`, { headers: { 'X-Forwarded-For': ip } });
    for (let i = 0; i < 120; i += 1) {
      assert.equal((await hit('203.0.113.1')).status, 200);
    }
    assert.equal((await hit('203.0.113.1')).status, 429);
    assert.equal((await hit('203.0.113.2')).status, 200);
  });
});

test('with trust proxy = 0 all clients collapse to the socket address', async () => {
  await withServer({ ...base, trustProxyHops: '0' }, async (url) => {
    const hit = (ip: string) => fetch(`${url}/api/status`, { headers: { 'X-Forwarded-For': ip } });
    for (let i = 0; i < 120; i += 1) await hit('203.0.113.1');
    assert.equal((await hit('203.0.113.2')).status, 429);
  });
});

test('isTextMemoMatch requires memo_type "text" and an exact memo', () => {
  assert.equal(isTextMemoMatch({ memo_type: 'text', memo: 'mpp_abc' }, 'mpp_abc'), true);
  assert.equal(isTextMemoMatch({ memo_type: 'text', memo: 'mpp_abd' }, 'mpp_abc'), false);
  assert.equal(isTextMemoMatch({ memo_type: 'id', memo: 'mpp_abc' }, 'mpp_abc'), false);
  assert.equal(isTextMemoMatch({ memo_type: 'hash', memo: 'mpp_abc' }, 'mpp_abc'), false);
  assert.equal(isTextMemoMatch({ memo: 'mpp_abc' }, 'mpp_abc'), false);
});
