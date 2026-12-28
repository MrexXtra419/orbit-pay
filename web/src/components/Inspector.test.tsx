import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { expect, it, vi } from 'vitest';
import { Inspector, SDK_SNIPPET } from './Inspector';
import type { InspectorTab } from './Inspector';
import type { RunResult } from '../types';

function Harness({ lastRun, initial = 'data' }: { lastRun: RunResult | null; initial?: InspectorTab }) {
  const [tab, setTab] = useState<InspectorTab>(initial);
  return <Inspector lastRun={lastRun} activeTab={tab} onTabChange={setTab} />;
}

it('shows empty states for the data and wire tabs', async () => {
  render(<Harness lastRun={null} />);
  expect(screen.getByText(/Open the Run tab and run a paid call/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('tab', { name: /HTTP 402 Wire Trace/ }));
  expect(screen.getByRole('tab', { name: /HTTP 402 Wire Trace/ })).toHaveAttribute('aria-selected', 'true');
  expect(screen.getByText(/No wire trace yet/)).toBeInTheDocument();
});

it('renders market data metrics and insights', () => {
  render(
    <Harness
      lastRun={{
        status: 'ok',
        wireTrace: [],
        data: {
          insights: ['Fees are low'],
          network: { latestLedger: 123, protocolVersion: 22, avgTxPerLedger: 100, p50FeeStroops: 100, p90FeeStroops: 250 },
          orderbook: { pair: 'XLM/USDC', midPriceUsdc: 0.12, bestBidUsdc: 0.11, bestAskUsdc: 0.13, spreadBps: 8 },
        },
      }}
    />
  );
  expect(screen.getByText('#123')).toBeInTheDocument();
  expect(screen.getByText('8 bps')).toBeInTheDocument();
  expect(screen.getByText('250 stroops')).toBeInTheDocument();
  expect(screen.getByText('Fees are low')).toBeInTheDocument();
});

it('renders audit data with findings', () => {
  render(
    <Harness
      lastRun={{
        status: 'ok',
        wireTrace: [],
        data: {
          audit: {
            address: 'GAZKSAXIWAQYNGJCF25JGKDUCFSCNC5S7HKBOY2ZKIHVEZBBW2WNS2U2',
            network: 'stellar:testnet',
            explorerUrl: 'https://example.test',
            riskScore: 92,
            riskGrade: 'LOW RISK',
            xlmBalance: '10000',
            trustlineCount: 1,
            signerCount: 1,
            subentryCount: 0,
            recentTxCount: 3,
            findings: [{ check: 'Master key weight', severity: 'PASS', detail: 'Weight is 1' }],
          },
        },
      }}
    />
  );
  expect(screen.getByText('92 / 100')).toBeInTheDocument();
  expect(screen.getByText('Master key weight')).toBeInTheDocument();
  expect(screen.getByText('PASS')).toBeInTheDocument();
});

it('renders the wire trace steps', async () => {
  render(
    <Harness
      initial="wire"
      lastRun={{ status: 'ok', wireTrace: [{ step: '1. Challenge', status: 402, detail: { hello: 'world' } }] }}
    />
  );
  expect(screen.getByText('1. Challenge')).toBeInTheDocument();
  expect(screen.getByText('402')).toBeInTheDocument();
  expect(screen.getByText(/"hello": "world"/)).toBeInTheDocument();
});

it('switches to the SDK tab and copies the snippet', async () => {
  const user = userEvent.setup();
  const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
  render(<Harness lastRun={null} />);
  await user.click(screen.getByRole('tab', { name: /3-Line Developer SDK/ }));
  expect(screen.getByText(/createMppMiddleware, MppGatewayStore/)).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: /Copy/ }));
  expect(writeText).toHaveBeenCalledWith(SDK_SNIPPET);
  expect(screen.getByRole('button', { name: /Copied/ })).toBeInTheDocument();
});
