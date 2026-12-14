import { Color, type Material, type MeshStandardMaterial } from 'three';
import type { Theme } from '../../themes/themes';
import { ROOF_VARIANTS } from './generate';

export interface MatVars { wall: number; roof: number; library: boolean }

type Accent = keyof Theme['accents'];
const ACCENTS: Accent[] = ['door', 'trim', 'timber', 'brick', 'stone', 'foliage', 'cloth', 'gilt', 'moss', 'lantern'];

/**
 * One material per (name, wall/roof variant), shared by every house that uses it.
 * Recoloring after a theme change only touches these few materials, never the meshes.
 */
export class MaterialBank {
  private mats = new Map<string, MeshStandardMaterial>();
  private base = new Map<string, Color>();

  static key(name: string, v: MatVars): string {
    if (name === 'wall') return `wall:${v.library ? 'lib' : v.wall}`;
    if (name === 'shutter') return `shutter:${v.roof % ROOF_VARIANTS}`; // green, teal or deep blue, picked per house
    if (name === 'roof') return `roof:${v.library ? 'lib' : v.roof % ROOF_VARIANTS}`;
    return name;
  }

  get size() { return this.mats.size; }

  get(src: Material, v: MatVars): MeshStandardMaterial {
    const key = MaterialBank.key(src.name, v);
    let m = this.mats.get(key);
    if (!m) {
      m = (src as MeshStandardMaterial).clone();
      m.name = key;
      this.mats.set(key, m);
      this.base.set(key, m.color.clone());
    }
    return m;
  }

  applyTheme(theme: Theme) {
    for (const [key, m] of this.mats) {
      const [name, idx] = key.split(':');
      if (name === 'wall') m.color.setHex(idx === 'lib' ? theme.libraryWall : theme.kitWalls[Number(idx) % theme.kitWalls.length]);
      else if (name === 'roof') m.color.setHex(idx === 'lib' ? theme.libraryRoof : theme.kitRoofs[Number(idx) % theme.kitRoofs.length]);
      else if (name === 'shutter') { if (theme.shutters) m.color.setHex(theme.shutters[Number(idx) % theme.shutters.length]); else m.color.copy(this.base.get(key)!); }
      else if (name === 'glass_glow') {
        m.emissive.setHex(theme.light.lamp);
        m.emissiveIntensity = theme.glow;
      } else if (ACCENTS.includes(name as Accent)) {
        if (name === 'lantern') { m.emissive.setHex(theme.accents.lantern ?? 0); m.emissiveIntensity = theme.lanternGlow; }
        const hex = theme.accents[name as Accent];
        if (hex === undefined) m.color.copy(this.base.get(key)!); else m.color.setHex(hex);
      }
      m.needsUpdate = false;
    }
  }

  dispose() { for (const m of this.mats.values()) m.dispose(); this.mats.clear(); }
}
