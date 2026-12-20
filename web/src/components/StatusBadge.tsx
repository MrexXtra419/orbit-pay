import type { ReactNode } from 'react';

export type StatusVariant = '200' | '402' | '409' | 'ok' | 'warn' | 'error';

const labels: Record<StatusVariant, string> = {
  '200': '200 OK',
  '402': '402 Payment Required',
  '409': '409 Conflict',
  ok: 'OK',
  warn: 'Warning',
  error: 'Error',
};

type Props = { variant: StatusVariant; children?: ReactNode };

export function StatusBadge({ variant, children }: Props) {
  return (
    <span className={`status-badge status-badge--${variant}`}>
      <span className="status-dot" aria-hidden="true" />
      {children ?? labels[variant]}
    </span>
  );
}
