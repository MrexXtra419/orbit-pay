import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// Day 8, task 4 (motion and focus). Scans every .css under web/ (not node_modules or dist).
// Only opacity and transform may animate; every duration is 150ms; hover lift is mouse-only
// and switched off under prefers-reduced-motion.
const webRoot = resolve(__dirname, '..');

function cssFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...cssFiles(p));
    else if (name.endsWith('.css')) out.push(p);
  }
  return out;
}

interface Rule {
  file: string;
  selector: string;
  body: string;
  context: string[]; // enclosing at-rule preludes, outermost first
}

function parse(file: string): Rule[] {
  const text = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules: Rule[] = [];
  const stack: string[] = [];
  let prelude = '';
  let body = '';
  let inBody = false;
  for (const ch of text) {
    if (ch === '{') {
      if (inBody) throw new Error(`nested block in ${file}`);
      const p = prelude.trim();
      if (/^@(media|supports|(-webkit-)?keyframes)/.test(p)) {
        stack.push(p);
        prelude = '';
      } else {
        inBody = true;
        body = '';
        stack.push(p);
      }
    } else if (ch === '}') {
      if (inBody) {
        const selector = stack.pop()!;
        rules.push({ file, selector, body, context: [...stack] });
        inBody = false;
        prelude = '';
      } else {
        stack.pop();
        prelude = '';
      }
    } else if (inBody) body += ch;
    else prelude += ch;
  }
  return rules;
}

const files = cssFiles(webRoot);
const rules = files.flatMap(parse);
const mainCss = readFileSync(resolve(__dirname, 'styles.css'), 'utf8');

const FORBIDDEN = ['width', 'height', 'top', 'left', 'box-shadow', 'filter', 'backdrop-filter', 'all'];
// Documented exceptions to the 150ms rule: [selector or keyframes name, duration, reason].
const DURATION_EXCEPTIONS: Array<[string, string, string]> = [
  ['.result-sheet', '0.22s', 'sheet slide-in is an entrance, not a hover or press reaction'],
];

function decls(body: string): Array<[string, string]> {
  return body
    .split(';')
    .map((d) => d.trim())
    .filter(Boolean)
    .map((d) => {
      const i = d.indexOf(':');
      return [d.slice(0, i).trim().toLowerCase(), d.slice(i + 1).trim().toLowerCase()] as [string, string];
    });
}

function transitionProps(prop: string, value: string): string[] {
  if (prop === 'transition-property') return value.split(',').map((s) => s.trim());
  // shorthand: each comma part starts with the property (or has it after the times)
  return value.split(/,(?![^(]*\))/).map((part) => {
    const words = part.trim().split(/\s+/);
    return words.find((w) => !/^[\d.]+m?s$/.test(w) && !/^(ease|ease-in|ease-out|ease-in-out|linear|step-\w+)$/.test(w) && !w.startsWith('cubic-bezier')) ?? '';
  });
}

describe('motion css', () => {
  it('finds the stylesheet and parses rules', () => {
    expect(files.some((f) => f.endsWith('styles.css'))).toBe(true);
    expect(rules.length).toBeGreaterThan(200);
    expect(rules.some((r) => r.context.some((c) => /keyframes/.test(c)))).toBe(true);
  });

  it('no transition lists width, height, top, left, box-shadow, filter, backdrop-filter or all', () => {
    const bad: string[] = [];
    for (const r of rules) {
      for (const [prop, value] of decls(r.body)) {
        if (prop === 'transition' || prop === 'transition-property') {
          for (const p of transitionProps(prop, value)) {
            if (FORBIDDEN.includes(p)) bad.push(`${r.selector} { ${prop}: ${value} } lists ${p}`);
          }
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('no animation or @keyframes body touches width, height, top, left, box-shadow, filter, backdrop-filter', () => {
    const bad: string[] = [];
    for (const r of rules) {
      if (r.context.some((c) => /keyframes/.test(c))) {
        for (const [prop] of decls(r.body)) if (FORBIDDEN.includes(prop)) bad.push(`${r.context.join(' ')} ${r.selector} sets ${prop}`);
      }
      for (const [prop, value] of decls(r.body)) {
        if (prop === 'animation' || prop === 'animation-name') {
          for (const w of value.split(/[\s,]+/)) if (FORBIDDEN.includes(w)) bad.push(`${r.selector} animation lists ${w}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('has a prefers-reduced-motion rule that zeroes transitions, animations and the hover lift', () => {
    const reduced = rules.filter((r) => r.context.some((c) => /prefers-reduced-motion:\s*reduce/.test(c)));
    expect(reduced.length).toBeGreaterThan(0);
    const all = reduced.map((r) => `${r.selector} { ${r.body} }`).join('\n');
    expect(all).toMatch(/transition:\s*none\s*!important/);
    expect(all).toMatch(/animation:\s*none/);
    const lift = reduced.filter((r) => /transform:\s*none/.test(r.body));
    const selectors = lift.map((r) => r.selector).join(',');
    expect(selectors).toMatch(/:hover/);
    expect(selectors).toMatch(/:active/);
  });

  it('every :hover rule that sets transform is inside a (hover: hover) media query', () => {
    const bad = rules
      .filter((r) => /:hover/.test(r.selector) && /(^|[\s;])transform\s*:/.test(r.body))
      .filter((r) => !r.context.some((c) => /\(hover:\s*hover\)/.test(c) && /\(pointer:\s*fine\)/.test(c)))
      .filter((r) => !r.context.some((c) => /prefers-reduced-motion/.test(c)))
      .map((r) => r.selector);
    expect(bad).toEqual([]);
    const lifts = rules.filter((r) => /:hover/.test(r.selector) && /translateY\(-[12]px\)/.test(r.body));
    expect(lifts.length).toBeGreaterThan(0);
  });

  it('every transition duration is 150ms, apart from documented exceptions', () => {
    const bad: string[] = [];
    for (const r of rules) {
      for (const [prop, value] of decls(r.body)) {
        if (prop !== 'transition' && prop !== 'transition-duration' && prop !== 'animation') continue;
        for (const d of value.match(/(?<![\w.-])[\d.]+m?s(?![\w-])/g) ?? []) {
          if (d === '150ms') continue;
          const ok = DURATION_EXCEPTIONS.some(([sel, dur]) => r.selector.trim() === sel && dur === d);
          if (!ok) bad.push(`${r.selector} { ${prop}: ${value} } uses ${d}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('uses no backdrop-filter anywhere', () => {
    for (const f of files) expect(readFileSync(f, 'utf8')).not.toMatch(/backdrop-filter/);
  });

  it('press effect exists on the clickable surfaces', () => {
    const active = rules.filter((r) => /:active/.test(r.selector) && /transform:\s*scale\(0?\.985\)/.test(r.body)).map((r) => r.selector).join(',');
    for (const s of ['.btn', '.next-btn', '.menu-tab', '.endpoint-card', 'button.latest-receipt', 'a.ledger-row-main', '.copy-btn', '.banner-dismiss', '.sheet-verify']) {
      expect(active, s).toContain(s);
    }
  });
  it('every selector with a hover lift or press effect is also reset in the reduced-motion transform:none rule', () => {
    const base = (sel: string) => sel.trim().replace(/:(hover|active)(:not\([^)]*\))*/g, '').replace(/:not\([^)]*\)/g, '');
    const effect = rules.filter(
      (r) => /:(hover|active)/.test(r.selector) && /(^|[\s;])transform\s*:\s*(translateY\(-[12]px\)|scale\()/.test(r.body) && !r.context.some((c) => /prefers-reduced-motion/.test(c)),
    );
    expect(effect.length).toBeGreaterThan(0);
    const reduced = rules
      .filter((r) => r.context.some((c) => /prefers-reduced-motion:\s*reduce/.test(c)) && /transform:\s*none/.test(r.body))
      .flatMap((r) => r.selector.split(','))
      .map((s) => s.trim());
    const missing: string[] = [];
    for (const r of effect) {
      for (const part of r.selector.split(',')) {
        const kind = /:hover/.test(part) ? 'hover' : 'active';
        const b = base(part);
        if (!reduced.includes(`${b}:${kind}`)) missing.push(`${b}:${kind}`);
      }
    }
    expect([...new Set(missing)]).toEqual([]);
  });

  it('desktop columns keep 8px scroll padding so a focus ring is not clipped at the top edge', () => {
    const col = rules.find((r) => r.selector.trim() === '.desk-col' && r.context.some((c) => /min-width:\s*1000px/.test(c)));
    expect(col).toBeDefined();
    expect(col!.body).toMatch(/scroll-padding:\s*8px/);
  });
});
