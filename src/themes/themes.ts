import { FOG, LIGHT, SKY } from '../config';
import type { ProxyStyle } from '../sea/proxy';
import type { KitSetId } from '../world/town/kitSets';

export interface Theme {
  id: string;
  name: string;
  /** which town layout this theme builds (layouts are data files in world/layouts) */
  layoutId: 'german' | 'asia' | 'med';
  /** which kit GLB files that layout needs; only this set is loaded while the island is open */
  kitSet: KitSetId;
  /** height of the island silhouette seen from the sea (m at the peak) */
  proxyPeak: number;
  /** which silhouette the island has at sea: german hill, terraced Asian hill, Mediterranean cliff, or a plain recolored one */
  proxyStyle: ProxyStyle;
  /** Sky gradient, top to horizon. */
  sky: [string, string, string];
  fog: { color: number; near: number; far: number };
  light: { hemiSky: number; hemiGround: number; hemi: number; sun: number; sunIntensity: number; sunPos: [number, number, number]; lamp: number; lampIntensity: number };
  /** Multiplies the cobblestone texture. '#ffffff' leaves it as it is. */
  groundTint: string;
  /** Six wall colors for the street houses. */
  walls: [number, number, number, number, number, number];
  roof: number;
  libraryWall: number;
  libraryRoof: number;
  /** Sign board color behind the building name. */
  signColor: string;
  defaultBuildingName: string;
  /** Kit recoloring by material name: 5 wall colors, 3 roof colors, accents for other named materials. */
  kitWalls: number[];
  kitRoofs: number[];
  /** shutter colors, picked per house (kits with a `shutter` material only) */
  shutters?: number[];
  accents: Partial<Record<'door' | 'trim' | 'timber' | 'brick' | 'stone' | 'foliage' | 'cloth' | 'gilt' | 'moss' | 'lantern', number>>;
  /** Water plane and cobble/grass tint of the generated ground. */
  water: number;
  cobble: string;
  grass: string;
  /** Window and lantern glow (emissive intensity of glass_glow). */
  glow: number;
  /** emissive strength of the `lantern` material (paper and red lanterns) */
  lanternGlow: number;
  /** Ground look: road material ('cobble' cobbles, 'flag' dark flagstones), cliff rock and moss tints. */
  ground: { road: 'cobble' | 'flag'; rock: string; moss: string; /** tint of the herringbone squares (promenade, piazza, forecourts); the cobble tint when absent */ plaza?: string };
  /** Soft additive light shafts under the canopy (Asia town only). */
  shafts: boolean;
  /** Colors shown on the picker card. */
  swatch: string[];
}

export const THEMES: Theme[] = [
  {
    id: 'german', name: 'Sunset street', layoutId: 'german', kitSet: 'german', proxyPeak: 20, proxyStyle: 'german',
    sky: [...SKY], fog: { color: FOG.color, near: FOG.near, far: FOG.far },
    light: { hemiSky: LIGHT.hemiSky, hemiGround: LIGHT.hemiGround, hemi: LIGHT.hemi, sun: LIGHT.sun, sunIntensity: LIGHT.sunIntensity, sunPos: [...LIGHT.sunPos], lamp: LIGHT.lamp, lampIntensity: LIGHT.lampIntensity },
    groundTint: '#ffffff',
    walls: [0xf2c14e, 0x7fb89a, 0xd9c9a8, 0x9bb6d3, 0xe8a07a, 0xc8d98a], roof: 0x8a3b2e,
    libraryWall: 0xe3cf9e, libraryRoof: 0x2f6f76, signColor: '#245f67',
    defaultBuildingName: 'Bibliothek',
    kitWalls: [0xf1e6cf, 0xf2c6a0, 0xe59a85, 0xb5c9a3, 0xf2d98a], kitRoofs: [0x9a4533, 0xc2683f, 0x4f5a66], accents: {},
    water: 0x4c6b8a, cobble: '#ffffff', grass: '#9bb86e', glow: 1.6, lanternGlow: 0, ground: { road: 'cobble', rock: '#7d7366', moss: '#6f8a4e' }, shafts: false,
    swatch: ['#7b95d6', '#d69ab8', '#ffc08f', '#8a3b2e'],
  },
  {
    id: 'japan', name: 'Misty morning', layoutId: 'asia', kitSet: 'asia', proxyPeak: 38, proxyStyle: 'asia',
    sky: ['#aebfb4', '#cfdac6', '#f4e8b8'], fog: { color: 0xbccbbd, near: 14, far: 58 },
    light: { hemiSky: 0xc8e4d0, hemiGround: 0x56684f, hemi: 1.05, sun: 0xffdfa0, sunIntensity: 1.8, sunPos: [-16, 11, 9], lamp: 0xffb25e, lampIntensity: 16 },
    groundTint: '#a3a8a3',
    walls: [0xf0e8d4, 0xcfc6b2, 0xf4f2ea, 0xe3dcc6, 0xc9c1ae, 0xdad2bd], roof: 0x6c7378,
    libraryWall: 0xf0e8d4, libraryRoof: 0x3f444a, signColor: '#3d4a3a',
    defaultBuildingName: 'Dojo',
    kitWalls: [0xf0e8d4, 0xcfc6b2, 0xf4f2ea, 0xe3dcc6, 0xc9c1ae],
    kitRoofs: [0x6c7378, 0x58687a, 0x3f444a],
    accents: { door: 0x5a3a2a, timber: 0x4a3426, brick: 0x8a8e90, trim: 0x9a4a3a, stone: 0x9a9b94, foliage: 0x4f7d3c, cloth: 0xe6dfcb, gilt: 0xb99a5a, moss: 0x5f8a45, lantern: 0xc8402a },
    water: 0x6f8f8a, cobble: '#8d918f', grass: '#6f9a52', glow: 1.0, lanternGlow: 0.9,
    ground: { road: 'flag', rock: '#7b7d74', moss: '#5f8a45' }, shafts: true,
    swatch: ['#aebfb4', '#f4e8b8', '#5f8a45', '#c8402a'],
  },
  {
    id: 'mediterranean', name: 'Bright noon', layoutId: 'med', kitSet: 'med', proxyPeak: 42, proxyStyle: 'mediterranean',
    sky: ['#2f86dc', '#79bdf0', '#dff0fb'], fog: { color: 0xe4f1fa, near: 60, far: 110 },
    light: { hemiSky: 0xd4e8ff, hemiGround: 0xeed6a8, hemi: 1.35, sun: 0xfff0d0, sunIntensity: 3.2, sunPos: [-14, 26, 10], lamp: 0xffe2a8, lampIntensity: 5 },
    groundTint: '#fff1d6',
    walls: [0xf6c9a8, 0xf6e08a, 0xf2b5c4, 0xee9a82, 0xf5ecd2, 0x9ccbe8], roof: 0xc4673f,
    libraryWall: 0xf8f0dc, libraryRoof: 0xb95a3a, signColor: '#1f4f8f',
    defaultBuildingName: 'Biblioteca',
    // peach, soft yellow, pink, salmon, cream, sky blue, lavender, mint; terracotta roofs; green, teal and deep blue shutters
    kitWalls: [0xf6c9a8, 0xf6e08a, 0xf2b5c4, 0xee9a82, 0xf5ecd2, 0x9ccbe8, 0xc9b8e6, 0xb4e0c4],
    kitRoofs: [0xc4673f, 0xb2523a, 0xd07a4c], shutters: [0x3f7d58, 0x2f8a8a, 0x23468f],
    accents: { trim: 0xf4eee0 },
    water: 0x2f9bd8, cobble: '#e8aa86', grass: '#a8a864', glow: 0.35, lanternGlow: 0, ground: { road: 'cobble', rock: '#d4bf9a', moss: '#8a9560', plaza: '#fff0d2' }, shafts: false,
    swatch: ['#2f86dc', '#f6c9a8', '#f6e08a', '#c4673f'],
  },
];

export const themeFor = (id?: string | null): Theme => THEMES.find((t) => t.id === id) ?? THEMES[0];
