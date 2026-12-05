import { useEffect, useRef, useState } from 'react';
import { active } from './active';
import { debugStats, playerPos, view } from './shared';
import { BOAT, ISLAND_RING_RADIUS, MAX_SLOPE_DEG, PLAYER_RADIUS, SEA, SEA_LEVEL, SHORE_BAND } from '../config';
import { useApp } from '../store/app';
import { boat, seaData } from '../sea/state';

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
      if (useApp.getState().scene === 'sea') { // the whole archipelago: ring, shores, dock zones, the boat
        const R = 340, ks = SIZE / (R * 2), SX = (x: number) => (x + R) * ks, SZ = (z: number) => (z + R) * ks;
        c.clearRect(0, 0, SIZE, SIZE); c.fillStyle = 'rgba(20,20,28,0.78)'; c.fillRect(0, 0, SIZE, SIZE);
        c.lineWidth = 1; c.strokeStyle = 'rgba(255,255,255,0.35)';
        for (const r of [ISLAND_RING_RADIUS, SEA.softLimit]) { c.setLineDash(r === SEA.softLimit ? [4, 4] : []); c.beginPath(); c.arc(SX(0), SZ(0), r * ks, 0, 6.3); c.stroke(); }
        c.setLineDash([]); c.strokeStyle = '#ffb347';
        for (const s of seaData.shores) { c.beginPath(); c.arc(SX(s.x), SZ(s.z), s.r * ks, 0, 6.3); c.stroke(); }
        c.strokeStyle = '#7fe0ff';
        for (const d of seaData.docks) { c.beginPath(); c.arc(SX(d.x), SZ(d.z), Math.max(2, d.r * ks), 0, 6.3); c.stroke(); }
        c.strokeStyle = '#6ef0b0'; c.lineWidth = 2; c.beginPath(); c.arc(SX(boat.x), SZ(boat.z), Math.max(3, BOAT.radius * ks), 0, 6.3); c.stroke();
        c.strokeStyle = '#fff'; c.beginPath(); c.moveTo(SX(boat.x), SZ(boat.z)); c.lineTo(SX(boat.x + Math.sin(boat.heading) * 30), SZ(boat.z + Math.cos(boat.heading) * 30)); c.stroke();
        const s = debugStats;
        setLine(`boat ${boat.x.toFixed(0)},${boat.z.toFixed(0)} · ${Math.hypot(boat.vx, boat.vz).toFixed(1)} m/s · tris ${s.triangles.toLocaleString('en')} · calls ${s.calls} · ${s.fps} fps`);
        return;
      }
      const k = SIZE / (RANGE * 2);
      const X = (x: number) => (x - playerPos.x + RANGE) * k, Z = (z: number) => (z - playerPos.z + RANGE) * k;
      c.clearRect(0, 0, SIZE, SIZE);
      c.fillStyle = 'rgba(20,20,28,0.78)'; c.fillRect(0, 0, SIZE, SIZE);
      const T = active.terrain;
      if (!T.flat) { // height colors, 1 m contours, stairs (yellow), cells the player cannot walk onto (red)
        const CELL = 4, N = SIZE / CELL, tanMax = Math.tan((MAX_SLOPE_DEG * Math.PI) / 180);
        const hs = (i: number, j: number) => T.groundHeight(playerPos.x - RANGE + ((i + 0.5) * 2 * RANGE) / N, playerPos.z - RANGE + ((j + 0.5) * 2 * RANGE) / N);
        let prev: number[] = [];
        for (let j = 0; j < N; j++) {
          const row: number[] = [];
          for (let i = 0; i < N; i++) {
            const x = playerPos.x - RANGE + ((i + 0.5) * 2 * RANGE) / N, z = playerPos.z - RANGE + ((j + 0.5) * 2 * RANGE) / N;
            const y = hs(i, j);
            row.push(Math.floor(y));
            const v = Math.max(0, Math.min(1, (y + 1) / 11));
            c.fillStyle = y < SEA_LEVEL + SHORE_BAND ? '#27466b' : `rgb(${Math.round(60 + v * 150)},${Math.round(110 + v * 70)},${Math.round(70 + v * 60)})`;
            c.fillRect(i * CELL, j * CELL, CELL, CELL);
            if (T.onStairs(x, z)) { c.fillStyle = 'rgba(255,224,60,0.8)'; c.fillRect(i * CELL, j * CELL, CELL, CELL); }
            else if (y >= SEA_LEVEL + SHORE_BAND && T.slope(x, z) > tanMax) { c.fillStyle = 'rgba(230,50,50,0.55)'; c.fillRect(i * CELL, j * CELL, CELL, CELL); }
            if ((i && row[i] !== row[i - 1]) || (prev.length && row[i] !== prev[i])) { c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(i * CELL, j * CELL, CELL, CELL); }
          }
          prev = row;
        }
      }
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
      const ter = T.flat ? '' : ` · y ${playerPos.y.toFixed(2)} ground ${T.groundHeight(playerPos.x, playerPos.z).toFixed(2)} ${T.kind(playerPos.x, playerPos.z)}`;
      setLine(`tris ${s.triangles.toLocaleString('en')} · calls ${s.calls} · colliders ${s.colliders} · ${s.fps} fps${ter}`);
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
