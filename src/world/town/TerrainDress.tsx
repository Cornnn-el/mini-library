import { useMemo } from 'react';
import type { Town } from './generate';

const STONE = '#a39682';

/**
 * Dev-only placeholder dressing for terrain towns: a box per stair step and a wall along every rectangular cliff terrace.
 * Visual only; the player walks the stairs ramp and the cliff band, never these boxes.
 */
export function TerrainDress({ town }: { town: Town }) {
  const t = town.terrain;
  const parts = useMemo(() => {
    const out: { key: string; pos: [number, number, number]; size: [number, number, number]; rotY: number }[] = [];
    for (const s of t.stairs) {
      const d = s.def, rotY = Math.atan2(-s.dz, s.dx);
      for (let i = 0; i < d.steps; i++) {
        const top = d.y0 + (i + 0.5) * s.rise, bottom = d.y0 - 0.4, along = (i + 0.5) * s.tread;
        out.push({
          key: `${d.id}:${i}`, rotY, size: [s.tread, top - bottom, d.width],
          pos: [d.x + s.dx * along, (top + bottom) / 2, d.z + s.dz * along],
        });
      }
    }
    for (const c of t.terraces) {
      const d = c.def;
      if (d.edge === 'slope' || !('rect' in d.shape)) continue;
      const r = d.shape.rect, rot = ((r.rotDeg ?? 0) * Math.PI) / 180, cs = Math.cos(rot), sn = Math.sin(rot);
      for (const [lx, lz, hx, hz] of [[r.hx, 0, 0.1, r.hz], [-r.hx, 0, 0.1, r.hz], [0, r.hz, r.hx, 0.1], [0, -r.hz, r.hx, 0.1]] as const) {
        const cx = r.x + lx * cs + lz * sn, cz = r.z - lx * sn + lz * cs;
        const outward = Math.hypot(lx, lz) || 1, ox = (lx * cs + lz * sn) / outward, oz = (-lx * sn + lz * cs) / outward;
        const low = t.groundHeight(cx + ox * 0.6, cz + oz * 0.6), h = Math.max(0.2, d.y - low + 0.2);
        out.push({ key: `${d.id}:${lx},${lz}`, rotY: rot, size: [hx * 2, h, hz * 2], pos: [cx, d.y - h / 2 + 0.2, cz] });
      }
    }
    return out;
  }, [t]);
  return (
    <group>
      {parts.map((p) => (
        <mesh key={p.key} position={p.pos} rotation-y={p.rotY} castShadow receiveShadow>
          <boxGeometry args={p.size} />
          <meshStandardMaterial color={STONE} roughness={1} />
        </mesh>
      ))}
    </group>
  );
}
