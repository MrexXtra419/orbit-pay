import { render, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { WireTrace } from './WireTrace';
import type { WireStep } from '../types';

function badgeOf(name: string) {
  return within(screen.getByRole('button', { name: new RegExp(name) })).getByTestId('status-badge');
}

it.each([
  ['s402', 402, 'status-badge--402'],
  ['s200', 200, 'status-badge--200'],
  ['s409', 409, 'status-badge--409'],
  ['sBlocked', 'blocked', 'status-badge--warn'],
  ['sPolicy', 'policy_blocked', 'status-badge--warn'],
] as Array<[string, number | string, string]>)('step %s uses the shared StatusBadge variant %s', (step, status, cls) => {
  const steps: WireStep[] = [{ step, status, detail: {} }];
  render(<WireTrace steps={steps} />);
  const wrap = badgeOf(step);
  const shared = wrap.querySelector('.status-badge');
  expect(shared).not.toBeNull();
  expect(shared).toHaveClass(cls);
  expect(wrap).toHaveTextContent(String(status));
});

it('an unknown status keeps today\'s styling and no shared badge', () => {
  render(<WireTrace steps={[{ step: 'sTx', status: 'LEDGER #12', detail: {} }]} />);
  const wrap = badgeOf('sTx');
  expect(wrap).toHaveClass('status-neutral');
  expect(wrap.querySelector('.status-badge--200,.status-badge--402,.status-badge--409,.status-badge--warn')).toBeNull();
  expect(wrap).toHaveTextContent('LEDGER #12');
});
