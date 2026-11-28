import { Component, type ReactNode } from 'react';
import { useApp } from '../store/app';

/** Catches a failed GLB load and shows a capsule placeholder plus a visible message. */
export class ModelBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() {
    useApp.getState().setNotice('character.glb failed to load. Put it at public/models/character.glb.');
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <mesh position-y={0.65} castShadow>
        <capsuleGeometry args={[0.35, 0.6, 4, 12]} />
        <meshStandardMaterial color={0x2f7f86} roughness={0.9} />
      </mesh>
    );
  }
}
