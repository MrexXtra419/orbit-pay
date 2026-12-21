import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from './App';
import { PRODUCT_NAME } from './brand';

// Fake data only: Testnet, fake keys, mocked fetch. Never calls the live API.
const AGENT_KEY = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
const baseStatus = {
  name: 'Test Gateway', network: 'stellar:testnet', protocol: 'mpp',
  merchantPublicKey: 'GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2',
  merchantBalanceXlm: '10000.0000000', merchantExplorerUrl: 'https://stellar.expert/explorer/testnet/account/G',
  vaultContractId: null, stats: { totalCallsSettled: 0, totalSettledXlm: '0.0000', activeAgents: 0 },
  receipts: [] as unknown[],
};
const policy = {
  agentPublicKey: AGENT_KEY, label: 'x', maxPerCallXlm: 0.5, maxSessionBudgetXlm: 2,
  spentXlm: 0.3, active: true, callsCount: 1, updatedAt: '2025-01-01T00:00:00Z',
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s });
const hash = 'a'.repeat(64);
const receipt = {
  status: 'settled', challengeId: 'c', txHash: hash, payer: AGENT_KEY, recipient: 'G',
  amount: '0.2500000', asset: 'XLM', network: 'stellar:testnet', ledger: 101,
  settledAt: '2025-01-01T10:00:00Z', explorerUrl: 'https://stellar.expert/explorer/testnet/tx/abc',
};

let status = baseStatus;
let blocked = false;

function mockMatchMedia(matches: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: matches && query.includes('min-width: 1000px'),
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    })),
  );
}

beforeEach(() => {
  status = baseStatus;
  blocked = false;
  mockMatchMedia(true);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const u = String(url);
      if (u.endsWith('/api/agent/provision'))
        return json({ publicKey: AGENT_KEY, balanceXlm: '9998.5', explorerUrl: 'https://stellar.expert/x', policy });
      if (u.includes('/run')) {
        if (blocked) return json({ status: 'policy_blocked', reason: 'Per-call cap exceeded', policy });
        status = {
          ...baseStatus,
          stats: { totalCallsSettled: 1, totalSettledXlm: '0.2500', activeAgents: 1 },
          receipts: [receipt],
        };
        return json({ status: 'settled', data: { content: 'hi' }, wireTrace: [{ step: '1. x', status: 402, detail: {} }], receipt, policy });
      }
      return json(status);
    }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const col = (n: 1 | 2 | 3) => screen.getByTestId(`col-${n}`);
const header = () => screen.getByTestId('app-header');

async function boot() {
  render(<App />);
  await act(async () => {});
}
async function fund() {
  await boot();
  fireEvent.click(screen.getByRole('button', { name: /1-Click Fund Testnet Agent Wallet/i }));
  await screen.findByText(/Funded real Stellar Testnet agent/);
  await idle();
}

// The banner shows before the status refetch finishes and `busy` clears; controls are disabled until then.
// Clicking "Open Run/Caps" in that window finds no enabled control (a flake seen once in CI).
async function idle() {
  await waitFor(() => expect(within(col(1)).getByRole('button', { name: 'Run Paid Call' })).toBeEnabled());
}

it('(a) renders no bottom menu / Main navigation and no tab panels', async () => {
  await boot();
  expect(screen.queryByRole('navigation', { name: 'Main' })).toBeNull();
  expect(document.querySelector('.bottom-menu')).toBeNull();
  expect(document.querySelector('[data-tab]')).toBeNull();
});

it('(b) three column regions hold the right content', async () => {
  await boot();
  for (const n of [1, 2, 3] as const) {
    expect(col(n)).toBeInTheDocument();
    expect(col(n).tagName).toBe('SECTION');
    expect(col(n)).toHaveAttribute('aria-label');
  }
  expect(screen.getAllByRole('region').filter((r) => r.hasAttribute('data-testid') && /^col-/.test(r.getAttribute('data-testid')!))).toHaveLength(3);

  const c1 = within(col(1));
  expect(c1.getByText('Agent wallet')).toBeInTheDocument();
  expect(c1.getByRole('button', { name: 'Run Paid Call' })).toBeInTheDocument();
  expect(c1.getByRole('button', { name: 'Start Live Stream' })).toBeInTheDocument();
  expect(c1.getByRole('button', { name: /Run Audit/ })).toBeInTheDocument();
  expect(c1.getByText('Account check options')).toBeInTheDocument();
  expect(c1.getByTestId('call-status')).toBeInTheDocument();

  const c2 = within(col(2));
  expect(c2.getByText(/Step 1 of 4/)).toBeInTheDocument();
  expect(c2.getByRole('heading', { name: /Spending caps/ })).toBeInTheDocument();
  expect(c2.getByRole('button', { name: 'Update Caps' })).toBeInTheDocument();
  expect(c2.getByTestId('latest-receipt')).toBeInTheDocument();
  expect(c2.getByText('About this demo')).toBeInTheDocument();

  const c3 = within(col(3));
  expect(c3.getByRole('tab', { name: 'Activity' })).toHaveAttribute('aria-selected', 'true');
  expect(c3.getByRole('tab', { name: 'Developer' })).toHaveAttribute('aria-selected', 'false');
  expect(c3.getByRole('heading', { name: /Settlement Ledger/ })).toBeInTheDocument();
  expect(c3.getByRole('heading', { name: /Safety/ })).toBeInTheDocument();
  expect(c3.getByText('Fund the wallet to unlock the safety controls.')).toBeInTheDocument();
});

it('(b) Safety controls sit in column 3 once funded', async () => {
  await fund();
  const c3 = within(col(3));
  expect(c3.getByRole('button', { name: /Revoke Agent \(Kill-Switch\)/ })).toBeInTheDocument();
  expect(c3.getByRole('button', { name: /Test Replay Attack Defense \(409\)/ })).toBeInTheDocument();
  expect(within(col(2)).queryByRole('button', { name: /Revoke Agent/ })).toBeNull();
});

it('(c) every locked control appears exactly once', async () => {
  await fund();
  const once = (name: string | RegExp) => expect(screen.getAllByRole('button', { name })).toHaveLength(1);
  once('Run Paid Call');
  once('Start Live Stream');
  once(/Run Audit/);
  once('Update Caps');
  once(/Revoke Agent \(Kill-Switch\)/);
  once(/Test Replay Attack Defense \(409\)/);
  once(/Reset/);
  expect(screen.getAllByLabelText('Max Per Call (XLM)')).toHaveLength(1);
  expect(screen.getAllByLabelText('Session Budget (XLM)')).toHaveLength(1);
  expect(screen.getAllByLabelText(/address to audit/i)).toHaveLength(1);
  expect(screen.getAllByLabelText('Target network')).toHaveLength(1);
  expect(screen.getAllByText('Agent wallet')).toHaveLength(1);
  expect(screen.getAllByTestId('next-up')).toHaveLength(1);
  expect(screen.getAllByTestId('latest-receipt')).toHaveLength(1);
  expect(screen.getAllByRole('heading', { name: /Spending caps/ })).toHaveLength(1);
  expect(screen.getAllByRole('heading', { name: /Safety/ })).toHaveLength(1);
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
});

it('(d) the Developer switch swaps the Ledger for the Inspector and back', async () => {
  await boot();
  const c3 = () => within(col(3));
  expect(document.querySelector('.ledger-card')).not.toBeNull();
  expect(document.querySelector('.inspector-card')).toBeNull();
  fireEvent.click(c3().getByRole('tab', { name: 'Developer' }));
  expect(document.querySelector('.ledger-card')).toBeNull();
  expect(c3().getByRole('tab', { name: 'Live API Output' })).toBeInTheDocument();
  expect(c3().getByRole('tab', { name: 'HTTP 402 Wire Trace' })).toBeInTheDocument();
  expect(c3().getByRole('tab', { name: '3-Line Developer SDK' })).toBeInTheDocument();
  expect(c3().getByRole('tab', { name: 'Developer' })).toHaveAttribute('aria-selected', 'true');
  // The Safety card stays below the switched card.
  expect(c3().getByRole('heading', { name: /Safety/ })).toBeInTheDocument();
  fireEvent.click(c3().getByRole('tab', { name: 'Activity' }));
  expect(document.querySelector('.ledger-card')).not.toBeNull();
  expect(document.querySelector('.inspector-card')).toBeNull();
});

it('(e) the numbers bar matches the phone header', async () => {
  await boot();
  const stat = (l: string) => within(header()).getByText(l).parentElement as HTMLElement;
  for (const l of ['Balance', 'Spent', 'Session budget', 'Max per call (XLM)']) expect(stat(l)).toHaveTextContent('–');
  expect(screen.getByTestId('ring-left')).toHaveTextContent('–');
  expect(screen.getByTestId('ring-left')).toHaveTextContent('left');
  expect(within(header()).getByRole('heading', { level: 1 })).toHaveTextContent(PRODUCT_NAME);
  expect(within(header()).getByText('Testnet, no real money')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /1-Click Fund Testnet Agent Wallet/i }));
  await screen.findByText(/Funded real Stellar Testnet agent/);
  expect(stat('Balance')).toHaveTextContent('9998.5');
  expect(stat('Spent')).toHaveTextContent('0.30');
  expect(screen.getByTestId('ring-left')).toHaveTextContent('1.70');
});

it('(f) full flow: fund, paid call opens the sheet, Escape closes it, Activity shows the receipt', async () => {
  await fund();
  fireEvent.click(within(col(1)).getByRole('button', { name: 'Run Paid Call' }));
  const dialog = await screen.findByRole('dialog');
  expect(dialog).toHaveAccessibleName('Live Stellar Market Brief settled');
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.getByTestId('call-status')).toHaveTextContent('Done: Live Stellar Market Brief settled 0.2500000 XLM.');
  // Ledger in column 3 shows the receipt (Activity is the default view).
  expect((await within(col(3)).findAllByText('0.2500000 XLM')).length).toBeGreaterThan(0);
  expect(within(col(3)).getByText('#101')).toBeInTheDocument();
  expect(within(col(2)).getByTestId('latest-receipt')).toHaveTextContent('0.2500000 XLM');
});

it('(f) an over-cap call is blocked with the red status', async () => {
  await fund();
  blocked = true;
  fireEvent.click(within(col(1)).getByRole('button', { name: /Run Audit/ }));
  await screen.findByRole('alert');
  expect(screen.getByRole('alert')).toHaveTextContent(/Policy Guard Blocked/);
  expect(screen.getByTestId('call-status')).toHaveTextContent(/Blocked/);
  expect(screen.getByTestId('cap-result')).toHaveTextContent(/Blocked by the spending cap: Per-call cap exceeded/);
  expect(screen.getByTestId('next-status')).toHaveClass('next-status--bad');
});

it('Open Activity switches column 3 to Activity; Open Caps / Open Run focus their section', async () => {
  await fund();
  // After funding, step 2 offers "Open Run".
  fireEvent.click(within(col(3)).getByRole('tab', { name: 'Developer' }));
  fireEvent.click(within(col(2)).getByRole('button', { name: /Open Run/ }));
  expect(col(1).contains(document.activeElement)).toBe(true);
  expect(document.activeElement).not.toBe(col(1));
  // Walk to the receipt row: it opens Activity.
  fireEvent.click(within(col(1)).getByRole('button', { name: 'Run Paid Call' }));
  await screen.findByRole('dialog');
  fireEvent.keyDown(document, { key: 'Escape' });
  await within(col(2)).findByText(/Step 3 of 4/);
  await idle();
  fireEvent.click(within(col(2)).getByRole('button', { name: /Open Caps/ }));
  expect(within(col(2)).getByRole('heading', { name: /Spending caps/ }).closest('section')!.contains(document.activeElement)).toBe(true);
  fireEvent.click(within(col(3)).getByRole('tab', { name: 'Developer' }));
  expect(document.querySelector('.ledger-card')).toBeNull();
  fireEvent.click(within(col(2)).getByRole('button', { name: /Latest receipt/ }));
  expect(document.querySelector('.ledger-card')).not.toBeNull();
});

it('keeps state across the switch and across a desktop/phone resize', async () => {
  await fund();
  fireEvent.change(screen.getByLabelText('Max Per Call (XLM)'), { target: { value: '0.35' } });
  fireEvent.change(screen.getByLabelText(/address to audit/i), { target: { value: 'GTYPED' } });
  fireEvent.click(within(col(3)).getByRole('tab', { name: 'Developer' }));
  fireEvent.click(within(col(3)).getByRole('tab', { name: 'Activity' }));
  expect((screen.getByLabelText('Max Per Call (XLM)') as HTMLInputElement).value).toBe('0.35');
  expect((screen.getByLabelText(/address to audit/i) as HTMLInputElement).value).toBe('GTYPED');
});

it('switches composition when the media query changes, keeping state', async () => {
  const listeners: Array<(e: { matches: boolean }) => void> = [];
  const mql = {
    matches: true,
    media: '(min-width: 1000px)',
    addEventListener: (_: string, fn: (e: { matches: boolean }) => void) => listeners.push(fn),
    removeEventListener: (_: string, fn: (e: { matches: boolean }) => void) => {
      listeners.splice(listeners.indexOf(fn), 1);
    },
  };
  vi.stubGlobal('matchMedia', vi.fn(() => mql));
  await fund();
  fireEvent.change(screen.getByLabelText('Max Per Call (XLM)'), { target: { value: '0.35' } });
  expect(screen.queryByRole('navigation', { name: 'Main' })).toBeNull();
  act(() => {
    mql.matches = false;
    listeners.forEach((l) => l({ matches: false }));
  });
  expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
  fireEvent.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('button', { name: 'Caps' }));
  expect((screen.getByLabelText('Max Per Call (XLM)') as HTMLInputElement).value).toBe('0.35');
  expect(screen.getByTestId('ring-left')).toHaveTextContent('1.70');
});

it('without matchMedia (jsdom) the phone shell with the Main nav and 5 tabs renders', async () => {
  vi.stubGlobal('matchMedia', undefined);
  await boot();
  const nav = screen.getByRole('navigation', { name: 'Main' });
  expect(within(nav).getAllByRole('button').map((b) => b.textContent?.trim())).toEqual([
    'Home', 'Run', 'Activity', 'Caps', 'Developer',
  ]);
  expect(screen.queryByTestId('col-1')).toBeNull();
});

it('with a non-matching query the phone shell renders', async () => {
  mockMatchMedia(false);
  await boot();
  expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
  expect(screen.queryByTestId('col-1')).toBeNull();
});
