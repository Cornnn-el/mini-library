import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, Vector3, Color, type Material, type Texture } from 'three';
import { BOAT_SCALE } from '../config';
import type { Kit } from '../world/town/kitLoader';
import { disposeObject3D } from './dispose';
import { boat, boatPose, MODEL_YAW, seaClock } from './state';

const N = 72, LIFE = 2.4;
const m4 = new Matrix4(), q = new Quaternion(), p3 = new Vector3(), s3 = new Vector3(), tmpC = new Color();
const flat = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);

/** The kit rowboat, scaled up, with a foam trail behind it. The pose comes from the sea driver. */
export function BoatModel({ kit, glow }: { kit: Kit; glow: Texture }) {
  const group = useRef<Group>(null!), hull = useRef<Group>(null!), wake = useRef<InstancedMesh>(null!);
  const model = useMemo(() => {
    const m = kit.roots.rowboat.clone(true);
    const own: Material[] = [];
    m.traverse((o) => { const x = o as Mesh; if (x.isMesh) { x.material = (x.material as Material).clone(); own.push(x.material); } });
    return m;
  }, [kit]);
  const geo = useMemo(() => new PlaneGeometry(1, 1), []);
  const mat = useMemo(() => new MeshBasicMaterial({ map: glow, transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, fog: false }), [glow]);
  const foam = useRef(Array.from({ length: N }, () => ({ x: 0, z: 0, age: LIFE, w: 1 }))).current;
  const clock = useRef({ spawn: 0, next: 0 });
  const live = useRef(true);

  // Deferred a tick so React StrictMode's test unmount does not free the boat early.
  useEffect(() => {
    live.current = true;
    hull.current.add(model);
    return () => {
      live.current = false;
      hull.current?.remove(model);
      setTimeout(() => {
        if (live.current) return;
        // The geometry belongs to the cached kit file; only this boat's own material clones go.
        const keep = new Set<import('three').BufferGeometry>();
        model.traverse((o) => { const g = (o as Mesh).geometry; if (g) keep.add(g); });
        disposeObject3D(model, { keepGeometries: keep });
        geo.dispose(); mat.dispose();
      }, 0);
    };
  }, [model, geo, mat]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    group.current.position.set(boatPose.x, boatPose.y - 0.12, boatPose.z);
    group.current.rotation.set(boatPose.pitch, boatPose.heading + MODEL_YAW, boatPose.roll, 'YXZ');
    // foam: two puffs per tick from the stern while moving, spreading and fading
    const speed = Math.hypot(boat.vx, boat.vz);
    clock.current.spawn += dt;
    if (speed > 1.2 && clock.current.spawn > 0.09) {
      clock.current.spawn = 0;
      const fx = Math.sin(boat.heading), fz = Math.cos(boat.heading);
      for (const side of [-0.6, 0.6]) {
        const f = foam[clock.current.next++ % N];
        f.x = boat.x - fx * 1.8 * BOAT_SCALE + fz * side * BOAT_SCALE; f.z = boat.z - fz * 1.8 * BOAT_SCALE - fx * side * BOAT_SCALE; f.age = 0; f.w = 0.8 + Math.min(speed, 14) * 0.08;
      }
    }
    const k = Math.min(1, speed / 5);
    for (let i = 0; i < N; i++) {
      const f = foam[i]; f.age += dt;
      const a = Math.max(0, 1 - f.age / LIFE);
      p3.set(f.x, 0.06 + (seaClock.t % 1) * 0, f.z);
      const s = f.w * (1 + f.age * 1.5) * BOAT_SCALE * 0.9;
      s3.set(s, s, 1);
      m4.compose(p3, q.copy(flat), s3);
      wake.current.setMatrixAt(i, m4);
      wake.current.setColorAt(i, tmpC.setScalar(a * a * 0.55 * k));
    }
    wake.current.instanceMatrix.needsUpdate = true;
    if (wake.current.instanceColor) wake.current.instanceColor.needsUpdate = true;
  });

  return (
    <>
      <group ref={group}>
        <group ref={hull} scale={BOAT_SCALE} />
      </group>
      <instancedMesh ref={wake} args={[geo, mat, N]} frustumCulled={false} />
    </>
  );
}
