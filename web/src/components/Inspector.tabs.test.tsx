import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { expect, it } from 'vitest';
import { Inspector } from './Inspector';
import type { InspectorTab } from './Inspector';

function Harness() {
  const [tab, setTab] = useState<InspectorTab>('data');
  return <Inspector lastRun={null} activeTab={tab} onTabChange={setTab} />;
}

const data = () => screen.getByRole('tab', { name: /Live API Output/ });
const wire = () => screen.getByRole('tab', { name: /HTTP 402 Wire Trace/ });
const sdk = () => screen.getByRole('tab', { name: /3-Line Developer SDK/ });

it('labels the tablist and wires tabs to the tabpanel', () => {
  render(<Harness />);
  expect(screen.getByRole('tablist')).toHaveAccessibleName();
  for (const t of [data(), wire(), sdk()]) {
    expect(t.id).toBeTruthy();
    expect(t.getAttribute('aria-controls')).toBeTruthy();
  }
  const panel = screen.getByRole('tabpanel');
  expect(panel).toHaveAttribute('aria-labelledby', data().id);
  expect(panel.id).toBe(data().getAttribute('aria-controls'));
});

it('uses roving tabindex', async () => {
  render(<Harness />);
  expect(data()).toHaveAttribute('tabindex', '0');
  expect(wire()).toHaveAttribute('tabindex', '-1');
  expect(sdk()).toHaveAttribute('tabindex', '-1');
  await userEvent.click(wire());
  expect(wire()).toHaveAttribute('tabindex', '0');
  expect(data()).toHaveAttribute('tabindex', '-1');
  expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', wire().id);
});

it('moves focus and selection with arrows, Home, End and wraps around', async () => {
  render(<Harness />);
  data().focus();
  await userEvent.keyboard('{ArrowRight}');
  expect(wire()).toHaveFocus();
  expect(wire()).toHaveAttribute('aria-selected', 'true');
  await userEvent.keyboard('{ArrowRight}');
  expect(sdk()).toHaveFocus();
  await userEvent.keyboard('{ArrowRight}');
  expect(data()).toHaveFocus();
  expect(data()).toHaveAttribute('aria-selected', 'true');
  await userEvent.keyboard('{ArrowLeft}');
  expect(sdk()).toHaveFocus();
  expect(sdk()).toHaveAttribute('aria-selected', 'true');
  await userEvent.keyboard('{Home}');
  expect(data()).toHaveFocus();
  expect(data()).toHaveAttribute('aria-selected', 'true');
  await userEvent.keyboard('{End}');
  expect(sdk()).toHaveFocus();
  expect(sdk()).toHaveAttribute('aria-selected', 'true');
});
