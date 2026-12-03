import { useEffect, useRef, useState } from 'react';
import { active } from './active';
import { debugStats, playerPos, view } from './shared';
import { PLAYER_RADIUS } from '../config';

const SIZE = 320, RANGE = 38; // px, meters shown on each side of the player

/** F2: top-down view of colliders, lane centre lines and the player circle, plus a one-line stats readout. */
export function DebugOverlay() {
  const [on, setOn] = useState(false);
  const [line, setLine] = useState('');
  const cv = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.code === 'F2') { e.preventDefault(); setOn((v) => !v); } };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  useEffect(() => {
    if (!on) return;
    let raf = 0, last = 0;
    const draw = (t: number) => {
      raf = requestAnimationFrame(draw);
      if (t - last < 100) return;
      last = t;
      const c = cv.current?.getContext('2d');
      if (!c) return;
      const k = SIZE / (RANGE * 2);
      const X = (x: number) => (x - playerPos.x + RANGE) * k, Z = (z: number) => (z - playerPos.z + RANGE) * k;
      c.clearRect(0, 0, SIZE, SIZE);
      c.fillStyle = 'rgba(20,20,28,0.78)'; c.fillRect(0, 0, SIZE, SIZE);
      const town = active.town;
      if (town) {
        c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 1;
        for (const l of town.lanes) {
          c.beginPath();
          for (let i = 0; i < l.curve.xs.length; i++) (i ? c.lineTo : c.moveTo).call(c, X(l.curve.xs[i]), Z(l.curve.zs[i]));
          c.stroke();
        }
      }
      c.strokeStyle = '#ffb347';
      for (const o of active.world.all()) {
        if (o.maxX < playerPos.x - RANGE || o.minX > playerPos.x + RANGE || o.maxZ < playerPos.z - RANGE || o.minZ > playerPos.z + RANGE) continue;
        c.beginPath();
        for (const [sx, sz, i] of [[-1, -1, 0], [1, -1, 1], [1, 1, 2], [-1, 1, 3]] as const) {
          const x = o.cx + sx * o.hx * o.cos + sz * o.hz * o.sin, z = o.cz - sx * o.hx * o.sin + sz * o.hz * o.cos;
          (i ? c.lineTo : c.moveTo).call(c, X(x), Z(z));
        }
        c.closePath(); c.stroke();
      }
      c.strokeStyle = '#6ef0b0'; c.lineWidth = 2;
      c.beginPath(); c.arc(X(playerPos.x), Z(playerPos.z), PLAYER_RADIUS * k, 0, 6.3); c.stroke();
      c.strokeStyle = '#fff'; c.beginPath(); c.moveTo(X(playerPos.x), Z(playerPos.z));
      c.lineTo(X(playerPos.x - Math.sin(view.yaw) * 3), Z(playerPos.z - Math.cos(view.yaw) * 3)); c.stroke();
      const s = debugStats;
      setLine(`tris ${s.triangles.toLocaleString('en')} · calls ${s.calls} · colliders ${s.colliders} · ${s.fps} fps`);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [on]);

  if (!on) return null;
  return (
    <div className="dbg" data-testid="debug-overlay">
      <canvas ref={cv} width={SIZE} height={SIZE} />
      <div className="dbg-line">{line}</div>
    </div>
  );
}
