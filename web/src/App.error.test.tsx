import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { App } from './App';

const status = {
  name: 'Test Gateway',
  network: 'stellar:testnet',
  protocol: 'mpp',
  merchantPublicKey: 'GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2',
  merchantBalanceXlm: '10000.0000000',
  merchantExplorerUrl: 'https://stellar.expert/explorer/testnet/account/G',
  vaultContractId: null,
  stats: { totalCallsSettled: 7, totalSettledXlm: '1.2500', activeAgents: 0 },
  receipts: [],
};
const ok = () => new Response(JSON.stringify(status), { status: 200 });

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('shows the offline notice when the first status poll fails, then clears and shows data', async () => {
  vi.useFakeTimers();
  const fetchMock = vi
    .fn()
    .mockRejectedValueOnce(new TypeError('Failed to fetch'))
    .mockImplementation(async () => ok());
  vi.stubGlobal('fetch', fetchMock);

  render(<App />);
  await act(async () => {});
  expect(screen.getByText(/API server offline — retrying…/)).toBeInTheDocument();
  expect(screen.getByText('Offline')).toBeInTheDocument();

  await act(async () => {
    await vi.advanceTimersByTimeAsync(8000);
  });
  expect(screen.queryByText(/API server offline/)).not.toBeInTheDocument();
  expect(screen.getByText(/7 calls/)).toBeInTheDocument();
});

it('keeps last known data and shows offline when a later poll fails', async () => {
  vi.useFakeTimers();
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementationOnce(async () => ok()).mockRejectedValue(new TypeError('down'))
  );
  render(<App />);
  await act(async () => {});
  expect(screen.queryByText(/API server offline/)).not.toBeInTheDocument();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(8000);
  });
  expect(screen.getByText(/API server offline — retrying…/)).toBeInTheDocument();
  expect(screen.getByText(/7 calls/)).toBeInTheDocument();
});

it('shows a plain-English error banner when fund returns a non-JSON 502 (raw text moved to the Developer tab)', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      String(url).includes('/api/agent/provision')
        ? new Response('<html>Bad Gateway</html>', { status: 502 })
        : ok()
    )
  );
  render(<App />);
  await screen.findByText(/7 calls/);
  await userEvent.click(screen.getByRole('button', { name: /1-Click Fund Testnet Agent Wallet/i }));
  // Day 6: the banner is plain English; the raw server text is on the Developer tab
  // (see App.provisionError.test.tsx).
  const alert = await screen.findByRole('alert');
  expect(await within(alert).findByText(/The API server is not ready yet/)).toBeInTheDocument();
  expect(alert).not.toHaveTextContent('unreadable response');
});

it('shows a friendly message when the fund request cannot reach the server', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (String(url).includes('/api/agent/provision')) throw new TypeError('Failed to fetch');
      return ok();
    })
  );
  render(<App />);
  await screen.findByText(/7 calls/);
  await userEvent.click(screen.getByRole('button', { name: /1-Click Fund Testnet Agent Wallet/i }));
  expect(await screen.findByText(/Could not reach the API server/)).toBeInTheDocument();
});

it('happy path shows no offline notice and keeps the merchant link', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => ok()));
  render(<App />);
  expect(await screen.findByText(/7 calls/)).toBeInTheDocument();
  expect(screen.queryByText(/API server offline/)).not.toBeInTheDocument();
  expect(screen.queryByText('Offline')).not.toBeInTheDocument();
  expect(screen.queryByText(/Booting\.\.\./)).not.toBeInTheDocument();
});
