import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { EndpointsCard } from './EndpointsCard';
import type { StreamChunk } from './EndpointsCard';
import type { AgentState } from '../types';

const agent: AgentState = {
  publicKey: 'GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2',
  balanceXlm: '100',
  explorerUrl: 'https://stellar.expert/explorer/testnet/account/GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2',
  policy: {
    agentPublicKey: 'GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2',
    label: 'Test Agent',
    maxPerCallXlm: 0.5,
    maxSessionBudgetXlm: 2,
    spentXlm: 0,
    active: true,
    callsCount: 0,
    updatedAt: '2026-01-01T00:00:00Z',
  },
};

function setup(opts: { agent?: AgentState | null; busy?: string | null; chunks?: StreamChunk[] } = {}) {
  const handlers = {
    onAuditTargetChange: vi.fn(),
    onAuditNetworkChange: vi.fn(),
    onRunCall: vi.fn(),
    onStream: vi.fn(),
  };
  render(
    <EndpointsCard
      agent={opts.agent === undefined ? agent : opts.agent}
      busy={opts.busy ?? null}
      auditTarget=""
      auditNetwork="stellar:testnet"
      streamChunks={opts.chunks ?? []}
      {...handlers}
    />
  );
  return handlers;
}

it('renders the three endpoint cards and disables actions without an agent', () => {
  setup({ agent: null });
  expect(screen.getByText('Live Stellar Market Brief')).toBeInTheDocument();
  expect(screen.getByText('Live Telemetry Stream')).toBeInTheDocument();
  expect(screen.getByText('On-Chain Account Auditor')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Run Paid Call/ })).toBeDisabled();
  expect(screen.getByRole('button', { name: /Start Live Stream/ })).toBeDisabled();
  expect(screen.getByRole('button', { name: /Run Audit \/ Test Cap/ })).toBeDisabled();
  expect(screen.queryByText(/chunks settled/)).not.toBeInTheDocument();
});

it('fires the run callbacks with the expected arguments', async () => {
  const h = setup();
  await userEvent.click(screen.getByRole('button', { name: /Run Paid Call/ }));
  expect(h.onRunCall).toHaveBeenLastCalledWith(
    '/api/ai/analyze',
    { prompt: 'Live Stellar Mainnet throughput & XLM/USDC liquidity' },
    'Live Stellar Market Brief'
  );
  await userEvent.click(screen.getByRole('button', { name: /Start Live Stream/ }));
  expect(h.onStream).toHaveBeenCalledTimes(1);
  await userEvent.click(screen.getByRole('button', { name: /Run Audit \/ Test Cap/ }));
  expect(h.onRunCall).toHaveBeenLastCalledWith(
    '/api/ai/deep-audit',
    { target: 'GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2', network: 'stellar:testnet' },
    'On-Chain Account Auditor'
  );
});

it('shows busy labels and disables buttons while busy', () => {
  setup({ busy: 'stream' });
  expect(screen.getByRole('button', { name: /Streaming\.\.\./ })).toBeDisabled();
  expect(screen.getByRole('button', { name: /Run Paid Call/ })).toBeDisabled();
});

it('audit inputs call change handlers', async () => {
  const h = setup();
  await userEvent.type(screen.getByLabelText('Stellar address to audit'), 'G');
  expect(h.onAuditTargetChange).toHaveBeenCalledWith('G');
  await userEvent.selectOptions(screen.getByLabelText('Target network'), 'stellar:pubnet');
  expect(h.onAuditNetworkChange).toHaveBeenCalledWith('stellar:pubnet');
});

it('renders the stream box with settled chunks', () => {
  setup({
    chunks: [
      { chunk: 1, content: 'Ledger 100 closed', txHash: 'a'.repeat(64), explorerUrl: 'https://example.invalid/x' },
    ],
  });
  expect(screen.getByText(/1\/3 chunks settled/)).toBeInTheDocument();
  expect(screen.getByText('Ledger 100 closed')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /aaaaaa\.\.\.aaaaaa/ })).toHaveAttribute(
    'href',
    `https://stellar.expert/explorer/testnet/tx/${'a'.repeat(64)}`
  );
});

it('states that payments are Testnet and only the data is Mainnet (wording decision)', () => {
  setup();
  expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Metered Stellar APIs');
  expect(document.body.textContent).toContain('(Testnet Payments; Mainnet & Testnet Data)');
  expect(document.body.textContent).not.toContain('(Live Mainnet & Testnet Data)');
});
