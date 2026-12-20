import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { EndpointsCard } from './EndpointsCard';
import type { CallStatus } from './EndpointsCard';
import type { AgentState } from '../types';

const KEY = 'GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2';
const agent: AgentState = {
  publicKey: KEY,
  balanceXlm: '100',
  explorerUrl: 'https://example.test',
  policy: {
    agentPublicKey: KEY, label: 't', maxPerCallXlm: 0.5, maxSessionBudgetXlm: 2,
    spentXlm: 0, active: true, callsCount: 0, updatedAt: '2026-01-01T00:00:00Z',
  },
};

function setup(busy: string | null, callStatus?: CallStatus) {
  render(
    <EndpointsCard
      agent={agent}
      busy={busy}
      auditTarget=""
      auditNetwork="stellar:testnet"
      streamChunks={[]}
      callStatus={callStatus}
      onAuditTargetChange={vi.fn()}
      onAuditNetworkChange={vi.fn()}
      onRunCall={vi.fn()}
      onStream={vi.fn()}
    />
  );
}

it.each([
  ['/api/ai/analyze', /Settling/],
  ['stream', /Streaming/],
  ['/api/ai/deep-audit', /Auditing/],
] as Array<[string, RegExp]>)('while %s runs only its button is aria-busy', (busy, name) => {
  setup(busy);
  const busyBtn = screen.getByRole('button', { name });
  expect(busyBtn).toHaveAttribute('aria-busy', 'true');
  expect(document.querySelectorAll('[aria-busy="true"]')).toHaveLength(1);
});

it('no button is aria-busy when idle', () => {
  setup(null);
  expect(document.querySelector('[aria-busy]')).toBeNull();
});

it('the call-status line is always mounted, polite and empty when idle', () => {
  setup(null);
  const el = screen.getByTestId('call-status');
  expect(el).toHaveAttribute('role', 'status');
  expect(el).toHaveAttribute('aria-live', 'polite');
  expect(el).toBeEmptyDOMElement();
});

it.each([
  [{ kind: 'running' }, 'Running: waiting for the API...'],
  [{ kind: 'success', label: 'Live Stellar Market Brief', amount: '0.2500000' }, 'Done: Live Stellar Market Brief settled 0.2500000 XLM.'],
  [{ kind: 'success', label: 'Duplicate-payment check' }, 'Done: Duplicate-payment check finished.'],
  [{ kind: 'blocked' }, 'Blocked: this call stopped at the spending cap. The reason is in the note under the third button.'],
  [{ kind: 'error', message: 'Could not reach the API server.' }, 'Failed: Could not reach the API server.'],
] as Array<[CallStatus, string]>)('renders %j with a text dot', (status, text) => {
  setup(null, status);
  const el = screen.getByTestId('call-status');
  expect(el).toHaveTextContent(text);
  expect(el.querySelector('[aria-hidden="true"]')).not.toBeNull();
});
