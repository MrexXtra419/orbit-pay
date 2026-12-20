import { describe, expect, it } from 'vitest';
import { EXPLORER_BASE, accountUrl, contractUrl, txUrl } from './explorer';

const G = 'G' + 'A'.repeat(55);
const C = 'C' + 'B'.repeat(55);
const H = 'ab'.repeat(32);

describe('explorer urls', () => {
  it('uses the testnet base', () => {
    expect(EXPLORER_BASE).toBe('https://stellar.expert/explorer/testnet');
  });
  it('builds exact account, contract and tx urls', () => {
    expect(accountUrl(G)).toBe(`https://stellar.expert/explorer/testnet/account/${G}`);
    expect(contractUrl(C)).toBe(`https://stellar.expert/explorer/testnet/contract/${C}`);
    expect(txUrl(H)).toBe(`https://stellar.expert/explorer/testnet/tx/${H}`);
  });
  it('trims and encodes the value', () => {
    expect(txUrl(`  ${H}\n`)).toBe(`https://stellar.expert/explorer/testnet/tx/${H}`);
    expect(accountUrl('a/b?c')).toBe('https://stellar.expert/explorer/testnet/account/a%2Fb%3Fc');
  });
  it.each([undefined, null, '', '   ', 42, {}])('returns null for %j', (v) => {
    expect(accountUrl(v as never)).toBeNull();
    expect(contractUrl(v as never)).toBeNull();
    expect(txUrl(v as never)).toBeNull();
  });
});
