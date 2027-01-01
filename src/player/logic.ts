import type { Variant } from '../types';
/** La meilleure qualité qui ne dépasse pas la hauteur voulue ; sinon la plus légère. */
export function pickVariant(list: Variant[], max: number): Variant {
  const up = [...list].sort((a, b) => a.height - b.height);
  return up.filter(v => v.height <= max).at(-1) ?? up[0];
}
/** Après des coupures répétées, la qualité juste en dessous. */
export const lower = (list: Variant[], now: Variant): Variant | undefined =>
  [...list].sort((a, b) => b.height - a.height).find(v => v.height < now.height);
/** On recule de 3 s à la reprise, et on repart du début si la fin était atteinte. */
export const resumeAt = (pos: number, dur: number) => pos < 10 || (dur > 0 && pos / dur > 0.93) ? 0 : pos - 3;
