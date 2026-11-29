/** Hover label, placed inside a position:relative chart box. */
export function ChartTip({ tip }: { tip: { x: number; y: number; text: string } | null }) {
  if (!tip) return null;
  return <div className="ctip" style={{ left: tip.x, top: tip.y }} role="presentation">{tip.text}</div>;
}
