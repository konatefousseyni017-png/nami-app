import type { Title } from '../types';
import { active, type State } from './store';

/** Classe un bassin de titres selon les genres aimés et regardés ; les plus récents pèsent davantage. */
export function recommend(s: Pick<State, 'fav' | 'later' | 'progress'>, pool: Title[], max = 12): Title[] {
  const weight = new Map<string, number>(), known = new Set<string>();
  const learn = (t: Title, w: number, at: number) => {
    known.add(t.id);
    const fresh = 1 / (1 + (Date.now() - at) / (30 * 864e5));
    for (const g of [...t.genres, t.kind]) weight.set(g, (weight.get(g) ?? 0) + w * (0.4 + fresh));
  };
  active(s.fav).forEach(x => learn(x.t, 3, x.at));
  active(s.later).forEach(x => learn(x.t, 1.5, x.at));
  active(s.progress).forEach(x => learn(x.t, x.done ? 2 : 1, x.at));
  if (!weight.size) return [];
  const seen = new Set<string>();
  return pool
    .filter(t => !known.has(t.id) && !seen.has(t.id) && seen.add(t.id))
    .map(t => ({ t, n: [...t.genres, t.kind].reduce((a, g) => a + (weight.get(g) ?? 0), 0) / Math.sqrt(t.genres.length + 1) * (0.6 + (t.rating ?? 6) / 20) * (t.free === 'app' ? 1.25 : 1) }))
    .filter(x => x.n > 0).sort((a, b) => b.n - a.n).slice(0, max).map(x => x.t);
}
