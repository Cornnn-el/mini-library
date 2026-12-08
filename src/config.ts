// All tunable numbers and colors live here.

export const MODEL_URL = `${import.meta.env.BASE_URL}models/character.glb`;
export const CHAR_SCALE = 1.4;
// Smooth the character's shading on load. Set false to keep the GLB's own normals.
export const SMOOTH_CHARACTER = true;
export const SMOOTH_ANGLE_DEG = 50; // edges sharper than this stay crisp

export const SPEED = 3.6;
export const RUN_MULT = 1.8;
export const PLAYER_RADIUS = 0.45;
export const TURN_RATE = 12;
export const ANIM_FADE = 0.2;
export const ENTER_RADIUS = 1.5;
/** Start of the fallback street (used only when the 3D kit fails to load). */
export const PLAYER_START = [0, 0, 12] as const;
export const BOUNDS = { minX: -10, maxX: 10, minZ: -30, maxZ: 16 };

/** Scales the whole town: kit models, colliders and lane offsets together. 1 = meters as modeled. */
export const KIT_SCALE = 1.0;
/** Last-resort clamp; walls and water keep the player far inside it. */
export const SAFE_BOUNDS = 130;
/** First-person view. The character is not scaled by KIT_SCALE, so these are plain meters. */
export const FP_EYE_HEIGHT = 1.5;
export const FP_FOV = 70;
export const FP_NEAR = 0.05;
/** Eye sits this far in front of the body center. Less than PLAYER_RADIUS so the eye stays clear of walls. */
export const FP_FORWARD = 0.12;
export const FP_MAX_PITCH_DEG = 80;
/** Seconds to ease between third and first person. */
export const VIEW_BLEND_SECONDS = 0.25;
/** Third person: most the camera may tilt up (degrees above the wanted pitch) to get around a wall. */
export const CAMERA_MAX_RAISE_DEG = 55;
/** The camera never gets closer to the player than this just to dodge a wall (it tilts up instead). */
export const CAMERA_MIN_CLEAR = 2.2;

export const CAMERA = {
  fov: 55,
  pitch: 0.42,
  dist: 7,
  minPitch: 0.1,
  maxPitch: 1.2,
  minDist: 3,
  maxDist: 14,
  lookHeight: 1.1,
  orbitSpeed: 0.005,
  pitchSpeed: 0.004,
  zoomSpeed: 0.01,
};

export const SKY = ['#7b95d6', '#d69ab8', '#ffc08f'] as const; // top, middle, horizon
export const FOG = { color: 0xf0b9a0, near: 18, far: 60 };
export const LIGHT = {
  hemiSky: 0xffd9c0,
  hemiGround: 0x6a5a7a,
  hemi: 1.0,
  sun: 0xffc8a0,
  sunIntensity: 2.2,
  sunPos: [-14, 20, 10] as const,
  shadowMap: 2048,
  /** Half-size of the sun shadow box that follows the player (m). */
  shadowHalf: 22,
  lampLights: 4,
  lamp: 0xffc070,
  lampIntensity: 18,
};

export const FADE_MS = 500;
export const FADE_MS_REDUCED = 120;
export const prefersReducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export const SAVE_DEBOUNCE_MS = 600;

// Music player
export const PLAYER = {
  rpm: 33,
  rpmReduced: 3, // reduced-motion: slow constant turn, no spin-up
  spinTau: 0.3, // seconds; ~1s to reach full speed or stop
  defaultVolume: 0.7,
  saveEveryMs: 3000, // how often the playback position is saved while playing
  coverMax: 600, // px, covers are downscaled before storing
  fallbackPalette: ['#efe9dc', '#9ec3e8'] as [string, string],
};

// Language tracker
export const TRACKER = {
  rowHeight: 58, // px, fixed so the vocab list can be virtualized
  overscan: 8,
  csvPreviewRows: 50,
  speechRate: 0.85, // a bit slower than normal, for a beginner
  hintMs: 6000, // how long small hints stay on screen
};

/** Defaults for the settings row. Used by the Review tab (4B) and Progress tab (4C). */
export const SETTINGS_DEFAULTS = {
  newPerDay: 10,
  maxReviewsPerDay: 100,
  desiredRetention: 0.9,
  lenientUmlaut: true,
  rolloverHour: 4,
  autoplayAudio: false,
  dailyGoal: 20,
};

/** Review session tunables. */
export const REVIEW = {
  learnAheadMin: 20,   // learning cards due within this many minutes stay in the session
  ratingGuardMs: 250,  // ignore rating keys right after the answer appears (double-press protection)
  maxUndo: 20,
  maxCardMs: 600_000,  // longest time recorded for one card
  freeSizes: [10, 20, 50, 0] as const, // 0 = all
} as const;

/** Backup / restore tunables. */
export const BACKUP = {
  reminderDays: 7,          // show the reminder dot when the last backup is older than this
  readChunk: 1 << 20,       // bytes read from a stored file per step while exporting
  flushBytes: 8 << 20,      // gather this much zip output before handing it to a Blob
  batchRows: 500,           // rows read per step while exporting tables
  maxZipBytes: 3_900_000_000, // fflate writes classic zip (no zip64): stay below 4 GB
} as const;

// ---- Phase 9A-1: the archipelago and the sea ----
/** Islands that fit on the ring (slots 0..7, one every 45 degrees). */
export const MAX_ISLANDS = 8;
/** Distance from the sea center (0,0) to each island's center. */
export const ISLAND_RING_RADIUS = 240;
/** Meters of beach added to the town's half-width when measuring the circular shore collider. */
export const SHORE_MARGIN = 2;
/** The pier's dock zone (glowing ring) sits this far beyond the pier tip. */
export const DOCK_ZONE_OFFSET = 13;
export const DOCK_ZONE_RADIUS = 7;
/** Boarding circle at the pier tip of a town: how far inside the tip its center is, and how close the player must be. */
export const BOARD_INSET = 1.4;
export const BOARD_RADIUS = 1.2;
/** Boat model: the kit rowboat scaled up so the 1.7 m character fits. */
export const BOAT_SCALE = 1.5;
export const BOAT = {
  maxSpeed: 9,       // m/s
  boostSpeed: 14,    // m/s with Shift
  reverseSpeed: 3.5, // m/s backwards
  accel: 4,          // m/s^2 while the throttle is held
  drag: 0.5,         // 1/s, speed bleeds off with no throttle
  lateralDamp: 2.4,  // 1/s, sideways drift dies quickly (water grips the keel)
  turnRest: 0.55,    // rad/s at rest: a slow pivot
  turnFast: 1.5,     // rad/s at turnFullAt
  turnFullAt: 6,     // m/s
  yawSmooth: 5,      // 1/s, how fast the turn rate follows the keys (momentum)
  radius: 1.8,       // m, collision circle against shores
} as const;
export const SEA = {
  fogNear: 150,
  fogFar: 900,
  cameraFar: 1700,
  /** Beyond softLimit the boat slows and is pushed back; hardLimit is never crossed. */
  softLimit: 400,
  hardLimit: 470,
  /** Gap between the dock zone edge and where the boat appears after setting sail. */
  departGap: 4,
  /** Chase camera. */
  camDist: 12, camMinDist: 6, camMaxDist: 30, camPitch: 0.3,
  recenterDelay: 1.5, // s without dragging before the camera swings back behind the boat
  recenterRate: 0.9,  // 1/s
  /** Island name labels fade in inside this distance (m) to the dock. */
  labelFade: 120,
  /** Boat sits this high above the water line at rest, and the character stands on its floor. */
  deckY: 0.32,
} as const;

/** Terrain (9B-2a). Heights are world meters; the German town has no terrain section and stays flat at y = 0. */
export const SEA_LEVEL = -0.35;
/** Ground below SEA_LEVEL + this is water or shore and cannot be walked on. */
export const SHORE_BAND = 0.1;
export const MAX_SLOPE_DEG = 35;
/** A height jump bigger than this inside one movement sub-step blocks like a wall. */
export const STEP_UP_MAX = 0.5;
/** Walking speed is multiplied by 1 - SLOPE_SPEED * slope (slope = rise/run along the move), kept within +-10 %. */
export const SLOPE_SPEED = 0.12;
/** Player height smoothing time (critically damped, seconds). */
export const Y_SMOOTH_TIME = 0.08;
/** The camera stays at least this far above the ground. */
export const CAMERA_GROUND_CLEAR = 0.4;
/** A collider whose top is lower than the feet by more than this no longer blocks (a roof far below a terrace). */
export const COLLIDER_BELOW_TOL = 0.3;
export const STAIRS_DEFAULT = { rise: 0.18, tread: 0.35 } as const;
export const TERRAIN_MESH = { chunk: 16, coarse: 1, fine: 0.5, relief: 0.35, maxTriangles: 60000, skirt: 0.6 } as const;
/** Largest height difference (m) across a footprint for generated placements (houses hide a little under their stone skirt). */
export const TERRAIN_PLACE = { building: 0.5, wall: 1.2, prop: 0.9 } as const;

// ---- Phase 9B-2b ----
/** Width (m) of the near-vertical cut between a stairs ramp and the ground beside it. */
export const STAIR_SHOULDER = 0.6;
/** Road material (cobbles, flagstones) is never drawn on ground steeper than this. */
export const ROAD_MAX_SLOPE_DEG = 25;
/** Layouts with `canopy: true` keep the third-person camera at most this far above the player's feet. */
export const MAX_CAMERA_RISE = 4.5;

// ---- Phase 9A-2: uncharted island, theme blending at sea, sea polish ----
export const UNCHARTED = {
  /** Seconds the fog takes to lift and the chosen theme to fade in after an island is charted. */
  revealSeconds: 2,
  /** Seconds the uncharted island takes to fade in when it appears at a new slot. */
  appearSeconds: 1.5,
  /** Height of its low silhouette (m). */
  peak: 7,
  /** Soft fog clouds wrapped around it. */
  fogPuffs: 7,
  beacon: 0xdcefff,
} as const;
/** Sky, fog, light and water at sea blend toward the theme of the island the boat is near. */
export const SEA_BLEND = {
  /** Distance (m) to an island's dock where its theme starts to show, and where it is fully on. */
  farM: 220,
  nearM: 60,
  /** Only this many islands (the nearest ones) contribute to the blend. */
  maxContributors: 3,
} as const;
/** Cheap sea effects. Each can be switched off; all follow prefers-reduced-motion. */
export const SEA_FX = {
  wake: true,
  bowSplash: true,
  glints: true,
  birds: true,
  birdCount: 8,
  /** Birds stop animating while the smoothed frame time is above this (ms). */
  birdsMaxFrameMs: 22,
  /** Compass shows an arrow to the nearest dock when every dock is farther than this (m). */
  compassArrowFarM: 160,
} as const;
/** Open-sea look, used mid-archipelago before any island's theme shows through. */
export const NEUTRAL_SEA = {
  sky: ['#6f95bd', '#a9c6dd', '#dfe3d8'] as [string, string, string],
  fog: 0xc5d3dd,
  hemiSky: 0xd2e4f2, hemiGround: 0x6b7a86, hemi: 1.0,
  sun: 0xfff0d6, sunIntensity: 2.2, sunPos: [-20, 18, 12] as [number, number, number],
  water: 0x46789a,
} as const;
