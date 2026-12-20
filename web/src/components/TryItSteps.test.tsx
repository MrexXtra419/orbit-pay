import { render, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { TryItSteps } from './TryItSteps';

const labels = ['Fund the wallet', 'Run a paid call', 'Test the cap', 'Verify on Stellar Expert'];

function items() {
  return screen.getAllByRole('listitem');
}

it('renders a heading and an ordered list of 4 steps with exact labels', () => {
  render(<TryItSteps fundDone={false} paidCallDone={false} capTested={false} />);
  expect(screen.getByRole('heading', { name: 'Try it in 4 steps' })).toBeInTheDocument();
  expect(items()).toHaveLength(4);
  items().forEach((li, i) => expect(within(li).getByText(labels[i])).toBeInTheDocument());
});

it('none done: step 1 is current and nothing is ticked', () => {
  render(<TryItSteps fundDone={false} paidCallDone={false} capTested={false} />);
  expect(items()[0]).toHaveAttribute('aria-current', 'step');
  expect(screen.queryByText('done')).not.toBeInTheDocument();
});

it('fund done: step 2 is current, step 1 ticked', () => {
  render(<TryItSteps fundDone paidCallDone={false} capTested={false} />);
  expect(items()[1]).toHaveAttribute('aria-current', 'step');
  expect(within(items()[0]).getByText('done')).toBeInTheDocument();
});

it('1 + 2 done: step 3 is current', () => {
  render(<TryItSteps fundDone paidCallDone capTested={false} />);
  expect(items()[2]).toHaveAttribute('aria-current', 'step');
});

it('1 + 2 + 3 done: step 4 is current and never ticked', () => {
  render(<TryItSteps fundDone paidCallDone capTested />);
  expect(items()[3]).toHaveAttribute('aria-current', 'step');
  expect(within(items()[3]).queryByText('done')).not.toBeInTheDocument();
  expect(screen.getAllByText('done')).toHaveLength(3);
});

it('exactly one aria-current in every combination, ticked steps say done', () => {
  for (const f of [false, true])
    for (const p of [false, true])
      for (const c of [false, true]) {
        const { container, unmount } = render(<TryItSteps fundDone={f} paidCallDone={p} capTested={c} />);
        expect(container.querySelectorAll('[aria-current]')).toHaveLength(1);
        expect(screen.queryAllByText('done')).toHaveLength([f, p, c].filter(Boolean).length);
        unmount();
      }
});

it('hints do not repeat locked labels verbatim', () => {
  const { container } = render(<TryItSteps fundDone={false} paidCallDone={false} capTested={false} />);
  const text = container.textContent ?? '';
  for (const locked of ['Run Paid Call', 'Run Audit / Test Cap', 'Start Live Stream', '1-Click Fund Testnet Agent Wallet']) {
    expect(text).not.toContain(locked);
  }
});
