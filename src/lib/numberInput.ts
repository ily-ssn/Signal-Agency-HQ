/**
 * Numbers people type, shown the way people read them: 1,000 · 10,000 · 1,000,000.
 * The comma is display only — what's stored is still the plain number.
 */
export function withCommas(v: string | number | null | undefined): string {
  if (v == null || v === '') return '';
  const s = String(v);
  if (!/^[\d,]*$/.test(s)) return s;          // "12.4k" and the like: leave as typed
  const digits = s.replace(/,/g, '').replace(/^0+(?=\d)/, '');
  return digits ? Number(digits).toLocaleString('en-GB') : '';
}
