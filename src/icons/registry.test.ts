import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Icon } from './Icon';
import { ICON_NAMES, iconMarkup, normalizeSvg } from './registry';

describe('icon registry', () => {
  it('has the names the app uses', () => {
    for (const n of ['search', 'moon', 'sun', 'monitor', 'page', 'plus', 'chevron-down', 'chevron-right', 'edit', 'move', 'trash', 'link', 'copy', 'settings', 'close', 'check', 'download', 'upload', 'info', 'tip', 'warning', 'rule', 'example', 'more'])
      expect(ICON_NAMES, n).toContain(n);
  });
  it.each(ICON_NAMES)('%s renders with currentColor and no fixed colour', (name) => {
    const html = renderToStaticMarkup(Icon({ name }));
    expect(html).toContain('currentColor');
    expect(html).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(html).not.toMatch(/rgb|hsl/i);
    for (const m of html.matchAll(/\b(?:stroke|fill)="([^"]*)"/g)) expect(['none', 'currentColor']).toContain(m[1]);
    expect(html).toMatch(/viewBox="0 0 24 24"/);
    expect(iconMarkup(name)).toMatch(/stroke-width="1\.25"/); // same weight on every icon
  });
  it('rewrites colours in attributes and style, and scales another viewBox to 24', () => {
    const out = normalizeSvg('<svg viewBox="0 0 48 48"><path stroke="#123" fill="red" style="stroke:#fff;fill:none" d="M0 0"/></svg>');
    expect(out).toContain('scale(0.5)');
    expect(out).not.toMatch(/#|red/);
    expect(out).toContain('fill:none');
  });
});
