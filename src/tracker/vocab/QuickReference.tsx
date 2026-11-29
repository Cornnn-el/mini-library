import { Dialog } from '../shared/Dialog';

const ROWS: [string, string, string, string, string][] = [
  ['Nominativ', 'der', 'die', 'das', 'die'],
  ['Akkusativ', 'den', 'die', 'das', 'die'],
  ['Dativ', 'dem', 'der', 'dem', 'den (+n)'],
  ['Genitiv', 'des (+s)', 'der', 'des (+s)', 'der'],
];

export function QuickReference({ onClose }: { onClose: () => void }) {
  return (
    <Dialog variant="side" title="Quick reference" onClose={onClose}>
      <section className="qr">
        <h3>Article colors</h3>
        <p>
          <span className="art art-der">der</span> masculine, blue-teal<br />
          <span className="art art-die">die</span> feminine (and plural), brick red<br />
          <span className="art art-das">das</span> neuter, olive green
        </p>
        <p className="help">The colors are only a memory aid. The article is always written out as well.</p>

        <h3>The four cases</h3>
        <ul>
          <li><b>Nominativ</b>: the subject. Who or what does it?</li>
          <li><b>Akkusativ</b>: the direct object. Whom or what?</li>
          <li><b>Dativ</b>: the indirect object. To or for whom?</li>
          <li><b>Genitiv</b>: possession. Whose?</li>
        </ul>
        <table className="qr-table">
          <caption className="sr-only">Definite articles by case</caption>
          <thead><tr><th scope="col">Case</th><th scope="col">m.</th><th scope="col">f.</th><th scope="col">n.</th><th scope="col">pl.</th></tr></thead>
          <tbody>{ROWS.map(([c, ...a]) => <tr key={c}><th scope="row">{c}</th>{a.map((x, i) => <td key={i}>{x}</td>)}</tr>)}</tbody>
        </table>

        <h3>haben or sein in the perfect tense?</h3>
        <ul>
          <li><b>haben</b> is the default: <i>Ich habe gegessen.</i> Verbs with an Akkusativ object and reflexive verbs always use haben.</li>
          <li><b>sein</b> for movement from A to B: <i>Ich bin nach Hause gegangen.</i></li>
          <li><b>sein</b> for a change of state: <i>Er ist eingeschlafen.</i></li>
          <li><b>sein</b> also for <i>sein, bleiben, werden, passieren</i>.</li>
        </ul>
      </section>
    </Dialog>
  );
}
