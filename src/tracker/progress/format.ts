const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** '2026-03-09' -> 'Mar 9' */
export const fmtDay = (key: string) => `${MONTHS[Number(key.slice(5, 7)) - 1]} ${Number(key.slice(8, 10))}`;
export const monthOf = (key: string) => MONTHS[Number(key.slice(5, 7)) - 1];

/** Smallest "round" number (1, 2, 5 x 10^n) that is >= v. */
export function niceCeil(v: number): number {
  if (v <= 0) return 5;
  const p = 10 ** Math.floor(Math.log10(v));
  return ([1, 2, 5, 10].map((m) => m * p).find((x) => x >= v) ?? 10 * p);
}
/** '2026-03-09' -> 'Mar 2026' */
export const fmtMonthYear = (key: string) => `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;
/** 0.873 -> '87%' */
export const pct = (r: number) => `${Math.round(r * 100)}%`;
