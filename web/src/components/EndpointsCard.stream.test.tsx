import { render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { EndpointsCard } from './EndpointsCard';
import type { StreamChunk } from './EndpointsCard';
import type { AgentState } from '../types';

const KEY = 'GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2';
const agent: AgentState = {
  publicKey: KEY,
  balanceXlm: '100',
  explorerUrl: `https://stellar.expert/explorer/testnet/account/${KEY}`,
  policy: {
    agentPublicKey: KEY, label: 'Test Agent', maxPerCallXlm: 0.5, maxSessionBudgetXlm: 2,
    spentXlm: 0, active: true, callsCount: 0, updatedAt: '2026-01-01T00:00:00Z',
  },
};
const chunk = (n: number): StreamChunk => ({
  chunk: n, content: `Ledger ${100 + n} closed`, txHash: String(n).repeat(64), explorerUrl: 'https://example.invalid/x',
});

function setup(chunks: StreamChunk[]) {
  return render(
    <EndpointsCard
      agent={agent} busy={null} auditTarget="" auditNetwork="stellar:testnet" streamChunks={chunks}
      onAuditTargetChange={vi.fn()} onAuditNetworkChange={vi.fn()} onRunCall={vi.fn()} onStream={vi.fn()}
    />,
  );
}

it('3 chunks: a collapsed <details> whose summary says 3 of 3, with all lines and links inside', () => {
  const { container } = setup([chunk(1), chunk(2), chunk(3)]);
  const box = container.querySelector('details.stream-box') as HTMLDetailsElement;
  expect(box).not.toBeNull();
  expect(box.hasAttribute('open')).toBe(false);
  expect(box.querySelector('summary')).toHaveTextContent(/3 of 3 chunks settled/);
  for (const n of [1, 2, 3]) {
    expect(within(box).getByText(`Ledger ${100 + n} closed`)).toBeInTheDocument();
    expect(within(box).getByRole('link', { name: new RegExp(`${n}{6}\\.\\.\\.${n}{6}`) })).toBeInTheDocument();
  }
  expect(within(box).getByText(/Live Metered Stellar Telemetry Stream \(3\/3 chunks settled\):/)).toBeInTheDocument();
});

it('1 chunk: the summary says chunk 1 of 3', () => {
  const { container } = setup([chunk(1)]);
  const box = container.querySelector('details.stream-box') as HTMLDetailsElement;
  expect(box.hasAttribute('open')).toBe(false);
  expect(box.querySelector('summary')).toHaveTextContent('Stream: chunk 1 of 3 settled');
});

it('0 chunks: no stream box', () => {
  const { container } = setup([]);
  expect(container.querySelector('.stream-box')).toBeNull();
});
