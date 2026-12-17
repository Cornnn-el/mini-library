/**
 * Mounting slots on the facade of each med house model, read off the GLB meshes by facadeDerive.ts (facadeSlots.test.ts checks them against the files;
 * regenerate when the kit changes). Each slot is [x, y, width]: x across the facade from its centre, y the height of the kit's origin, width the
 * opening or wall spot it belongs to. balcony: upper-floor windows and doors; awning: ground-floor windows, doors and shop fronts; lantern: beside the
 * door; sign: hanging-sign spots beside the door; plaque: blank wall between upper windows. Every slot is clear of the HOUSE_FRONT boxes.
 */
import type { FacadeSlots } from '../layouts/types';

export const FACADE_SLOTS: FacadeSlots = {
  house_med_a: {balcony: [[-1.7,8.65,1.06],[1.7,8.65,1.06]],awning: [[0,2.45,1.3]],lantern: [[-1.2,2.4,0.6],[-1.2,1.3,0.6],[1.2,2.4,0.6],[1.2,1.3,0.6]],sign: [],plaque: [[0,8.65,1.22]]},
  house_med_b: {balcony: [[-2.2,6.3,1.11],[0,6.3,1.11],[2.2,6.3,1.11]],awning: [],lantern: [[1.1,1.4,0.6]],sign: [],plaque: []},
  house_med_c: {balcony: [[-2,3.3,1.11],[2,3.3,1.11],[-2,6,1.11],[0,6,1.11],[2,6,1.11]],awning: [[1.8,2.35,1.1],[-1.8,2.45,1.2]],lantern: [[-2.95,2.4,0.6],[-2.95,1.3,0.6],[-0.65,2.4,0.6],[-0.65,1.3,0.6]],sign: [],plaque: []},
  house_med_d: {balcony: [[-1.2,5.9,0.85],[1.2,5.9,0.85],[-1.2,8.4,0.85],[1.2,8.4,0.85]],awning: [[-1,2.35,1.2]],lantern: [[0.15,2.4,0.6],[0.15,1.3,0.6]],sign: [],plaque: []},
  house_med_e: {balcony: [],awning: [],lantern: [],sign: [],plaque: []},
  house_med_f: {balcony: [[-2.2,3.3,1.11],[2.2,3.3,1.11]],awning: [[-2.2,2.45,0.95],[2.2,2.45,0.95],[0,2.35,1.3]],lantern: [[-1.2,2.4,0.6],[-1.2,1.3,0.6],[1.2,2.4,0.6],[1.2,1.3,0.6]],sign: [[-1.65,2.45,1.4],[1.65,2.45,1.4]],plaque: []},
  house_arch_row: {balcony: [[-1.3,6.1,0.85],[0,6.1,0.83],[1.3,6.1,0.85]],awning: [[0,2.45,1.3]],lantern: [[-1.2,2.5,0.6],[-1.2,1.4,0.6],[1.2,2.5,0.6],[1.2,1.4,0.6]],sign: [[-1.65,2.45,1.4],[1.65,2.45,1.4]],plaque: []},
  house_cottage_row: {balcony: [],awning: [],lantern: [[0.2,1.1,0.6],[2.4,1.1,0.6]],sign: [],plaque: []},
  house_med_a_row: {balcony: [[-1.7,8.65,1.06],[1.7,8.65,1.06]],awning: [[0,2.45,1.3]],lantern: [[-1.2,2.4,0.6],[-1.2,1.3,0.6],[1.2,2.4,0.6],[1.2,1.3,0.6]],sign: [],plaque: [[0,8.65,1.22]]},
  house_med_b_row: {balcony: [[-2.2,6.3,1.11],[0,6.3,1.11],[2.2,6.3,1.11]],awning: [],lantern: [[1.1,1.4,0.6]],sign: [],plaque: []},
  house_med_c_row: {balcony: [[-2,3.3,1.11],[2,3.3,1.11],[-2,6,1.11],[0,6,1.11],[2,6,1.11]],awning: [[1.8,2.35,1.1],[-1.8,2.45,1.2]],lantern: [[-2.95,2.4,0.6],[-2.95,1.3,0.6],[-0.65,2.4,0.6],[-0.65,1.3,0.6]],sign: [],plaque: []},
  house_med_d_row: {balcony: [[-1.2,5.9,0.85],[1.2,5.9,0.85],[-1.2,8.4,0.85],[1.2,8.4,0.85]],awning: [[-1,2.35,1.2]],lantern: [[0.15,2.4,0.6],[0.15,1.3,0.6]],sign: [],plaque: []},
  house_med_e_row: {balcony: [],awning: [],lantern: [],sign: [],plaque: []},
  house_med_f_row: {balcony: [[-2.2,3.3,1.11],[2.2,3.3,1.11]],awning: [[-2.2,2.45,0.95],[2.2,2.45,0.95],[0,2.35,1.3]],lantern: [[-1.2,2.4,0.6],[-1.2,1.3,0.6],[1.2,2.4,0.6],[1.2,1.3,0.6]],sign: [[-1.65,2.45,1.4],[1.65,2.45,1.4]],plaque: []},
};
