import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StatusBadge } from './StatusBadge';

const cases = [
  ['200', '200 OK'],
  ['402', '402 Payment Required'],
  ['409', '409 Conflict'],
  ['ok', 'OK'],
  ['warn', 'Warning'],
  ['error', 'Error'],
] as const;

describe('StatusBadge', () => {
  it.each(cases)('variant %s renders class, label and an aria-hidden dot', (variant, label) => {
    const { container } = render(<StatusBadge variant={variant} />);
    const el = container.querySelector('.status-badge') as HTMLElement;
    expect(el).toHaveClass(`status-badge--${variant}`);
    expect(el.textContent).toBe(label);
    const dot = el.querySelector('.status-dot');
    expect(dot).not.toBeNull();
    expect(dot).toHaveAttribute('aria-hidden', 'true');
  });

  it('children override the default label', () => {
    const { container } = render(<StatusBadge variant="402">Needs payment</StatusBadge>);
    expect(container.querySelector('.status-badge')?.textContent).toBe('Needs payment');
  });
});
