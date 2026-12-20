import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from './App';
import { PRODUCT_NAME } from './brand';

const status = {
  name: 'Test Gateway',
  network: 'stellar:testnet',
  protocol: 'mpp',
  merchantPublicKey: 'GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2',
  merchantBalanceXlm: '10000.0000000',
  merchantExplorerUrl: 'https://stellar.expert/explorer/testnet/account/G',
  vaultContractId: null,
  stats: { totalCallsSettled: 0, totalSettledXlm: '0.0000', activeAgents: 0 },
  receipts: [],
};

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify(status), { status: 200 }))
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

it('renders the dashboard with fetch mocked', async () => {
  render(<App />);
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(PRODUCT_NAME);
  expect(
    screen.getByRole('button', { name: /1-Click Fund Testnet Agent Wallet/i })
  ).toBeEnabled();
  expect(await screen.findByText(/0 calls/)).toBeInTheDocument();
});
