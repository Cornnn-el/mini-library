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
    swatch: ['#7b95d6', '#d69ab8', '#ffc08f', '#8a3b2e'],
  },
  {
    id: 'japan', name: 'Pink dawn',
    sky: ['#9aa6d0', '#f4b6c8', '#ffe3d2'], fog: { color: 0xf6d3d6, near: 12, far: 52 },
    light: { hemiSky: 0xffe1e6, hemiGround: 0x7a6a7a, hemi: 0.95, sun: 0xffd0b8, sunIntensity: 1.7, sunPos: [-10, 16, 12], lamp: 0xff9d4a, lampIntensity: 28 },
    groundTint: '#e6d2d6',
    walls: [0xe9d9c6, 0xd8c3a5, 0xf0e0d0, 0xc9b8a8, 0xe6cfc0, 0xd5c0b0], roof: 0x4b3b45,
    libraryWall: 0xf0e0d0, libraryRoof: 0xb5495b, signColor: '#7a2f3f',
    defaultBuildingName: 'Dojo',
    swatch: ['#9aa6d0', '#f4b6c8', '#ffe3d2', '#b5495b'],
  },
  {
    id: 'mediterranean', name: 'Bright noon',
    sky: ['#4f9be0', '#9fd0f5', '#e4f3ff'], fog: { color: 0xdcecf8, near: 30, far: 95 },
    light: { hemiSky: 0xcfe8ff, hemiGround: 0xd8c8a8, hemi: 1.2, sun: 0xfff2d8, sunIntensity: 2.8, sunPos: [-6, 30, 8], lamp: 0xffe2a8, lampIntensity: 6 },
    groundTint: '#fff1d6',
    walls: [0xf4f1ea, 0xe8eef5, 0xffffff, 0xcfe0f0, 0xf1e8d8, 0xdce9f5], roof: 0x3a78b8,
    libraryWall: 0xffffff, libraryRoof: 0x2b63a8, signColor: '#1f4f8f',
    defaultBuildingName: 'Biblioteca',
    swatch: ['#4f9be0', '#e4f3ff', '#ffffff', '#3a78b8'],
  },
];

export const themeFor = (id?: string | null): Theme => THEMES.find((t) => t.id === id) ?? THEMES[0];
