import { render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const status = (vaultContractId: string | null) => ({
  name: 'x',
  network: 'stellar:testnet',
  protocol: 'mpp',
  merchantPublicKey: 'G' + 'A'.repeat(55),
  merchantBalanceXlm: '1',
  merchantExplorerUrl: 'https://example.invalid/x',
  vaultContractId,
  stats: { totalCallsSettled: 0, totalSettledXlm: '0.0000', activeAgents: 0 },
  receipts: [],
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

async function renderApp(gatewayId: string | null) {
  vi.resetModules();
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(status(gatewayId)), { status: 200 })));
  const { App } = await import('./App');
  render(<App />);
}

it('prefers VITE_VAULT_CONTRACT_ID over the ID the gateway reports', async () => {
  vi.stubEnv('VITE_VAULT_CONTRACT_ID', `CSETTING${'B'.repeat(48)}`);
  await renderApp(`CGATEWAY${'D'.repeat(48)}`);
  const link = await screen.findByRole('link', { name: /CSETTI/ });
  expect(link.getAttribute('href')).toBe(
    `https://stellar.expert/explorer/testnet/contract/CSETTING${'B'.repeat(48)}`
  );
  expect(link).toHaveAttribute('target', '_blank');
  expect(link.getAttribute('rel')).toContain('noopener');
  expect(link.getAttribute('rel')).toContain('noreferrer');
  expect(screen.queryByRole('link', { name: /CGATEW/ })).toBeNull();
});

it('falls back to the gateway-reported contract ID when the setting is empty', async () => {
  vi.stubEnv('VITE_VAULT_CONTRACT_ID', '');
  await renderApp(`CGATEWAY${'D'.repeat(48)}`);
  expect(await screen.findByRole('link', { name: /CGATEW/ })).toBeInTheDocument();
});

it('shows no vault pill or link when there is no contract ID anywhere', async () => {
  vi.stubEnv('VITE_VAULT_CONTRACT_ID', '');
  await renderApp(null);
  await screen.findByRole('link', { name: /GAAAAA/ });
  expect(screen.queryByText(/Soroban Vault/)).toBeNull();
  expect(document.querySelector('a[href*="/contract/"]')).toBeNull();
});

it('builds the merchant link from merchantPublicKey, not the API explorerUrl', async () => {
  vi.stubEnv('VITE_VAULT_CONTRACT_ID', '');
  await renderApp(null);
  const a = await screen.findByRole('link', { name: /GAAAAA/ });
  expect(a).toHaveAttribute('href', `https://stellar.expert/explorer/testnet/account/G${'A'.repeat(55)}`);
  expect(a).toHaveAttribute('target', '_blank');
  expect(a.getAttribute('rel')).toContain('noopener');
});
