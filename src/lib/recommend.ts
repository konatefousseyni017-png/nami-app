import type { Title } from '../types';
import { active, type State } from './store';

type Mine = Pick<State, 'fav' | 'list' | 'later' | 'progress'>;
/** Titres déjà connus de l'utilisateur, à ne pas lui proposer de nouveau. */
export const knownIds = (s: Mine) => new Set([...active(s.fav), ...active(s.list), ...active(s.later), ...active(s.progress)].map(x => x.t.id));
/** Classe un bassin de titres selon les genres aimés, regardés et terminés ; les plus récents pèsent davantage. */
export function recommend(s: Mine, pool: Title[], max = 12): Title[] {
  const weight = new Map<string, number>(), known = knownIds(s);
  const learn = (t: Title, w: number, at: number) => {
    const fresh = 1 / (1 + (Date.now() - at) / (30 * 864e5));
    for (const g of [...t.genres, t.kind]) weight.set(g, (weight.get(g) ?? 0) + w * (0.4 + fresh));
  };
  active(s.fav).forEach(x => learn(x.t, 3, x.at));
  active(s.list).forEach(x => learn(x.t, 1.5, x.at));
  active(s.later).forEach(x => learn(x.t, 1.5, x.at));
  active(s.progress).forEach(x => learn(x.t, x.done ? 2 : 1, x.at));
  if (!weight.size) return [];
  const seen = new Set<string>();
  return pool
    .filter(t => !known.has(t.id) && !seen.has(t.id) && seen.add(t.id))
    .map(t => ({ t, n: [...t.genres, t.kind].reduce((a, g) => a + (weight.get(g) ?? 0), 0) / Math.sqrt(t.genres.length + 1) * (0.6 + (t.rating ?? 6) / 20) * (t.free ? 1.25 : 1) }))
    .filter(x => x.n > 0).sort((a, b) => b.n - a.n).slice(0, max).map(x => x.t);
}
/** Le titre qui inspire « Parce que tu as regardé… ». */
export const inspiration = (s: Mine): Title | undefined => active(s.progress).find(x => !x.hand)?.t ?? active(s.fav)[0]?.t;
/** Proches d'un titre : mêmes genres, même format. */
export const near = (t: Title, pool: Title[], max = 12) => pool.filter(x => x.id !== t.id).map(x => ({ x, n: x.genres.filter(g => t.genres.includes(g)).length * 2 + +(x.kind === t.kind) + +(!!x.country && x.country === t.country) * 0.5 + (x.popularity ?? 0) / 40 })).filter(o => o.n > 2).sort((a, b) => b.n - a.n).slice(0, max).map(o => o.x);
