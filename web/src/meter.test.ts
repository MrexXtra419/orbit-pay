import { expect, it } from 'vitest';
import { meterPercent } from './meter';

it('budget 0, NaN or negative gives pct 0 and no NaN', () => {
  for (const b of [0, NaN, -1, Infinity]) {
    const r = meterPercent(1, b);
    expect(r).toEqual({ pct: 0, over: false });
  }
});
it('partial: 0.25 of 2 rounds to 13', () => {
  expect(meterPercent(0.25, 2)).toEqual({ pct: 13, over: false });
});
it('full: 2 of 2 is 100 and not over', () => {
  expect(meterPercent(2, 2)).toEqual({ pct: 100, over: false });
});
it('over: 3 of 2 clamps to 100 and is over', () => {
  expect(meterPercent(3, 2)).toEqual({ pct: 100, over: true });
});
it('bad spent (NaN, negative) counts as zero', () => {
  expect(meterPercent(NaN, 2)).toEqual({ pct: 0, over: false });
  expect(meterPercent(-5, 2)).toEqual({ pct: 0, over: false });
});
