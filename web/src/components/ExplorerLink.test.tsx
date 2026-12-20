import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { ExplorerLink } from './ExplorerLink';

const G = 'G' + 'A'.repeat(55);
const C = 'C' + 'B'.repeat(55);
const H = 'ab'.repeat(32);

it.each([
  ['account', G, `https://stellar.expert/explorer/testnet/account/${G}`],
  ['contract', C, `https://stellar.expert/explorer/testnet/contract/${C}`],
  ['tx', H, `https://stellar.expert/explorer/testnet/tx/${H}`],
] as const)('renders a safe %s link', (kind, value, href) => {
  render(<ExplorerLink kind={kind} value={value}>label</ExplorerLink>);
  const a = screen.getByRole('link', { name: 'label' });
  expect(a).toHaveAttribute('href', href);
  expect(a).toHaveAttribute('target', '_blank');
  const rel = a.getAttribute('rel') ?? '';
  expect(rel).toContain('noopener');
  expect(rel).toContain('noreferrer');
});

it('passes className through', () => {
  render(<ExplorerLink kind="tx" value={H} className="mono">x</ExplorerLink>);
  expect(screen.getByRole('link')).toHaveClass('mono');
});

it.each([undefined, null, '', '   '])('renders the default fallback and no link for %j', (v) => {
  render(<ExplorerLink kind="tx" value={v as never}>label</ExplorerLink>);
  expect(screen.queryByRole('link')).toBeNull();
  expect(screen.getByText('—')).toBeInTheDocument();
});

it('renders a custom fallback', () => {
  render(<ExplorerLink kind="tx" value="" fallback="n/a">label</ExplorerLink>);
  expect(screen.getByText('n/a')).toBeInTheDocument();
  expect(screen.queryByRole('link')).toBeNull();
});
