import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Mesh, MeshBasicMaterial } from 'three';
import { BOARD_RADIUS, prefersReducedMotion } from '../config';
import { boardingLocal } from '../sea/layout';

const still = prefersReducedMotion();
const b = boardingLocal();

/** Pulsing ring at the east pier tip: stand in it and press E to set sail. */
export function BoardingCircle() {
  const ring = useRef<Mesh>(null!);
  useFrame(({ clock }) => {
    if (still) return;
    const s = Math.sin(clock.elapsedTime * 3);
    (ring.current.material as MeshBasicMaterial).opacity = 0.6 + s * 0.3;
    ring.current.scale.setScalar(1 + s * 0.04);
  });
  return (
    <group position={[b.x, 0.03, b.z]} rotation-x={-Math.PI / 2}>
      <mesh ref={ring}>
        <ringGeometry args={[BOARD_RADIUS - 0.3, BOARD_RADIUS, 48]} />
        <meshBasicMaterial color={0x8fe3ff} transparent opacity={0.9} side={2} />
      </mesh>
      <mesh>
        <circleGeometry args={[BOARD_RADIUS - 0.3, 48]} />
        <meshBasicMaterial color={0x8fe3ff} transparent opacity={0.25} side={2} />
      </mesh>
    </group>
  );
}
