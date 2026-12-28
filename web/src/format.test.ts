import { expect, it } from 'vitest';
import { pluralize } from './format';

it('uses the singular only for exactly 1', () => {
  expect(pluralize(1, 'call')).toBe('call');
  expect(pluralize(0, 'call')).toBe('calls');
  expect(pluralize(2, 'call')).toBe('calls');
  expect(pluralize(1000000, 'call')).toBe('calls');
});

it('honours an explicit plural and keeps capitals', () => {
  expect(pluralize(1, 'RECEIPT', 'RECEIPTS')).toBe('RECEIPT');
  expect(pluralize(2, 'RECEIPT', 'RECEIPTS')).toBe('RECEIPTS');
  expect(pluralize(0, 'RECEIPT', 'RECEIPTS')).toBe('RECEIPTS');
});

it('treats negatives and NaN as plural', () => {
  expect(pluralize(-1, 'call')).toBe('calls');
  expect(pluralize(NaN, 'call')).toBe('calls');
});
