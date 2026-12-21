import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { applyBrand } from '../brand-plugin';
import { App } from './App';
import { PRODUCT_NAME } from './brand';

// The old product name, with or without a space. The hyphenated package name `orbit-pay`
// (npm package, folder, import path) stays on purpose and is not matched.
const OLD_NAME = /orbit ?pay/i;
const webDir = resolve(__dirname, '..');

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      new Response(
        JSON.stringify({
          name: 'Test Gateway',
          network: 'stellar:testnet',
          protocol: 'mpp',
          merchantPublicKey: 'G' + 'A'.repeat(55),
          merchantBalanceXlm: '1',
          merchantExplorerUrl: 'https://stellar.expert/explorer/testnet/account/x',
          vaultContractId: null,
          stats: { totalCallsSettled: 0, totalSettledXlm: '0.0000', activeAgents: 0 },
          receipts: [],
        }),
        { status: 200 }
      )
    )
  );
});
afterEach(() => vi.unstubAllGlobals());

it('the product name is not the old one', () => {
  expect(PRODUCT_NAME).not.toMatch(OLD_NAME);
  expect(PRODUCT_NAME.length).toBeGreaterThan(2);
});

it('web/index.html and the built page never contain the old name', () => {
  const raw = readFileSync(join(webDir, 'index.html'), 'utf8');
  expect(raw).not.toMatch(OLD_NAME);
  const built = applyBrand(raw, PRODUCT_NAME);
  expect(built).not.toMatch(OLD_NAME);
  expect(built).toMatch(new RegExp(`<title>${PRODUCT_NAME} — `));
});

it('no non-test source, public file or .env.example contains the old name', () => {
  const files = [
    ...walk(join(webDir, 'src')).filter((f) => !/\.test\.(ts|tsx)$/.test(f)),
    ...walk(join(webDir, 'public')),
    join(webDir, 'index.html'),
    join(webDir, '.env.example'),
  ];
  const hits = files.filter((f) => OLD_NAME.test(readFileSync(f, 'utf8'))).map((f) => relative(webDir, f));
  expect(hits).toEqual([]);
});

it('the rendered dashboard shows the new name and never the old one (every inspector tab)', async () => {
  const { container } = render(<App />);
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(PRODUCT_NAME);
  const user = userEvent.setup();
  // The inspector tabs live on the Developer tab of the app shell.
  await user.click(screen.getByRole('button', { name: 'Developer' }));
  for (const name of [/Live API Output/, /HTTP 402 Wire Trace/, /3-Line Developer SDK/]) {
    await user.click(screen.getByRole('tab', { name }));
    expect(container.textContent).not.toMatch(OLD_NAME);
  }
  expect(screen.getByText(new RegExp(`Drop ${PRODUCT_NAME} MPP middleware`))).toBeInTheDocument();
});
