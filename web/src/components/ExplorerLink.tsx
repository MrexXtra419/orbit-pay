import type { ReactNode } from 'react';
import { accountUrl, contractUrl, txUrl } from '../explorer';

type Props = {
  kind: 'account' | 'contract' | 'tx';
  value: string | null | undefined;
  children: ReactNode;
  className?: string;
  fallback?: ReactNode;
};

const builders = { account: accountUrl, contract: contractUrl, tx: txUrl };

export function ExplorerLink({ kind, value, children, className, fallback = '—' }: Props) {
  const href = builders[kind](value);
  if (!href) return <>{fallback}</>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
    </a>
  );
}
