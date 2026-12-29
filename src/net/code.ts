/** The code that names a shared world. It's also what keeps the introductions private. */
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function newCode(): string {
  const b = crypto.getRandomValues(new Uint8Array(12));
  return [...b].map((v, i) => (i && i % 4 === 0 ? '-' : '') + LETTERS[v % LETTERS.length]).join('');
}
/** The code in whatever someone pasted: the code itself, however they typed it, or a link with ?join= in it. */
export function codeIn(typed: string): string | undefined {
  let s = typed.trim();
  const at = s.match(/[?&]join=([^&#\s]+)/);
  if (at) s = at[1];
  else if (/[.:/]/.test(s)) return;
  const plain = s.toUpperCase().replace(/[\s-]/g, '');
  if (plain.length !== 12 || [...plain].some(c => !LETTERS.includes(c))) return;
  return plain.match(/.{4}/g)!.join('-');
}
