import { render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const status = (vaultContractId: string | null) => ({
  name: 'x',
  network: 'stellar:testnet',
  protocol: 'mpp',
  merchantPublicKey: 'G' + 'A'.repeat(55),
  merchantBalanceXlm: '1',
  merchantExplorerUrl: 'https://stellar.expert/explorer/testnet/account/x',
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
  expect(link.getAttribute('href')).toContain(`CSETTING${'B'.repeat(48)}`);
  expect(screen.queryByRole('link', { name: /CGATEW/ })).toBeNull();
});

it('falls back to the gateway-reported contract ID when the setting is empty', async () => {
  vi.stubEnv('VITE_VAULT_CONTRACT_ID', '');
  await renderApp(`CGATEWAY${'D'.repeat(48)}`);
  expect(await screen.findByRole('link', { name: /CGATEW/ })).toBeInTheDocument();
});
