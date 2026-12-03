import { FOG, LIGHT, SKY } from '../config';

export interface Theme {
  id: string;
  name: string;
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
  accents: Partial<Record<'door' | 'trim' | 'timber' | 'brick' | 'stone' | 'foliage' | 'cloth' | 'gilt', number>>;
  /** Water plane and cobble/grass tint of the generated ground. */
  water: number;
  cobble: string;
  grass: string;
  /** Window and lantern glow (emissive intensity of glass_glow). */
  glow: number;
  /** Colors shown on the picker card. */
  swatch: string[];
}

export const THEMES: Theme[] = [
  {
    id: 'german', name: 'Sunset street',
    sky: [...SKY], fog: { color: FOG.color, near: FOG.near, far: FOG.far },
    light: { hemiSky: LIGHT.hemiSky, hemiGround: LIGHT.hemiGround, hemi: LIGHT.hemi, sun: LIGHT.sun, sunIntensity: LIGHT.sunIntensity, sunPos: [...LIGHT.sunPos], lamp: LIGHT.lamp, lampIntensity: LIGHT.lampIntensity },
    groundTint: '#ffffff',
    walls: [0xf2c14e, 0x7fb89a, 0xd9c9a8, 0x9bb6d3, 0xe8a07a, 0xc8d98a], roof: 0x8a3b2e,
    libraryWall: 0xe3cf9e, libraryRoof: 0x2f6f76, signColor: '#245f67',
    defaultBuildingName: 'Bibliothek',
    kitWalls: [0xf1e6cf, 0xf2c6a0, 0xe59a85, 0xb5c9a3, 0xf2d98a], kitRoofs: [0x9a4533, 0xc2683f, 0x4f5a66], accents: {},
    water: 0x4c6b8a, cobble: '#ffffff', grass: '#9bb86e', glow: 1.6,
    swatch: ['#7b95d6', '#d69ab8', '#ffc08f', '#8a3b2e'],
  },
  {
    id: 'japan', name: 'Pink dawn',
    sky: ['#9aa6d0', '#f4b6c8', '#ffe3d2'], fog: { color: 0xf6d3d6, near: 14, far: 52 },
    light: { hemiSky: 0xffe1e6, hemiGround: 0x7a6a7a, hemi: 0.95, sun: 0xffd0b8, sunIntensity: 1.7, sunPos: [-10, 16, 12], lamp: 0xff9d4a, lampIntensity: 28 },
    groundTint: '#e6d2d6',
    walls: [0xe9d9c6, 0xd8c3a5, 0xf0e0d0, 0xc9b8a8, 0xe6cfc0, 0xd5c0b0], roof: 0x4b3b45,
    libraryWall: 0xf0e0d0, libraryRoof: 0xb5495b, signColor: '#7a2f3f',
    defaultBuildingName: 'Dojo',
    kitWalls: [0xf0e0d0, 0xe9d3c0, 0xf3d6d6, 0xd8c8b8, 0xe6cfc0], kitRoofs: [0x4b3b45, 0x6a4d5c, 0x8c5a68], accents: { door: 0x9b3b4b, foliage: 0xe8a0b4 },
    water: 0x8fa6c4, cobble: '#e6d2d6', grass: '#b4bd86', glow: 1.1,
    swatch: ['#9aa6d0', '#f4b6c8', '#ffe3d2', '#b5495b'],
  },
  {
    id: 'mediterranean', name: 'Bright noon',
    sky: ['#4f9be0', '#9fd0f5', '#e4f3ff'], fog: { color: 0xdcecf8, near: 24, far: 78 },
    light: { hemiSky: 0xcfe8ff, hemiGround: 0xd8c8a8, hemi: 1.2, sun: 0xfff2d8, sunIntensity: 2.8, sunPos: [-6, 30, 8], lamp: 0xffe2a8, lampIntensity: 6 },
    groundTint: '#fff1d6',
    walls: [0xf4f1ea, 0xe8eef5, 0xffffff, 0xcfe0f0, 0xf1e8d8, 0xdce9f5], roof: 0x3a78b8,
    libraryWall: 0xffffff, libraryRoof: 0x2b63a8, signColor: '#1f4f8f',
    defaultBuildingName: 'Biblioteca',
    kitWalls: [0xffffff, 0xf4f1ea, 0xe8eef5, 0xf1e8d8, 0xdce9f5], kitRoofs: [0x3a78b8, 0x2b63a8, 0xc4673f], accents: { door: 0x2b63a8, trim: 0xffffff },
    water: 0x3f9bd0, cobble: '#fff1d6', grass: '#bcb978', glow: 0.2,
    swatch: ['#4f9be0', '#e4f3ff', '#ffffff', '#3a78b8'],
  },
];

export const themeFor = (id?: string | null): Theme => THEMES.find((t) => t.id === id) ?? THEMES[0];
