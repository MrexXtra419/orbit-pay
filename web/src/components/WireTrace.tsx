import { useState } from 'react';
import { Check, ChevronDown, ChevronRight, Copy } from 'lucide-react';
import type { WireStep } from '../types';
import { StatusBadge, type StatusVariant } from './StatusBadge';
import { decodeCredentialHeader, decodeReceiptHeader, parseWwwAuthenticate } from '../wire';

type Json = Record<string, unknown>;

function isObject(v: unknown): v is Json {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

export function statusClass(status: number | string): string {
  const n = typeof status === 'number' ? status : /^\d{3}$/.test(String(status)) ? Number(status) : NaN;
  if (Number.isNaN(n)) return 'status-neutral';
  if (n === 402) return 'status-402';
  if (n >= 200 && n < 300) return 'status-ok';
  if (n >= 400) return 'status-error';
  return 'status-neutral';
}

export function badgeVariant(status: number | string): StatusVariant | null {
  const s = String(status);
  if (/^\d{3}$/.test(s)) {
    const n = Number(s);
    return n === 402 ? '402' : n === 200 ? '200' : n === 409 ? '409' : null;
  }
  return /blocked/i.test(s) ? 'warn' : null;
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  function handleCopy() {
    void Promise.resolve(navigator.clipboard?.writeText(text)).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }
  return (
    <button type="button" className="btn btn-secondary wire-copy" aria-label={`Copy ${label}`} onClick={handleCopy}>
      {copied ? <Check size={12} /> : <Copy size={12} />}
      <span>{copied ? 'Copied' : 'Copy'}</span>
    </button>
  );
}

function stringHeaders(obj: unknown): Array<[string, string]> {
  if (!isObject(obj)) return [];
  return Object.entries(obj)
    .filter(([, v]) => typeof v === 'string' && v !== '')
    .map(([k, v]) => [k, v as string]);
}

function addLabelled(list: Array<[string, string]>, name: string, value: unknown) {
  if (typeof value !== 'string' || !value) return;
  if (list.some(([k]) => k.toLowerCase() === name.toLowerCase())) return;
  list.push([name, value]);
}

interface Decoded {
  label: string;
  value: unknown;
}

function analyze(detail: Json) {
  const requestHeaders = stringHeaders(detail.requestHeaders);
  const responseHeaders = stringHeaders(detail.responseHeaders);
  addLabelled(requestHeaders, 'Authorization', detail.authorizationHeader);
  addLabelled(responseHeaders, 'WWW-Authenticate', detail.wwwAuthenticate);
  addLabelled(responseHeaders, 'Payment-Receipt', detail.paymentReceiptHeader);

  const decoded: Decoded[] = [];
  const www = typeof detail.wwwAuthenticate === 'string' ? detail.wwwAuthenticate : '';
  if (isObject(detail.decodedChallenge)) {
    decoded.push({ label: 'challenge', value: detail.decodedChallenge });
  } else if (www) {
    const parsed = parseWwwAuthenticate(www);
    if (parsed?.request) {
      const { request: _raw, ...rest } = parsed.params;
      decoded.push({ label: 'challenge', value: { ...rest, request: parsed.request } });
    }
  }
  const auth = typeof detail.authorizationHeader === 'string' ? detail.authorizationHeader : '';
  const cred = isObject(detail.decodedCredential)
    ? detail.decodedCredential
    : auth
      ? decodeCredentialHeader(auth)
      : null;
  if (cred) decoded.push({ label: 'credential', value: cred });
  const rcpt = typeof detail.paymentReceiptHeader === 'string' ? detail.paymentReceiptHeader : '';
  const receipt = isObject(detail.decodedReceipt)
    ? detail.decodedReceipt
    : rcpt
      ? decodeReceiptHeader(rcpt)
      : null;
  if (receipt) decoded.push({ label: 'receipt', value: receipt });
  return { requestHeaders, responseHeaders, decoded };
}

function HeaderList({ title, headers }: { title: string; headers: Array<[string, string]> }) {
  if (!headers.length) return null;
  return (
    <div className="wire-group">
      <div className="wire-subhead">{title}</div>
      {headers.map(([name, value]) => (
        <div key={name} className="wire-header">
          <div className="wire-header-top">
            <span className="wire-header-name">{name}</span>
            <CopyButton text={value} label={name} />
          </div>
          <pre className="trace-json">{value}</pre>
        </div>
      ))}
    </div>
  );
}

function WireStepView({ item, open, onToggle }: { item: WireStep; open: boolean; onToggle: () => void }) {
  const [rawOpen, setRawOpen] = useState(true);
  const { requestHeaders, responseHeaders, decoded } = analyze(isObject(item.detail) ? item.detail : {});
  const hasHeaders = requestHeaders.length > 0 || responseHeaders.length > 0;
  const rawJson = JSON.stringify(item.detail, null, 2);
  return (
    <li className="trace-step">
      <button type="button" className="trace-step-head wire-toggle" aria-expanded={open} onClick={onToggle}>
        <span className="wire-title">
          {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          <span>{item.step}</span>
        </span>
        {badgeVariant(item.status) ? (
          <span className={statusClass(item.status)} data-testid="status-badge">
            <StatusBadge variant={badgeVariant(item.status)!}>{String(item.status)}</StatusBadge>
          </span>
        ) : (
          <span className={`badge status-badge ${statusClass(item.status)}`} data-testid="status-badge">
            {String(item.status)}
          </span>
        )}
      </button>
      {open && (
        <div className="wire-panel">
          {hasHeaders && (
            <div className="wire-section">
              <div className="wire-section-title">Headers</div>
              <HeaderList title="Request headers" headers={requestHeaders} />
              <HeaderList title="Response headers" headers={responseHeaders} />
            </div>
          )}
          {decoded.length > 0 && (
            <div className="wire-section">
              <div className="wire-section-title">Decoded</div>
              {decoded.map((d) => {
                const json = JSON.stringify(d.value, null, 2);
                return (
                  <div key={d.label} className="wire-group">
                    <div className="wire-header-top">
                      <span className="wire-subhead">Decoded {d.label}</span>
                      <CopyButton text={json} label={`decoded ${d.label}`} />
                    </div>
                    <pre className="trace-json">{json}</pre>
                  </div>
                );
              })}
            </div>
          )}
          <div className="wire-section">
            <button
              type="button"
              className="wire-raw-toggle"
              aria-expanded={rawOpen}
              onClick={() => setRawOpen((v) => !v)}
            >
              {rawOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />} Raw detail
            </button>
            {rawOpen && <pre className="trace-json">{rawJson}</pre>}
          </div>
        </div>
      )}
    </li>
  );
}

export function WireTrace({ steps, controls = true }: { steps: WireStep[]; controls?: boolean }) {
  const [openSet, setOpenSet] = useState<Set<number>>(() => new Set([0]));
  function toggle(i: number) {
    setOpenSet((prev) => {
      const next = new Set(prev);
      if (!next.delete(i)) next.add(i);
      return next;
    });
  }
  return (
    <div className="trace-dark">
      {controls && (
        <div className="wire-controls">
          <button type="button" className="btn btn-secondary" onClick={() => setOpenSet(new Set(steps.map((_, i) => i)))}>
            Expand all
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setOpenSet(new Set())}>
            Collapse all
          </button>
        </div>
      )}
      <ol className="trace-list">
        {steps.map((item, i) => (
          <WireStepView key={`${i}-${item.step}`} item={item} open={openSet.has(i)} onToggle={() => toggle(i)} />
        ))}
      </ol>
    </div>
  );
}
