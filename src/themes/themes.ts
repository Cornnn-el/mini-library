import { FOG, LIGHT, SKY } from '../config';
import type { ProxyStyle } from '../sea/proxy';
import type { KitSetId } from '../world/town/kitSets';

export interface Theme {
  id: string;
  name: string;
  /** which town layout this theme builds (layouts are data files in world/layouts) */
  layoutId: 'german' | 'asia';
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
  ground: { road: 'cobble' | 'flag'; rock: string; moss: string };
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
    id: 'mediterranean', name: 'Bright noon', layoutId: 'german', kitSet: 'german', proxyPeak: 42, proxyStyle: 'mediterranean',
    sky: ['#4f9be0', '#9fd0f5', '#e4f3ff'], fog: { color: 0xdcecf8, near: 24, far: 78 },
    light: { hemiSky: 0xcfe8ff, hemiGround: 0xd8c8a8, hemi: 1.2, sun: 0xfff2d8, sunIntensity: 2.8, sunPos: [-6, 30, 8], lamp: 0xffe2a8, lampIntensity: 6 },
    groundTint: '#fff1d6',
    walls: [0xf4f1ea, 0xe8eef5, 0xffffff, 0xcfe0f0, 0xf1e8d8, 0xdce9f5], roof: 0x3a78b8,
    libraryWall: 0xffffff, libraryRoof: 0x2b63a8, signColor: '#1f4f8f',
    defaultBuildingName: 'Biblioteca',
    kitWalls: [0xffffff, 0xf4f1ea, 0xe8eef5, 0xf1e8d8, 0xdce9f5], kitRoofs: [0x3a78b8, 0x2b63a8, 0xc4673f], accents: { door: 0x2b63a8, trim: 0xffffff },
    water: 0x3f9bd0, cobble: '#fff1d6', grass: '#bcb978', glow: 0.2, lanternGlow: 0, ground: { road: 'cobble', rock: '#8c8478', moss: '#8a9560' }, shafts: false,
    swatch: ['#4f9be0', '#e4f3ff', '#ffffff', '#3a78b8'],
  },
];

export const themeFor = (id?: string | null): Theme => THEMES.find((t) => t.id === id) ?? THEMES[0];
