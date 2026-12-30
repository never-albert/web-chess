// Shared lightweight chess constants & eval formatter (keeps engine.js out of the main thread bundle)

export const PIECE_VALUES = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

export function formatEval(evalWhite) {
  if (Math.abs(evalWhite) > 90000) {
    const sign = evalWhite > 0 ? '+' : '-';
    const plies = Math.max(1, Math.round((99999 - Math.abs(evalWhite)) / 100));
    const movesToMate = Math.max(1, Math.ceil(plies / 2));
    return `${sign}M${movesToMate}`;
  }
  const pawns = evalWhite / 100;
  const sign = pawns > 0 ? '+' : '';
  return `${sign}${pawns.toFixed(1)}`;
}
