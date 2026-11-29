import { CASES } from '../shared/constants';
import { GermanField } from '../shared/GermanField';
import type { Draft } from './model';

interface Props { d: Draft; set: (patch: Partial<Draft>) => void }

export function TypeFields({ d, set }: Props) {
  if (d.type === 'verb') {
    const v = d.verb;
    const up = (p: Partial<typeof v>) => set({ verb: { ...v, ...p } });
    const pr = (k: 'ich' | 'du' | 'er', x: string) => up({ praesens: { ...v.praesens, [k]: x } });
    return (
      <div className="tf">
        <fieldset className="radios">
          <legend className="lbl">Perfect tense helper</legend>
          {(['haben', 'sein', 'both'] as const).map((a) => (
            <label key={a}><input type="radio" name="aux" checked={v.auxiliary === a} onChange={() => up({ auxiliary: a })} /> {a === 'both' ? 'haben or sein' : a}</label>
          ))}
        </fieldset>
        <div className="checks">
          <label><input type="checkbox" checked={v.separable} onChange={(e) => up({ separable: e.target.checked })} /> Separable</label>
          <label><input type="checkbox" checked={v.irregular} onChange={(e) => up({ irregular: e.target.checked })} /> Irregular</label>
          <label><input type="checkbox" checked={!!v.reflexive} onChange={(e) => up({ reflexive: e.target.checked })} /> Reflexive (sich)</label>
        </div>
        {v.separable && <GermanField label="Prefix (e.g. an, auf, mit)" value={v.prefix ?? ''} onChange={(x) => up({ prefix: x })} />}
        {v.irregular && (
          <div className="grid3">
            <GermanField label="ich" value={v.praesens?.ich ?? ''} onChange={(x) => pr('ich', x)} />
            <GermanField label="du" value={v.praesens?.du ?? ''} onChange={(x) => pr('du', x)} />
            <GermanField label="er / sie / es" value={v.praesens?.er ?? ''} onChange={(x) => pr('er', x)} />
          </div>
        )}
        <div className="grid2">
          <GermanField label="Präteritum (er ging)" value={v.praeteritum ?? ''} onChange={(x) => up({ praeteritum: x })} />
          <GermanField label="Partizip II (gegangen)" value={v.partizip2 ?? ''} onChange={(x) => up({ partizip2: x })} />
        </div>
        <GermanField label="Case it takes (e.g. + Akkusativ, mit + Dativ)" value={v.case ?? ''} onChange={(x) => up({ case: x })} />
      </div>
    );
  }
  if (d.type === 'adjective') {
    return (
      <div className="tf grid2">
        <GermanField label="Komparativ (größer)" value={d.adjective.comparative} onChange={(x) => set({ adjective: { ...d.adjective, comparative: x } })} />
        <GermanField label="Superlativ (am größten)" value={d.adjective.superlative} onChange={(x) => set({ adjective: { ...d.adjective, superlative: x } })} />
      </div>
    );
  }
  if (d.type === 'preposition') {
    return (
      <fieldset className="tf checks">
        <legend className="lbl">Case after this preposition</legend>
        {CASES.map((c) => (
          <label key={c}>
            <input type="checkbox" checked={d.preposition.cases.includes(c)}
              onChange={(e) => set({ preposition: { cases: e.target.checked ? [...d.preposition.cases, c] : d.preposition.cases.filter((x) => x !== c) } })} /> {c === 'Wechsel' ? 'Wechsel (Akk. or Dat.)' : c}
          </label>
        ))}
      </fieldset>
    );
  }
  return <p className="help">No extra grammar fields for this type. Nouns have article and plural at the top; verbs, adjectives and prepositions have their own fields here.</p>;
}
