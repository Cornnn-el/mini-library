import { ROAD_MAX_SLOPE_DEG } from '../../config';

const rad = (d: number) => (d * Math.PI) / 180;
/** Cosine of the steepest slope that may carry road material. */
export const ROAD_MIN_NY = Math.cos(rad(ROAD_MAX_SLOPE_DEG));
/** The road weight fades out over this much normal.y, reaching exactly 0 at ROAD_MAX_SLOPE_DEG. */
export const ROAD_FADE_NY = 0.02;

const smoothstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** How much road material (cobbles, flagstones, plaza paving) a surface with normal.y = ny may show: 0 at or beyond ROAD_MAX_SLOPE_DEG, 1 on gentle ground. */
export const roadWeight = (ny: number): number => smoothstep(ROAD_MIN_NY, ROAD_MIN_NY + ROAD_FADE_NY, ny);

/** The same function as GLSL, spliced into the ground shader. */
export const ROAD_WEIGHT_GLSL = `smoothstep(${ROAD_MIN_NY.toFixed(6)}, ${(ROAD_MIN_NY + ROAD_FADE_NY).toFixed(6)}, ny)`;
