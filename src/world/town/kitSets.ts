import { KIT_GERMAN, type KitFile, type KitTable } from './kitMeta';
import { KIT_ASIA } from './kitMetaAsia';
import { KIT_MED } from './kitMetaMed';

/** Which GLB files and which contract table a town (or the open sea) needs. Only the active set is ever loaded. */
export type KitSetId = 'german' | 'asia' | 'med' | 'sea';
export interface KitSet { files: readonly string[]; table: KitTable; fileIds: readonly KitFile[] }

const sharedOnly = Object.fromEntries(Object.entries(KIT_GERMAN).filter(([, m]) => m.file === 'shared'));

export const KIT_SETS: Record<KitSetId, KitSet> = {
  german: { files: ['kit_shared.glb', 'kit_german.glb', 'kit_german_rows.glb'], fileIds: ['shared', 'german', 'rows'], table: KIT_GERMAN },
  asia: { files: ['kit_shared.glb', 'kit_asia_props.glb', 'kit_asia.glb', 'kit_asia_rows.glb'], fileIds: ['shared', 'asia_props', 'asia', 'asia_rows'], table: KIT_ASIA },
  med: { files: ['kit_shared.glb', 'kit_med_props.glb', 'kit_med.glb', 'kit_med_rows.glb'], fileIds: ['shared', 'med_props', 'med', 'med_rows'], table: KIT_MED },
  sea: { files: ['kit_shared.glb'], fileIds: ['shared'], table: sharedOnly },
};
