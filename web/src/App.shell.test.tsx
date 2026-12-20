import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from './App';
import { PRODUCT_NAME } from './brand';

// Fake data only: Testnet, fake keys. Never calls the live API.
const AGENT_KEY = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
const status = {
  name: 'Test Gateway', network: 'stellar:testnet', protocol: 'mpp',
  merchantPublicKey: 'GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2',
  merchantBalanceXlm: '10000.0000000', merchantExplorerUrl: 'https://stellar.expert/explorer/testnet/account/G',
  vaultContractId: null, stats: { totalCallsSettled: 0, totalSettledXlm: '0.0000', activeAgents: 0 }, receipts: [],
};
const policy = {
  agentPublicKey: AGENT_KEY, label: 'x', maxPerCallXlm: 0.5, maxSessionBudgetXlm: 2,
  spentXlm: 0.3, active: true, callsCount: 1, updatedAt: '2025-01-01T00:00:00Z',
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s });

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (String(url).endsWith('/api/agent/provision'))
        return json({ publicKey: AGENT_KEY, balanceXlm: '9998.5', explorerUrl: 'https://stellar.expert/x', policy });
      return json(status);
    })
  );
});
afterEach(() => vi.unstubAllGlobals());

const TABS = ['Home', 'Run', 'Activity', 'Caps', 'Developer'];
const header = () => screen.getByTestId('app-header');
const nav = () => screen.getByRole('navigation', { name: 'Main' });
const tab = (name: string) => within(nav()).getByRole('button', { name });
const go = (name: string) => fireEvent.click(tab(name));
const stat = (label: string) => within(header()).getByText(label).parentElement as HTMLElement;

async function fund() {
  render(<App />);
  await act(async () => {});
  fireEvent.click(screen.getByRole('button', { name: /1-Click Fund Testnet Agent Wallet/i }));
  await screen.findByText(/Funded real Stellar Testnet agent/);
}

it('header shows en dashes before funding and no invented numbers', async () => {
  render(<App />);
  await act(async () => {});
  for (const l of ['Balance', 'Spent', 'Session budget', 'Max per call (XLM)']) {
    expect(stat(l)).toHaveTextContent('–');
  }
  expect(screen.getByTestId('ring-left')).toHaveTextContent('–');
  expect(screen.getByTestId('ring-left')).toHaveTextContent('left');
  expect(within(header()).getByText('Testnet, no real money')).toBeInTheDocument();
  expect(within(header()).getByText(PRODUCT_NAME)).toBeInTheDocument();
  expect(within(header()).getByRole('heading', { level: 1 })).toHaveTextContent(PRODUCT_NAME);
});

it('header shows real state after funding, ring center is budget minus spent', async () => {
  await fund();
  expect(stat('Balance')).toHaveTextContent('9998.5');
  expect(stat('Spent')).toHaveTextContent('0.30');
  expect(stat('Session budget')).toHaveTextContent('2.00');
  expect(stat('Max per call (XLM)')).toHaveTextContent('0.50');
  expect(screen.getByTestId('ring-left')).toHaveTextContent('1.70');
  expect(screen.getByTestId('ring-left')).toHaveTextContent('left');
});

it('ring arc fraction is spent/budget clamped 0..1, 0 when unknown', async () => {
  render(<App />);
  await act(async () => {});
  expect(screen.getByTestId('ring-arc')).toHaveAttribute('data-fraction', '0');
  fireEvent.click(screen.getByRole('button', { name: /1-Click Fund Testnet Agent Wallet/i }));
  await screen.findByText(/Funded real Stellar Testnet agent/);
  expect(Number(screen.getByTestId('ring-arc').getAttribute('data-fraction'))).toBeCloseTo(0.15);
});

it('bottom menu has 5 tabs, Home is current, only one aria-current, click switches', async () => {
  render(<App />);
  await act(async () => {});
  expect(nav()).toBeInTheDocument();
  const buttons = within(nav()).getAllByRole('button');
  expect(buttons.map((b) => b.textContent?.trim())).toEqual(TABS);
  expect(tab('Home')).toHaveAttribute('aria-current', 'page');
  expect(nav().querySelectorAll('[aria-current]')).toHaveLength(1);
  go('Caps');
  expect(tab('Caps')).toHaveAttribute('aria-current', 'page');
  expect(tab('Home')).not.toHaveAttribute('aria-current');
  expect(nav().querySelectorAll('[aria-current]')).toHaveLength(1);
});

it('keeps state across tabs', async () => {
  await fund();
  go('Caps');
  const input = screen.getByLabelText('Max Per Call (XLM)') as HTMLInputElement;
  fireEvent.change(input, { target: { value: '0.35' } });
  go('Run');
  fireEvent.change(screen.getByLabelText(/address to audit/i), { target: { value: 'GTYPEDADDRESS' } });
  go('Home');
  go('Caps');
  expect((screen.getByLabelText('Max Per Call (XLM)') as HTMLInputElement).value).toBe('0.35');
  go('Run');
  expect((screen.getByLabelText(/address to audit/i) as HTMLInputElement).value).toBe('GTYPEDADDRESS');
  go('Home');
  expect(stat('Balance')).toHaveTextContent('9998.5');
  expect(screen.getByText('TESTNET LIVE')).toBeInTheDocument();
});

it('only the active panel is visible, header stays on every tab', async () => {
  render(<App />);
  await act(async () => {});
  const visiblePanels = () =>
    Array.from(document.querySelectorAll('[data-tab]')).filter((p) => !p.hasAttribute('hidden'));
  for (const name of TABS) {
    go(name);
    expect(header()).toBeInTheDocument();
    const v = visiblePanels();
    expect(v).toHaveLength(1);
    expect(v[0]).toHaveAttribute('data-tab', name.toLowerCase());
  }
  go('Home');
  expect(screen.getByText('Try it in 4 steps')).toBeVisible();
  expect(screen.queryByRole('button', { name: /Run Paid Call/ })).toBeNull();
  go('Run');
  expect(screen.getAllByRole('button', { name: /Run Paid Call/ }).length).toBeGreaterThan(0);
  expect(screen.queryByText('Try it in 4 steps')).not.toBeVisible();
});
