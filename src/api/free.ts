import type { FreeCatalog, FreeTitle, Lang, Source, Title } from '../types';
import { match, norm } from '../lib/text';

let loading: Promise<FreeCatalog> | undefined, loadedAt = 0;
/** Le catalogue regardable, vérifié chaque jour par scripts/refresh.mjs. */
export function loadFree(): Promise<FreeCatalog> {
  if (loading && Date.now() - loadedAt < 3600e3) return loading;
  loadedAt = Date.now();
  return loading = fetch('./data/sources.json', { cache: 'no-cache' })
    .then(r => { if (!r.ok) throw new Error('Catalogue gratuit indisponible'); return r.json(); })
    .catch(e => { loading = undefined; throw e; });
}
export const freeTitles = () => loadFree().then(c => c.titles).catch(() => [] as FreeTitle[]);
export const freeById = async (id: string) => (await freeTitles()).find(t => t.id === id);

/** Rapproche une fiche TMDB ou Jikan d'un titre lisible dans NAMI (même nom, même année à un an près). */
export function findFree(all: FreeTitle[], t: Title): FreeTitle | undefined {
  const names = [t.title, t.original].filter(Boolean).map(x => norm(x!));
  return all.find(f => !!f.year && !!t.year && Math.abs(f.year - t.year) <= 1 && (f.kind === 'film') === (t.kind === 'film' || (t.kind === 'anime' && f.kind === 'film'))
    && [f.title, f.original, ...(f.aliases ?? [])].some(n => n && names.includes(norm(n))));
}
export const markFree = (all: FreeTitle[], list: Title[]): Title[] => list.map(t => findFree(all, t) ? { ...t, free: 'app' } : t);

export function searchFree(all: FreeTitle[], q: string): FreeTitle[] {
  return all.map(t => ({ t, n: Math.max(...[t.title, t.original ?? '', ...(t.aliases ?? [])].map(x => match(q, x)), match(q, t.credit ?? '') * 0.6) }))
    .filter(x => x.n > 0.3).sort((a, b) => b.n - a.n).map(x => x.t);
}

const LANGS: Lang[] = ['VF', 'VOSTFR', 'VO', 'VA', 'MUET'];
/** Langue voulue d'abord, puis VF, VOSTFR, VO ; à langue égale, l'ordre du catalogue. */
export function orderSources(list: Source[], lang: Lang): Source[] {
  const rank = (s: Source) => s.lang === lang ? -1 : LANGS.indexOf(s.lang);
  return list.map((s, i) => ({ s, i })).sort((a, b) => rank(a.s) - rank(b.s) || a.i - b.i).map(x => x.s);
}
/** Langues réellement disponibles pour un titre. */
export const langsOf = (t: FreeTitle) => LANGS.filter(l => t.seasons.some(s => s.episodes.some(e => e.sources.some(x => x.lang === l))));
export function nextEpisode(t: FreeTitle, s: number, e: number): { s: number; e: number } | undefined {
  const flat = t.seasons.flatMap(x => x.episodes.map(y => ({ s: x.n, e: y.n })));
  return flat[flat.findIndex(x => x.s === s && x.e === e) + 1];
}
