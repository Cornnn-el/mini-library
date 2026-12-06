import type { TownLayout } from './types';
import { ASIA_LAYOUT } from './asia';
import { GERMAN_LAYOUT } from './german';

export type LayoutId = 'german' | 'asia';
export const LAYOUTS: Record<LayoutId, TownLayout> = { german: GERMAN_LAYOUT, asia: ASIA_LAYOUT };
