import { CopyButton } from './CopyButton';
import { ExplorerLink } from './ExplorerLink';

type Props = {
  value: string | null | undefined;
  kind?: 'account' | 'contract' | 'tx';
  label?: string;
};

export function shorten(v: string): string {
  return v.length < 12 ? v : `${v.slice(0, 6)}...${v.slice(-6)}`;
}

export function ShortId({ value, kind, label }: Props) {
  if (!value) return <span className="short-id mono">—</span>;
  const short = shorten(value);
  return (
    <span className="short-id" title={value}>
      {kind ? (
        <ExplorerLink kind={kind} value={value} className="mono">
          {short}
        </ExplorerLink>
      ) : (
        <span className="mono">{short}</span>
      )}
      <CopyButton value={value} label={label} />
    </span>
  );
}
