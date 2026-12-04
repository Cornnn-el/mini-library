import { describe, expect, it } from 'vitest';
import { WAVE_AMPLITUDE, waveHeight, waveTilt } from './waves';

describe('waves', () => {
  it('are bounded by the amplitude and move over time', () => {
    let max = 0, differs = false;
    for (let x = -50; x < 50; x += 3.7) for (let z = -50; z < 50; z += 4.1) {
      const h = waveHeight(x, z, 1.3); max = Math.max(max, Math.abs(h));
      if (Math.abs(h - waveHeight(x, z, 2.6)) > 1e-3) differs = true;
    }
    expect(max).toBeLessThanOrEqual(WAVE_AMPLITUDE + 1e-9);
    expect(max).toBeGreaterThan(WAVE_AMPLITUDE * 0.3);
    expect(differs).toBe(true);
  });
  it('are deterministic', () => { expect(waveHeight(3, 4, 5)).toBe(waveHeight(3, 4, 5)); });
  it('give a small tilt along and across a heading', () => {
    const t = waveTilt(10, 10, 2, 0.7, 3);
    expect(Math.abs(t.pitch)).toBeLessThan(0.2); expect(Math.abs(t.roll)).toBeLessThan(0.2);
  });
});
