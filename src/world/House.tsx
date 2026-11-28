import type { ReactNode } from 'react';
import { MeshStandardMaterial } from 'three';

// Shared materials
const wood = new MeshStandardMaterial({ color: 0x4a2f22, roughness: 0.9 });
const glow = new MeshStandardMaterial({ color: 0xffd78a, emissive: 0xffb050, emissiveIntensity: 0.9 });

export interface HouseProps {
  x: number; z: number; rotY?: number;
  w: number; d: number; h: number;
  wall: number; roof: number;
  children?: ReactNode; // extras in house-local space (door, sign, lamp)
}

/** Half-timbered primitive house. Swap its body for a GLB later; keep these props. */
export function House({ x, z, rotY = 0, w, d, h, wall, roof, children }: HouseProps) {
  const roofH = h * 0.55;
  const front = d / 2 + 0.03;
  const diag = Math.hypot(w / 2, h / 2) * 0.9;
  const ang = Math.atan2(h / 2, w / 2);

  const beam = (bw: number, bh: number, bx: number, by: number, rz = 0) => (
    <mesh key={`${bw}${bh}${bx}${by}${rz}`} position={[bx, by, front]} rotation-z={rz} material={wood}>
      <boxGeometry args={[bw, bh, 0.12]} />
    </mesh>
  );

  return (
    <group position={[x, 0, z]} rotation-y={rotY}>
      <mesh position-y={h / 2} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color={wall} roughness={0.9} />
      </mesh>
      <mesh position-y={h + roofH / 2} rotation-y={Math.PI / 4} scale={[w * 0.78, roofH, d * 0.78]} castShadow>
        <coneGeometry args={[1, 1, 4]} />
        <meshStandardMaterial color={roof} roughness={0.9} />
      </mesh>
      {beam(w, 0.18, 0, 0.1)}
      {beam(w, 0.18, 0, h / 2)}
      {beam(w, 0.18, 0, h - 0.1)}
      {[-w / 2 + 0.1, 0, w / 2 - 0.1].map((vx) => beam(0.18, h, vx, h / 2))}
      {beam(diag, 0.14, -w / 4, h * 0.25, ang)}
      {beam(diag, 0.14, w / 4, h * 0.75, -ang)}
      {[-w / 4, w / 4].flatMap((wx) =>
        [h * 0.27, h * 0.75].map((wy) => (
          <mesh key={`${wx}${wy}`} position={[wx, wy, d / 2 + 0.02]} material={glow}>
            <planeGeometry args={[0.8, 1]} />
          </mesh>
        )),
      )}
      {children}
    </group>
  );
}
