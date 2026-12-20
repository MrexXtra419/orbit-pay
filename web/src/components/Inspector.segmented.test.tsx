import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { expect, it } from 'vitest';
import { Inspector } from './Inspector';
import type { InspectorTab } from './Inspector';
import type { RunResult, WireStep } from '../types';

const trace = (tag: string): WireStep[] => [
  { step: `1. ${tag} challenge`, status: 402, detail: { a: 1 } },
  { step: `2. ${tag} paid`, status: 200, detail: { b: 2 } },
];
const run = (tag: string): RunResult => ({ status: 'ok', wireTrace: trace(tag) }) as RunResult;

function Harness(props: { lastRun?: RunResult | null; previousTrace?: WireStep[] | null; start?: InspectorTab }) {
  const [tab, setTab] = useState<InspectorTab>(props.start ?? 'data');
  return (
    <Inspector
      lastRun={props.lastRun ?? null}
      previousTrace={props.previousTrace ?? null}
      activeTab={tab}
      onTabChange={setTab}
    />
  );
}

it('shows three tabs with short visible labels and the locked accessible names', () => {
  render(<Harness />);
  const tabs = within(screen.getByRole('tablist')).getAllByRole('tab');
  expect(tabs).toHaveLength(3);
  expect(tabs.map((t) => t.textContent?.trim())).toEqual(['Response', 'Wire trace', 'SDK']);
  expect(tabs[0]).toHaveAccessibleName(/Live API Output/);
  expect(tabs[1]).toHaveAccessibleName(/HTTP 402 Wire Trace/);
  expect(tabs[2]).toHaveAccessibleName(/3-Line Developer SDK/);
});

it('switches aria-selected when a tab is clicked', async () => {
  render(<Harness />);
  const [a, b, c] = screen.getAllByRole('tab');
  expect(a).toHaveAttribute('aria-selected', 'true');
  await userEvent.click(b);
  expect(b).toHaveAttribute('aria-selected', 'true');
  expect(a).toHaveAttribute('aria-selected', 'false');
  await userEvent.click(c);
  expect(c).toHaveAttribute('aria-selected', 'true');
  expect(b).toHaveAttribute('aria-selected', 'false');
});

it('renders trace steps as an ordered list inside the dark card', () => {
  render(<Harness lastRun={run('First')} start="wire" />);
  const list = screen.getByRole('list');
  expect(list.tagName).toBe('OL');
  expect(within(list).getAllByRole('listitem')).toHaveLength(2);
  expect(list.closest('.trace-dark')).not.toBeNull();
});

it('has no Previous trace until a second run supplies one', () => {
  const { unmount } = render(<Harness lastRun={run('First')} start="wire" />);
  expect(screen.queryByText('Previous trace')).toBeNull();
  unmount();
  render(<Harness lastRun={run('Second')} previousTrace={trace('First')} start="wire" />);
  const summary = screen.getByText('Previous trace');
  const details = summary.closest('details') as HTMLDetailsElement;
  expect(details).not.toBeNull();
  expect(details.open).toBe(false);
  expect(within(details).getByText('1. First challenge')).toBeInTheDocument();
  // The current trace stays outside the collapsed block.
  expect(screen.getByText('1. Second challenge').closest('details')).toBeNull();
});

it('shows the last server message only when given, with a copy button', () => {
  const { rerender } = render(
    <Inspector lastRun={null} activeTab="data" onTabChange={() => {}} />,
  );
  expect(screen.queryByText('Last server message')).toBeNull();
  rerender(
    <Inspector
      lastRun={null}
      activeTab="data"
      onTabChange={() => {}}
      serverMessage="Server returned an unreadable response (HTTP 502)"
    />,
  );
  expect(screen.getByText('Last server message')).toBeInTheDocument();
  expect(screen.getByText('Server returned an unreadable response (HTTP 502)')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Copy last server message' })).toBeInTheDocument();
});
