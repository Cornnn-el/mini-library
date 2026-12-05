import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Mesh, MeshBasicMaterial } from 'three';
import { prefersReducedMotion } from '../config';
import { active } from './active';

const still = prefersReducedMotion();

/** Pulsing checkpoint ring + translucent disc in front of the library door. */
export function SpawnCircle() {
  const ring = useRef<Mesh>(null!);
  useFrame(({ clock }) => {
    if (still) return;
    const s = Math.sin(clock.elapsedTime * 3);
    (ring.current.material as MeshBasicMaterial).opacity = 0.6 + s * 0.3;
    ring.current.scale.setScalar(1 + s * 0.04);
  });
  return (
    <group position={[active.door.x, active.terrain.groundHeight(active.door.x, active.door.z) + 0.03, active.door.z]} rotation-x={-Math.PI / 2}>
      <mesh ref={ring}>
        <ringGeometry args={[1.1, 1.4, 48]} />
        <meshBasicMaterial color={0xffe08a} transparent opacity={0.9} side={2} />
      </mesh>
      <mesh>
        <circleGeometry args={[1.1, 48]} />
        <meshBasicMaterial color={0xffe08a} transparent opacity={0.25} side={2} />
      </mesh>
    </group>
  );
}
