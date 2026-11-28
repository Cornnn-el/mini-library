import { useLayoutEffect, useEffect, type RefObject } from 'react';
import { PLAYER, prefersReducedMotion } from '../config';

// Module-level so the angle survives the disc unmounting (library mode).
const spin = { angle: 0, vel: 0, target: 0, last: 0, raf: 0 };

/**
 * Rotates `el` with an angular velocity that eases toward 33 rpm (playing) or 0 (paused).
 * The rAF loop only runs while the disc is moving.
 */
export function useSpin(el: RefObject<HTMLElement | null>, playing: boolean) {
  useLayoutEffect(() => {
    if (el.current) el.current.style.transform = `rotate(${spin.angle}deg)`;
  }, [el]);

  useEffect(() => {
    const reduced = prefersReducedMotion();
    spin.target = (playing ? (reduced ? PLAYER.rpmReduced : PLAYER.rpm) : 0) * 6; // deg/s
    if (reduced) spin.vel = spin.target; // no spin-up or slow-down
    const tick = (t: number) => {
      const dt = Math.min(0.1, (t - spin.last) / 1000);
      spin.last = t;
      spin.vel += (spin.target - spin.vel) * (1 - Math.exp(-dt / PLAYER.spinTau));
      spin.angle = (spin.angle + spin.vel * dt) % 360;
      if (el.current) el.current.style.transform = `rotate(${spin.angle}deg)`;
      if (spin.target === 0 && Math.abs(spin.vel) < 0.3) { spin.vel = 0; spin.raf = 0; return; }
      spin.raf = requestAnimationFrame(tick);
    };
    if (!spin.raf && (spin.target > 0 || spin.vel > 0)) {
      spin.last = performance.now();
      spin.raf = requestAnimationFrame(tick);
    }
  }, [el, playing]);

  useEffect(() => () => { cancelAnimationFrame(spin.raf); spin.raf = 0; }, []);
}
