import type { TownLayout } from './types';
import { ASIA_LAYOUT } from './asia';
import { GERMAN_LAYOUT } from './german';
import { MED_LAYOUT } from './med';

export type LayoutId = 'german' | 'asia' | 'med';
export const LAYOUTS: Record<LayoutId, TownLayout> = { german: GERMAN_LAYOUT, asia: ASIA_LAYOUT, med: MED_LAYOUT };
