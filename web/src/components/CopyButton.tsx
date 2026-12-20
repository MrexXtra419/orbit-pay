import { useEffect, useRef, useState } from 'react';

type Props = { value: string; label?: string };
type State = 'idle' | 'copied' | 'failed';

export function CopyButton({ value, label }: Props) {
  const [state, setState] = useState<State>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  async function copy() {
    let next: State = 'failed';
    try {
      await navigator.clipboard.writeText(value);
      next = 'copied';
    } catch {
      next = 'failed';
    }
    if (timer.current) clearTimeout(timer.current);
    setState(next);
    timer.current = setTimeout(() => {
      timer.current = null;
      setState('idle');
    }, 2000);
  }

  const text = state === 'copied' ? 'Copied' : state === 'failed' ? 'Copy failed' : 'Copy';
  return (
    <>
      <button type="button" className="copy-btn" aria-label={`Copy ${label ?? 'value'}`} onClick={copy}>
        {text}
      </button>
      <span role="status" aria-live="polite" className="copy-status">
        {state === 'idle' ? '' : text}
      </span>
    </>
  );
}
