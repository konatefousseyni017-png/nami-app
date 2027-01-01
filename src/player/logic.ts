import type { Variant } from '../types';
/** La meilleure qualité qui ne dépasse pas la hauteur voulue ; sinon la plus légère. */
export function pickVariant(list: Variant[], max: number): Variant {
  const up = [...list].sort((a, b) => a.height - b.height);
  return up.filter(v => v.height <= max).at(-1) ?? up[0];
}
/** Qualité automatique : selon le débit quand l'appareil le donne, sinon 720p. */
export function autoHeight(net?: { downlink?: number; saveData?: boolean; effectiveType?: string }): number {
  if (!net) return 720;
  if (net.saveData || /2g|3g/.test(net.effectiveType ?? '')) return 360;
  return (net.downlink ?? 5) >= 8 ? 1080 : (net.downlink ?? 5) >= 3 ? 720 : 480;
}
/** En automatique : si la qualité du dessous est bien plus faible que voulu, mieux vaut celle du dessus, jusqu'à 1080p. */
export function pickAuto(list: Variant[], want: number): Variant {
  const v = pickVariant(list, want), up = [...list].sort((a, b) => a.height - b.height).find(x => x.height > want && x.height <= 1080);
  return want >= 480 && up && v.height < want * 0.65 ? up : v;
}
/** Après des coupures répétées, la qualité juste en dessous. */
export const lower = (list: Variant[], now: Variant): Variant | undefined => [...list].sort((a, b) => b.height - a.height).find(v => v.height < now.height);
/** On recule de 3 s à la reprise, et on repart du début si la fin était atteinte. */
export const resumeAt = (pos: number, dur: number) => pos < 10 || (dur > 0 && pos / dur > 0.93) ? 0 : pos - 3;
export interface Skip { type: 'op' | 'ed'; from: number; to: number }
export const skipNow = (l: Skip[], t: number) => l.find(s => t >= s.from && t < s.to - 2);
export const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
/** Attente avant chaque nouvel essai après une coupure réseau. */
export const RETRY = [1500, 4000, 9000];
