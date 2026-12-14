import { describe, expect, it } from 'vitest';
import { FOG, LIGHT, SKY } from '../config';
import { COLLIDERS, HOUSES, themedHouses } from '../world/layout';
import { THEMES, themeFor } from './themes';

describe('themes', () => {
  it('ships german, japan and mediterranean with the sign names from the spec', () => {
    expect(THEMES.map((t) => t.id)).toEqual(['german', 'japan', 'mediterranean']);
    expect(themeFor('german').defaultBuildingName).toBe('Bibliothek');
    expect(themeFor('japan').defaultBuildingName).toBe('Dojo');
    expect(themeFor('mediterranean').defaultBuildingName).toBe('Biblioteca');
  });
  it('german is exactly the current sunset', () => {
    const t = themeFor('german');
    expect(t.sky).toEqual([...SKY]);
    expect(t.fog).toEqual({ color: FOG.color, near: FOG.near, far: FOG.far });
    expect(t.light.sun).toBe(LIGHT.sun);
    expect(t.light.sunIntensity).toBe(LIGHT.sunIntensity);
    expect(t.light.hemiSky).toBe(LIGHT.hemiSky);
    expect(t.light.hemiGround).toBe(LIGHT.hemiGround);
    expect(t.light.hemi).toBe(LIGHT.hemi);
  });
  it('every theme is complete', () => {
    for (const t of THEMES) {
      expect(t.sky).toHaveLength(3);
      t.sky.forEach((c) => expect(c).toMatch(/^#[0-9a-f]{6}$/i));
      expect(t.walls).toHaveLength(6);
      expect(t.swatch.length).toBeGreaterThanOrEqual(3);
      expect(t.groundTint).toMatch(/^#[0-9a-f]{6}$/i);
      expect(t.name.length).toBeGreaterThan(2);
      expect(t.fog.far).toBeGreaterThan(t.fog.near);
    }
  });
  it('an unknown id falls back to german', () => {
    expect(themeFor('nope').id).toBe('german');
    expect(themeFor(undefined).id).toBe('german');
  });
  it('the three themes look different', () => {
    const skies = new Set(THEMES.map((t) => t.sky.join()));
    expect(skies.size).toBe(3);
  });
  it('themedHouses recolors the street but never moves a house', () => {
    const j = themedHouses(themeFor('japan'));
    expect(j).toHaveLength(HOUSES.length);
    j.forEach((h, i) => {
      expect([h.x, h.z, h.rotY, h.w, h.d, h.h]).toEqual([HOUSES[i].x, HOUSES[i].z, HOUSES[i].rotY, HOUSES[i].w, HOUSES[i].d, HOUSES[i].h]);
      expect(h.roof).toBe(themeFor('japan').roof);
      expect(themeFor('japan').walls).toContain(h.wall);
    });
    expect(COLLIDERS).toHaveLength(HOUSES.length + 1);
  });
  it('german themedHouses equals the original houses', () => {
    expect(themedHouses(themeFor('german'))).toEqual(HOUSES);
  });
});

describe('theme to layout and kit set', () => {
  it('maps every theme to its town layout and only the kit files that layout needs', () => {
    expect(themeFor('german')).toMatchObject({ layoutId: 'german', kitSet: 'german' });
    expect(themeFor('japan')).toMatchObject({ layoutId: 'asia', kitSet: 'asia' });
    expect(themeFor('mediterranean')).toMatchObject({ layoutId: 'med', kitSet: 'med' });
  });
  it('the Italian kit set loads shared + props + town + rows and nothing else', async () => {
    const { KIT_SETS } = await import('../world/town/kitSets');
    expect(KIT_SETS.med.files).toEqual(['kit_shared.glb', 'kit_med_props.glb', 'kit_med.glb', 'kit_med_rows.glb']);
  });
  it('every layout id has a layout whose own kit set matches the theme', async () => {
    const { LAYOUTS } = await import('../world/layouts');
    for (const t of THEMES) expect(LAYOUTS[t.layoutId].kitSet ?? 'german').toBe(t.kitSet);
  });
});
