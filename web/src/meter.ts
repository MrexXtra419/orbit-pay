export interface MeterResult {
  pct: number;
  over: boolean;
}

/** Usage meter math: integer percent clamped to 0..100, never NaN. */
export function meterPercent(spent: number, budget: number): MeterResult {
  if (!Number.isFinite(budget) || budget <= 0) return { pct: 0, over: false };
  const s = Number.isFinite(spent) && spent > 0 ? spent : 0;
  const pct = Math.min(100, Math.max(0, Math.round((s / budget) * 100)));
  return { pct, over: s > budget };
}
