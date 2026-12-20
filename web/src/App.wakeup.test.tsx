import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from './App';
import { PRODUCT_NAME } from './brand';

// Fake data only: Testnet, fake merchant key. Never calls the live API.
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
const okResponse = () => new Response(JSON.stringify(status), { status: 200 });

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const expectNotBlank = () => {
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(PRODUCT_NAME);
};

it('slow answer: shows the wake-up text after 60 s of waiting, no offline banner, page not blank', async () => {
  vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})));
  render(<App />);
  await act(async () => {});
  expect(screen.getByText(/the API may take up to a minute to wake up/)).toBeInTheDocument();

  await act(async () => {
    await vi.advanceTimersByTimeAsync(60_000);
  });
  expect(screen.getByText(/the API may take up to a minute to wake up/)).toBeInTheDocument();
  expect(screen.queryByText(/API server offline/)).not.toBeInTheDocument();
  expectNotBlank();
});

it('success: when the pending status call resolves, the merchant key shows and Booting is gone', async () => {
  let resolveFetch!: (r: Response) => void;
  vi.stubGlobal(
    'fetch',
    vi.fn(() => new Promise<Response>((res) => (resolveFetch = res)))
  );
  render(<App />);
  await act(async () => {});
  expect(screen.getByText(/Booting/)).toBeInTheDocument();

  await act(async () => {
    resolveFetch(okResponse());
  });
  expect(screen.getByText(/GAZKSA/)).toBeInTheDocument();
  expect(screen.queryByText(/Booting/)).not.toBeInTheDocument();
});

it('failure: a rejected fetch shows the offline banner with wake-up wording, Offline pill, page not blank', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
  render(<App />);
  await act(async () => {});
  const banner = screen.getByText(/API server offline/).closest('[role="status"]') as HTMLElement;
  expect(banner).not.toBeNull();
  expect(banner).toHaveTextContent(/API server offline/);
  expect(banner).toHaveTextContent(/retrying/);
  expect(banner).toHaveTextContent(/waking up/);
  expect(banner).toHaveTextContent(/up to a minute/);
  expect(screen.getByText('Offline')).toBeInTheDocument();
  expectNotBlank();
});

it('retry: after a failure, the automatic retry 8 s later clears the banner and shows the merchant', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockImplementation(async () => okResponse())
  );
  render(<App />);
  await act(async () => {});
  expect(screen.getByText(/API server offline/)).toBeInTheDocument();

  await act(async () => {
    await vi.advanceTimersByTimeAsync(8000);
  });
  expect(screen.queryByText(/API server offline/)).not.toBeInTheDocument();
  expect(screen.getByText(/GAZKSA/)).toBeInTheDocument();
});
