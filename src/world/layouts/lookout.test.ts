import { describe, expect, it } from 'vitest';
import { PLAYER_RADIUS } from '../../config';
import { moveOnGround } from '../terrain/walk';
import { generateTown } from '../town/generate';
import { MED_LAYOUT } from './med';

/** The lookout is the terrace x 6..18, z -50..-36 at y 5.4. A player pushing north, east or west at any point of its rim must stay on it. */
describe('lookout rim', () => {
  const t = generateTown(MED_LAYOUT, 1), Y = 5.4;
  const push = (x: number, z: number, dx: number, dz: number) => {
    const p = { x, z };
    for (let i = 0; i < 160; i++) moveOnGround(t.world, t.terrain, p, dx * 0.1, dz * 0.1, PLAYER_RADIUS);
    return p;
  };
  const onTerrace = (p: { x: number; z: number }) => t.terrain.groundHeight(p.x, p.z) > Y - 0.6;
  it('places every parapet piece of the lookout, none is skipped', () => { expect(t.skipped.filter((s) => s.startsWith('parapet_wall_section@'))).toEqual([]); });
  it('closes the parapet line from x 7 to 17 without a gap, two end pieces are shortened', () => {
    const ps = t.placed.filter((p) => p.kit === 'parapet_wall_section' && Math.abs(p.z + 48.4) < 0.01).sort((a, b) => a.x - b.x);
    expect(ps.filter((p) => p.stretch !== undefined && p.stretch < 1)).toHaveLength(2);
    let reach = 7;
    for (const p of ps) { const hw = p.stretch ?? 1; expect(p.x - hw).toBeLessThanOrEqual(reach + 1e-6); reach = Math.max(reach, p.x + hw); }
    expect(reach).toBeGreaterThanOrEqual(17 - 1e-6);
  });
  it('keeps a player walking north along the whole north edge on the terrace', () => {
    const bad: string[] = [];
    for (let x = 6.3; x <= 17.7; x += 0.2) { const p = push(x, -45, 0, -1); if (!onTerrace(p)) bad.push(`x=${x.toFixed(1)} -> ${p.x.toFixed(2)},${p.z.toFixed(2)}`); }
    expect(bad).toEqual([]);
  });
  it('keeps a player walking east and west along the sides on the terrace', () => {
    const bad: string[] = [];
    for (let z = -49.7; z <= -36.3; z += 0.2) for (const [dx, x0] of [[1, 12], [-1, 12]] as const) { const p = push(x0, z, dx, 0); if (!onTerrace(p)) bad.push(`z=${z.toFixed(1)} dx=${dx} -> ${p.x.toFixed(2)},${p.z.toFixed(2)}`); }
    expect(bad.slice(0, 5)).toEqual([]);
  });
});
