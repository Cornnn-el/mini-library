import { describe, expect, it } from 'vitest';
// @ts-expect-error node types are not installed; vitest runs in node, so the import resolves at run time
import { readFileSync } from 'node:fs';

const css: string = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');

function vars(block: RegExp): Record<string, string> {
  const m = css.match(block);
  const out: Record<string, string> = {};
  for (const [, k, v] of (m?.[1] ?? '').matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{3,6})\b/g)) out[k] = v.length === 4 ? '#' + [...v.slice(1)].map((c) => c + c).join('') : v;
  return out;
}
const light = vars(/:root \{([^}]*)\}/);
const night = { ...light, ...vars(/html\[data-theme='night'\] \{([^}]*)\}/) };

const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// text token on the surfaces it is drawn on
const PAIRS: [string, string][] = [
  ['--ink', '--paper'], ['--ink', '--sheet'], ['--ink', '--paper-deep'], ['--ink-soft', '--paper'], ['--ink-soft', '--sheet'],
  ['--teal', '--sheet'], ['--brick', '--sheet'], ['--plum', '--sheet'],
  ['--on-teal', '--tint-teal'], ['--on-brick', '--tint-brick'], ['--on-ochre', '--tint-ochre'], ['--on-plum', '--tint-plum'],
  ['--on-blue', '--tint-blue'], ['--mute-ink', '--mute-bg'], ['--ink', '--row-hover'],
];

for (const [name, t] of [['light', light], ['night', night]] as const) {
  describe(`${name} text contrast`, () => {
    for (const [fg, bg] of PAIRS) {
      it(`${fg} on ${bg} is at least 4.5:1`, () => {
        expect(t[fg], fg).toBeTruthy(); expect(t[bg], bg).toBeTruthy();
        expect(ratio(t[fg], t[bg])).toBeGreaterThanOrEqual(4.5);
      });
    }
  });
}
