import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ShortId } from './ShortId';

const LONG = 'G' + 'A'.repeat(54) + 'XYZ123';
const TX = 'ab'.repeat(32);

afterEach(() => {
  Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
});

describe('ShortId', () => {
  it('shows values shorter than 12 chars whole', () => {
    render(<ShortId value="short-id" />);
    expect(screen.getByText('short-id')).toBeInTheDocument();
  });

  it('shows first6...last6 for long values with the full value in title', () => {
    const { container } = render(<ShortId value={LONG} />);
    const short = container.querySelector('.short-id .mono') as HTMLElement;
    expect(short.textContent).toBe(`${LONG.slice(0, 6)}...${LONG.slice(-6)}`);
    expect(container.querySelector('.short-id')).toHaveAttribute('title', LONG);
  });

  it('copy button copies the FULL value', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    render(<ShortId value={LONG} label="account" />);
    await act(async () => {
      screen.getByRole('button', { name: 'Copy account' }).click();
    });
    expect(writeText).toHaveBeenCalledWith(LONG);
  });

  it('with kind="tx" renders an exact explorer link', () => {
    render(<ShortId value={TX} kind="tx" />);
    const a = screen.getByRole('link');
    expect(a).toHaveAttribute('href', `https://stellar.expert/explorer/testnet/tx/${TX}`);
    expect(a.textContent).toBe(`${TX.slice(0, 6)}...${TX.slice(-6)}`);
  });

  it('without kind there is no link', () => {
    render(<ShortId value={LONG} />);
    expect(screen.queryByRole('link')).toBeNull();
  });

  it.each([undefined, null, ''])('empty value (%s) shows a dash, no copy, no link', (v) => {
    render(<ShortId value={v as string | undefined} kind="tx" />);
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
  });
});
