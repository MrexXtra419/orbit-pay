import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { Inspector, SDK_SNIPPET } from './Inspector';
import type { RunResult } from '../types';

const lastRun = { status: 'settled', data: { content: 'hello', n: 3 } } as unknown as RunResult;

it('the Live API Output block has a shared copy button that copies the output text', async () => {
  const user = userEvent.setup();
  const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
  render(<Inspector lastRun={lastRun} activeTab="data" onTabChange={() => {}} />);
  await user.click(screen.getByRole('button', { name: 'Copy API output' }));
  expect(writeText).toHaveBeenCalledWith(JSON.stringify(lastRun.data, null, 2));
  expect(screen.getByRole('button', { name: 'Copy API output' })).toHaveTextContent('Copied');
});

it('no output copy button before there is any output', () => {
  render(<Inspector lastRun={null} activeTab="data" onTabChange={() => {}} />);
  expect(screen.queryByRole('button', { name: 'Copy API output' })).not.toBeInTheDocument();
});

it('the SDK snippet block keeps exactly one copy button and it copies the snippet', async () => {
  const user = userEvent.setup();
  const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
  render(<Inspector lastRun={null} activeTab="sdk" onTabChange={() => {}} />);
  const buttons = screen.getAllByRole('button', { name: /Copy/ });
  expect(buttons).toHaveLength(1);
  await user.click(buttons[0]);
  expect(writeText).toHaveBeenCalledWith(SDK_SNIPPET);
});
