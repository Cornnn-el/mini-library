import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, InstancedMesh, MeshBasicMaterial, Object3D, PlaneGeometry, Points, PointsMaterial, type Texture } from 'three';
import { BOAT, BOAT_SCALE, SEA_FX, prefersReducedMotion } from '../config';
import { Particles, Wake, birdPose } from './fx';
import { boat, boatPose, seaClock, seaDev } from './state';
import { waveHeight } from './waves';

const dummy = new Object3D(), tint = new Color();
const bowLen = 2.4 * BOAT_SCALE;

/** Foam trail behind the boat: flat soft puffs on the water that spread and fade. */
export function WakeFx({ glow }: { glow: Texture }) {
  const mesh = useRef<InstancedMesh>(null!);
  const wake = useMemo(() => new Wake(28, 0.11, 2.8, 0.7, 1.5), []);
  const geo = useMemo(() => new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), []);
  const mat = useMemo(() => new MeshBasicMaterial({ map: glow, color: 0xffffff, transparent: true, blending: AdditiveBlending, depthWrite: false }), [glow]);
  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05) * seaDev.timeScale, speed = Math.hypot(boat.vx, boat.vz);
    wake.update(dt, boat.x - Math.sin(boat.heading) * bowLen * 0.7, boat.z - Math.cos(boat.heading) * bowLen * 0.7, boat.heading, speed);
    const m = mesh.current;
    for (let i = 0; i < wake.n; i++) {
      const a = wake.alpha(i), s = wake.size(i);
      dummy.position.set(wake.x[i], waveHeight(wake.x[i], wake.z[i], seaClock.t) + 0.08, wake.z[i]);
      dummy.rotation.set(0, wake.heading[i], 0); dummy.scale.set(s, 1, s * 1.7);
      dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
      m.setColorAt(i, tint.setScalar(a * 0.22));
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });
  return <instancedMesh ref={mesh} args={[geo, mat, wake.n]} frustumCulled={false} renderOrder={-1} />;
}

/** Spray thrown up at the bow once the boat is going fast. */
export function SplashFx({ glow }: { glow: Texture }) {
  const pts = useRef<Points>(null!);
  const parts = useMemo(() => new Particles(40), []);
  const geo = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(40 * 3), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(40 * 3), 3));
    return g;
  }, []);
  const mat = useMemo(() => new PointsMaterial({ map: glow, size: 1.5, sizeAttenuation: true, transparent: true, vertexColors: true, blending: AdditiveBlending, depthWrite: false }), [glow]);
  const acc = useRef(0);
  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05) * seaDev.timeScale, speed = Math.hypot(boat.vx, boat.vz);
    const k = Math.min(1, Math.max(0, (speed - BOAT.maxSpeed * 0.7) / (BOAT.boostSpeed - BOAT.maxSpeed * 0.7)));
    acc.current += dt * 40 * k;
    const sx = Math.sin(boat.heading), sz = Math.cos(boat.heading);
    while (acc.current >= 1) {
      acc.current -= 1;
      const side = (Math.random() - 0.5) * 2;
      parts.emit(boat.x + sx * bowLen + sz * side * 0.6, boatPose.y + 0.2, boat.z + sz * bowLen - sx * side * 0.6, sz * side * 1.8 + sx * speed * 0.15, 2.4 + Math.random() * 1.8, -sx * side * 1.8 + sz * speed * 0.15, 0.6 + Math.random() * 0.3);
    }
    parts.update(dt);
    const pos = geo.getAttribute('position') as BufferAttribute, col = geo.getAttribute('color') as BufferAttribute;
    for (let i = 0; i < parts.n; i++) {
      pos.setXYZ(i, parts.x[i], parts.y[i], parts.z[i]);
      const a = parts.alpha(i) * 0.7; col.setXYZ(i, a, a, a);
      if (a === 0) pos.setY(i, -50); // out of sight
    }
    pos.needsUpdate = col.needsUpdate = true;
  });
  return <points ref={pts} geometry={geo} material={mat} frustumCulled={false} />;
}

/** A few distant birds circling above the islands. They stop when the frame time is high. */
export function Birds({ centers }: { centers: { x: number; z: number }[] }) {
  const n = SEA_FX.birdCount, mesh = useRef<InstancedMesh>(null!);
  const geo = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0.55, 0, 0, -0.45, 1, 0.12, -0.1]), 3));
    g.computeVertexNormals();
    return g;
  }, []);
  const mat = useMemo(() => new MeshBasicMaterial({ color: 0x2a2f36, side: DoubleSide }), []);
  const ema = useRef(8), off = useRef(false);
  const pose = useRef({ x: 0, y: 0, z: 0, heading: 0 });
  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
  useFrame(({ clock }, delta) => {
    ema.current += (delta * 1000 - ema.current) * 0.05;
    if (!seaDev.birdsAlways) { // hysteresis: off above the limit, back on below 80 % of it
      if (ema.current > SEA_FX.birdsMaxFrameMs) off.current = true; else if (ema.current < SEA_FX.birdsMaxFrameMs * 0.8) off.current = false;
    } else off.current = false;
    const m = mesh.current;
    m.visible = !off.current && centers.length > 0;
    if (!m.visible) return;
    const t = clock.elapsedTime, p = pose.current;
    for (let i = 0; i < n; i++) {
      birdPose(i, t, centers[i % centers.length], p);
      const flap = Math.sin(t * 6 + i * 1.7) * 0.55;
      for (let s = 0; s < 2; s++) {
        const side = s ? -1 : 1;
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.order = 'YXZ'; dummy.rotation.set(0, p.heading - Math.PI / 2, side * flap);
        dummy.scale.set(side * 1.7, 1, 1.7);
        dummy.updateMatrix(); m.setMatrixAt(i * 2 + s, dummy.matrix);
      }
    }
    m.instanceMatrix.needsUpdate = true;
  });
  if (n <= 0) return null;
  return <instancedMesh ref={mesh} args={[geo, mat, n * 2]} frustumCulled={false} />;
}

export const fxEnabled = () => ({ wake: SEA_FX.wake, splash: SEA_FX.bowSplash && !prefersReducedMotion(), birds: SEA_FX.birds && !prefersReducedMotion() });
