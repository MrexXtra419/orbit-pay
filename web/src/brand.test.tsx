import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { applyBrand } from '../brand-plugin';

vi.mock('./brand', () => ({ PRODUCT_NAME: 'ZetaPay' }));

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      new Response(
        JSON.stringify({
          name: 'x',
          network: 'stellar:testnet',
          protocol: 'mpp',
          merchantPublicKey: 'G' + 'A'.repeat(55),
          merchantBalanceXlm: '1',
          merchantExplorerUrl: 'https://stellar.expert/explorer/testnet/account/x',
          vaultContractId: null,
          stats: { totalCallsSettled: 0, totalSettledXlm: '0.0000', activeAgents: 0 },
          receipts: [],
        }),
        { status: 200 }
      )
    )
  );
});
afterEach(() => vi.unstubAllGlobals());

it('shows the test name and OrbitPay appears nowhere in the rendered app (all tabs)', async () => {
  const { App } = await import('./App');
  const { container } = render(<App />);
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('ZetaPay');
  const user = userEvent.setup();
  // The inspector tabs live on the Developer tab of the app shell.
  await user.click(screen.getByRole('button', { name: 'Developer' }));
  for (const name of [/Live API Output/, /HTTP 402 Wire Trace/, /3-Line Developer SDK/]) {
    await user.click(screen.getByRole('tab', { name }));
    expect(container.textContent).not.toMatch(/OrbitPay/i);
  }
  expect(screen.getByText(/Drop ZetaPay MPP middleware/)).toBeInTheDocument();
});

it('index.html carries only a placeholder and the build injects the name everywhere', () => {
  const raw = readFileSync(resolve(__dirname, '../index.html'), 'utf8');
  expect(raw).not.toMatch(/OrbitPay/i);
  expect(raw).toContain('%PRODUCT_NAME%');
  const out = applyBrand(raw, 'ZetaPay');
  expect(out).not.toMatch(/OrbitPay/i);
  expect(out).not.toContain('%PRODUCT_NAME%');
  expect(out).toMatch(/<title>ZetaPay — /);
  expect(out).toMatch(/og:title" content="ZetaPay — /);
});
