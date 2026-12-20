import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CopyButton } from './CopyButton';

function stubClipboard(writeText: (v: string) => Promise<void>) {
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
}
async function click(btn: HTMLElement) {
  await act(async () => {
    btn.click();
  });
}

describe('CopyButton', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
  });

  it('copies the value, shows Copied for exactly 2000 ms, announces politely', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    stubClipboard(writeText);
    render(<CopyButton value="full-value" label="address" />);
    const btn = screen.getByRole('button', { name: 'Copy address' });
    expect(btn).toHaveAttribute('type', 'button');
    expect(btn).toHaveClass('copy-btn');
    expect(btn).toHaveTextContent('Copy');
    await click(btn);
    expect(writeText).toHaveBeenCalledWith('full-value');
    expect(btn).toHaveTextContent('Copied');
    const live = screen.getByRole('status');
    expect(live).toHaveAttribute('aria-live', 'polite');
    expect(live).toHaveTextContent('Copied');
    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(btn).toHaveTextContent('Copied');
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(btn).toHaveTextContent(/^Copy$/);
    expect(live).toHaveTextContent('');
  });

  it('defaults the aria-label to "Copy value"', () => {
    render(<CopyButton value="x" />);
    expect(screen.getByRole('button', { name: 'Copy value' })).toBeInTheDocument();
  });

  it('live region is mounted and empty before any click', () => {
    render(<CopyButton value="x" />);
    expect(screen.getByRole('status')).toHaveTextContent('');
  });

  it('shows Copy failed on clipboard rejection, then resets after 2000 ms', async () => {
    stubClipboard(vi.fn().mockRejectedValue(new Error('denied')));
    render(<CopyButton value="x" />);
    const btn = screen.getByRole('button');
    await click(btn);
    expect(btn).toHaveTextContent('Copy failed');
    expect(screen.getByRole('status')).toHaveTextContent('Copy failed');
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(btn).toHaveTextContent(/^Copy$/);
  });

  it('shows Copy failed when navigator.clipboard is missing and never throws', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    render(<CopyButton value="x" />);
    const btn = screen.getByRole('button');
    await click(btn);
    expect(btn).toHaveTextContent('Copy failed');
  });

  it('clears its timer on unmount', async () => {
    stubClipboard(vi.fn().mockResolvedValue(undefined));
    const { unmount } = render(<CopyButton value="x" />);
    await click(screen.getByRole('button'));
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
