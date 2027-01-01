import { AFRICA } from '../lib/wikiparse';
import type { Title } from '../types';

/** Fichiers préparés chaque jour par les robots : ils s'ouvrent aussi hors connexion. */
const files = new Map<string, Promise<unknown>>();
function file<T>(name: string, none: T): Promise<T> {
  const old = files.get(name);
  if (old) return old as Promise<T>;
  const p = fetch(`./data/${name}.json`).then(r => { if (!r.ok) throw new Error(); return r.json() as Promise<T>; }).catch(() => { files.delete(name); return none; });
  files.set(name, p);
  return p;
}
export const films = () => file<{ titles: Title[] }>('films', { titles: [] }).then(x => x.titles);
export const series = () => file<{ titles: Title[] }>('series', { titles: [] }).then(x => x.titles);
/** Résumés français déjà trouvés pour les titres les plus demandés. */
export const summary = (id: string) => file<Record<string, { o: string; t?: string }>>('resumes', {}).then(x => x[id]);
export type RankKind = 'anime' | 'film' | 'serie';
export interface Rankings { days: ({ d: string } & Record<RankKind, string[]>)[]; titles: Record<string, Title> }
export const rankings = () => file<Rankings>('rankings', { days: [], titles: {} });
/** Additionne les relevés des derniers jours : une place en tête vaut 100 points. */
export function ranked(r: Rankings, k: RankKind, days: number): { titles: Title[]; days: number } {
  const used = r.days.slice(-days), score = new Map<string, number>();
  for (const d of used) d[k]?.forEach((id, i) => score.set(id, (score.get(id) ?? 0) + Math.max(1, 100 - i)));
  return { titles: [...score].sort((a, b) => b[1] - a[1]).map(([id]) => r.titles[id]).filter(Boolean), days: used.length };
}
export const DRAMA = ['KR', 'JP', 'CN', 'TH', 'TW'];
export const inTheme = (slug: string, t: Title) => slug === 'super-heros' ? t.genres.includes('Super-héros') : slug === 'dramas-coreens' ? t.kind === 'serie' && t.country === 'KR' : t.kind === 'film' && (slug === 'films-africains' ? AFRICA : ({ 'films-americains': ['US'], 'films-francais': ['FR'], 'films-japonais': ['JP'], 'films-canadiens': ['CA'] } as Record<string, string[]>)[slug] ?? []).includes(t.country ?? '');
