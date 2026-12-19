import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { Inspector } from './Inspector';
import type { RunResult } from '../types';

// Header shapes follow packages/mpp-core/src/index.ts (canonical JSON -> base64url).
function b64url(text: string): string {
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
const RECIPIENT = 'GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2';
const ID = 'mpp_a1b2c3d4e5f60789abcd';
const request = {
  amount: '0.2500000',
  asset: 'XLM',
  recipient: RECIPIENT,
  network: 'stellar:testnet',
  endpoint: '/api/ai/analyze',
};
const wwwAuthenticate = `Payment id="${ID}", realm="orbit-pay", method="stellar", intent="charge", request="${b64url(JSON.stringify(request))}"`;
const credential = { challengeId: ID, txHash: 'ab'.repeat(32), payer: RECIPIENT, network: 'stellar:testnet', intent: 'charge' };
const authorizationHeader = `Payment credential="${b64url(JSON.stringify(credential))}"`;

function run(wireTrace: RunResult['wireTrace']): RunResult {
  return { status: 'ok', wireTrace } as RunResult;
}
function renderWire(wireTrace: RunResult['wireTrace']) {
  return render(<Inspector lastRun={run(wireTrace)} activeTab="wire" onTabChange={() => {}} />);
}

it('renders server-provided decoded fields', () => {
  renderWire([
    {
      step: '1. Challenge',
      status: 402,
      detail: {
        wwwAuthenticate,
        decodedChallenge: { id: ID, marker: 'from-server', request },
      },
    },
  ]);
  expect(screen.getByText('Decoded challenge')).toBeInTheDocument();
  const group = screen.getByText("Decoded challenge").closest('.wire-group') as HTMLElement;
  expect(group).toHaveTextContent('from-server');
  expect(screen.getByText('WWW-Authenticate')).toBeInTheDocument();
  expect(screen.getByText('Response headers')).toBeInTheDocument();
});

it('decodes client-side when only the raw header is present', () => {
  renderWire([
    { step: '4. Paid', status: 200, detail: { authorizationHeader } },
    { step: 'x', status: 200, detail: {} },
  ]);
  expect(screen.getByText('Decoded credential')).toBeInTheDocument();
  expect(screen.getAllByText(new RegExp(credential.txHash)).length).toBeGreaterThan(0);
  expect(screen.getByText('Request headers')).toBeInTheDocument();
});

it('shows only raw detail when a step has no headers', () => {
  renderWire([{ step: '2. Policy', status: 'ALLOWED', detail: { requestedXlm: 0.25 } }]);
  expect(screen.queryByText(/Decoded/)).toBeNull();
  expect(screen.queryByText('Headers')).toBeNull();
  expect(screen.queryByText(/Request headers|Response headers/)).toBeNull();
  expect(screen.getByRole('button', { name: /Raw detail/ })).toBeInTheDocument();
  expect(screen.getByText(/"requestedXlm": 0.25/)).toBeInTheDocument();
});

it('does not crash on a malformed raw header', () => {
  renderWire([{ step: 'bad', status: 402, detail: { wwwAuthenticate: 'Payment id="x", request="@@"' } }]);
  expect(screen.getByText('WWW-Authenticate')).toBeInTheDocument();
  expect(screen.queryByText('Decoded challenge')).toBeNull();
});

it('toggles a step with aria-expanded and supports expand/collapse all', async () => {
  renderWire([
    { step: 'Step A', status: 402, detail: { a: 1 } },
    { step: 'Step B', status: 200, detail: { b: 2 } },
  ]);
  const a = screen.getByRole('button', { name: /Step A/ });
  const b = screen.getByRole('button', { name: /Step B/ });
  expect(a).toHaveAttribute('aria-expanded', 'true');
  expect(b).toHaveAttribute('aria-expanded', 'false');
  await userEvent.click(a);
  expect(a).toHaveAttribute('aria-expanded', 'false');
  await userEvent.click(screen.getByRole('button', { name: 'Expand all' }));
  expect(a).toHaveAttribute('aria-expanded', 'true');
  expect(b).toHaveAttribute('aria-expanded', 'true');
  await userEvent.click(screen.getByRole('button', { name: 'Collapse all' }));
  expect(a).toHaveAttribute('aria-expanded', 'false');
  expect(b).toHaveAttribute('aria-expanded', 'false');
});

it('copies raw headers and decoded JSON to the clipboard and shows Copied', async () => {
  const user = userEvent.setup();
  const spy = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
  renderWire([{ step: '1', status: 402, detail: { wwwAuthenticate } }]);
  const btn = screen.getByRole('button', { name: 'Copy WWW-Authenticate' });
  await user.click(btn);
  expect(spy).toHaveBeenCalledWith(wwwAuthenticate);
  expect(within(btn).getByText('Copied')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Copy decoded challenge' }));
  expect(spy).toHaveBeenLastCalledWith(
    JSON.stringify({ id: ID, realm: 'orbit-pay', method: 'stellar', intent: 'charge', request }, null, 2)
  );
});

it('colors the status badge by HTTP status', () => {
  renderWire([
    { step: 's402', status: 402, detail: {} },
    { step: 's200', status: 200, detail: {} },
    { step: 's409', status: 409, detail: {} },
    { step: 'sTx', status: 'LEDGER #12', detail: {} },
  ]);
  const badge = (name: RegExp) => within(screen.getByRole('button', { name })).getByTestId('status-badge');
  expect(badge(/s402/)).toHaveClass('status-402');
  expect(badge(/s200/)).toHaveClass('status-ok');
  expect(badge(/s409/)).toHaveClass('status-error');
  expect(badge(/sTx/)).toHaveClass('status-neutral');
});
