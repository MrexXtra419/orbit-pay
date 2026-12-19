import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
// @ts-expect-error plain .mjs helper without type declarations
import { compareSettings } from '../scripts/checkSettings.mjs';

it('.env.example, web/src and LANE_C_NOTES.md list the same VITE_ settings', () => {
  const result = compareSettings();
  expect(result.problems).toEqual([]);
  expect(result.example).toEqual([
    'VITE_API_BASE_URL',
    'VITE_NETWORK_PASSPHRASE',
    'VITE_SOROBAN_RPC_URL',
    'VITE_VAULT_CONTRACT_ID',
  ]);
});

it('reports a setting that is missing from the notes', () => {
  const dir = mkdtempSync(join(tmpdir(), 'settings-'));
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, '.env.example'), 'VITE_A=x\nVITE_B=y\n');
  writeFileSync(join(dir, 'LANE_C_NOTES.md'), 'only VITE_A here');
  writeFileSync(join(dir, 'src', 'config.ts'), 'VITE_A VITE_B');
  const result = compareSettings(dir);
  expect(result.ok).toBe(false);
  expect(result.problems.join()).toContain('VITE_B');
});
