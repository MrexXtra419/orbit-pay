import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { App } from './App';

const status = {
  name: 'Test Gateway', network: 'stellar:testnet', protocol: 'mpp',
  merchantPublicKey: 'GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2',
  merchantBalanceXlm: '10000.0000000', merchantExplorerUrl: 'https://stellar.expert/explorer/testnet/account/G',
  vaultContractId: null, stats: { totalCallsSettled: 7, totalSettledXlm: '1.2500', activeAgents: 0 }, receipts: [],
};
const RAW = 'Server returned an unreadable response (HTTP 502)';

afterEach(() => vi.unstubAllGlobals());

async function failProvision() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      String(url).includes('/api/agent/provision')
        ? new Response('<html>Bad Gateway</html>', { status: 502 })
        : new Response(JSON.stringify(status), { status: 200 }),
    ),
  );
  render(<App />);
  await screen.findByText(/7 calls/);
  await userEvent.click(screen.getByRole('button', { name: /1-Click Fund Testnet Agent Wallet/i }));
  return await screen.findByRole('alert');
}

it('the provision banner is plain English, not the raw server text', async () => {
  const alert = await failProvision();
  expect(await within(alert).findByText(/The API server is not ready yet/)).toBeInTheDocument();
  expect(alert).not.toHaveTextContent(/unreadable response/);
  expect(alert).not.toHaveTextContent(/HTTP 502/);
});

it('the raw server text is on the Developer tab under "Last server message"', async () => {
  await failProvision();
  await userEvent.click(screen.getByRole('button', { name: 'Developer' }));
  const panel = screen.getByRole('region', { name: 'Developer' });
  expect(within(panel).getByText('Last server message')).toBeVisible();
  expect(within(panel).getByText(RAW)).toBeVisible();
  // ...and nowhere outside the Developer tab.
  expect(screen.getAllByText(RAW)).toHaveLength(1);
});
