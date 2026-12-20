import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { expect, it } from 'vitest';
import { ResultSheet } from './ResultSheet';

const HASH = 'ab'.repeat(32);

function Harness() {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Run it
      </button>
      {open && (
        <ResultSheet
          title="Live Stellar Market Brief settled"
          amount="0.2500000"
          ledger={4242}
          txHash={HASH}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}

async function openSheet() {
  render(<Harness />);
  const opener = screen.getByRole('button', { name: 'Run it' });
  opener.focus();
  await userEvent.click(opener);
  return { opener, dialog: screen.getByRole('dialog') };
}

it('is a labelled modal dialog with title, amount, chip, ledger line and verify link', async () => {
  const { dialog } = await openSheet();
  expect(dialog).toHaveAttribute('aria-modal', 'true');
  expect(dialog).toHaveAccessibleName('Live Stellar Market Brief settled');
  const w = within(dialog);
  expect(w.getByRole('heading', { name: 'Live Stellar Market Brief settled' })).toBeInTheDocument();
  expect(w.getByText(/0\.2500000/)).toBeInTheDocument();
  expect(w.getByText('Settled on Stellar Testnet')).toBeInTheDocument();
  expect(w.getByText(/Ledger #4242/)).toHaveTextContent(`tx ${HASH.slice(0, 6)}...${HASH.slice(-6)}`);
  const link = w.getByRole('link', { name: /Verify on Stellar Expert/ });
  expect(link).toHaveAttribute('href', `https://stellar.expert/explorer/testnet/tx/${HASH}`);
  expect(link).toHaveAttribute('target', '_blank');
  expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  expect(w.getByRole('button', { name: 'Done' })).toBeInTheDocument();
});

it('Done closes the sheet', async () => {
  await openSheet();
  await userEvent.click(screen.getByRole('button', { name: 'Done' }));
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('Escape closes the sheet', async () => {
  await openSheet();
  await userEvent.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('a click on the backdrop closes it, a click inside does not', async () => {
  const { dialog } = await openSheet();
  await userEvent.click(within(dialog).getByRole('heading'));
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  await userEvent.click(screen.getByTestId('sheet-backdrop'));
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('moves focus into the sheet on open', async () => {
  const { dialog } = await openSheet();
  expect(dialog.contains(document.activeElement)).toBe(true);
});

it('keeps Tab and Shift+Tab inside the sheet', async () => {
  const { dialog } = await openSheet();
  const link = within(dialog).getByRole('link', { name: /Verify on Stellar Expert/ });
  const done = within(dialog).getByRole('button', { name: 'Done' });
  for (let i = 0; i < 5; i += 1) {
    await userEvent.tab();
    expect(dialog.contains(document.activeElement)).toBe(true);
  }
  done.focus();
  await userEvent.tab();
  expect(link).toHaveFocus();
  await userEvent.tab({ shift: true });
  expect(done).toHaveFocus();
});

it('restores focus to the opener when closed', async () => {
  const { opener } = await openSheet();
  expect(opener).not.toHaveFocus();
  await userEvent.keyboard('{Escape}');
  expect(opener).toHaveFocus();
});

it('does not let the page scroll behind it, and releases that on close', async () => {
  await openSheet();
  expect(document.body.style.overflow).toBe('hidden');
  await userEvent.keyboard('{Escape}');
  expect(document.body.style.overflow).not.toBe('hidden');
});
