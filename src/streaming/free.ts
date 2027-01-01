import type { FreeCatalog, FreeTitle, Lang, Source, Title } from '../types';
import { match, norm } from '../lib/text';
import { trusted } from './providers';

const LANGS: Lang[] = ['VF', 'VOSTFR', 'VO', 'VA', 'MUET'];
/** Langues réellement disponibles pour un titre. */
export const langsOf = (t: FreeTitle) => LANGS.filter(l => t.seasons.some(s => s.episodes.some(e => e.sources.some(x => x.lang === l))));
export const episodeCount = (t: FreeTitle) => t.seasons.reduce((a, s) => a + s.episodes.length, 0);
export function enrich(t: FreeTitle): FreeTitle {
  const heights = t.seasons.flatMap(s => s.episodes.flatMap(e => e.sources.flatMap(x => x.variants?.map(v => v.height) ?? [])));
  return { ...t, langs: langsOf(t), episodes: t.kind === 'film' ? undefined : episodeCount(t), quality: heights.length ? Math.max(...heights) : undefined, lastEp: t.kind !== 'film' && episodeCount(t) > 1 ? Math.max(...t.seasons.at(-1)!.episodes.map(e => e.n)) : undefined };
}

let loading: Promise<FreeCatalog> | undefined, loadedAt = 0;
/** Le catalogue regardable, vérifié chaque jour par scripts/refresh.mjs. */
export function loadFree(): Promise<FreeCatalog> {
  if (loading && Date.now() - loadedAt < 3600e3) return loading;
  loadedAt = Date.now();
  return loading = fetch('./data/sources.json', { cache: 'no-cache' })
    .then(r => { if (!r.ok) throw new Error('Le catalogue des vidéos est indisponible.'); return r.json() as Promise<FreeCatalog>; })
    .then(c => ({ ...c, titles: c.titles.map(t => ({ ...t, seasons: t.seasons.map(s => ({ ...s, episodes: s.episodes.map(e => ({ ...e, sources: e.sources.filter(trusted) })).filter(e => e.sources.length) })).filter(s => s.episodes.length) })).filter(t => t.seasons.length).map(enrich) }))
    .catch(e => { loading = undefined; throw e; });
}
export const freeTitles = () => loadFree().then(c => c.titles).catch(() => [] as FreeTitle[]);
export const freeById = async (id: string) => (await freeTitles()).find(t => t.id === id);

/** Rapproche une fiche d'un titre lisible dans NAMI : même nom, même format, même année à un an près. */
export function findFree(all: FreeTitle[], t: Title): FreeTitle | undefined {
  if (!t.year) return;
  const names = [t.title, t.original].filter(Boolean).map(x => norm(x!));
  return all.find(f => !!f.year && Math.abs(f.year - t.year!) <= 1 && (f.kind === 'film') === (t.kind === 'film' || (t.kind === 'anime' && f.kind === 'film'))
    && [f.title, f.original, ...(f.aliases ?? [])].some(n => n && names.includes(norm(n))));
}
export const markFree = (all: FreeTitle[], list: Title[]): Title[] => list.map(t => { const f = findFree(all, t); return f && f.id !== t.id ? { ...t, free: 'app' as const, freeId: f.id, langs: f.langs, quality: f.quality } : t; });

/** Le titre, ses autres noms, puis le réalisateur et le diffuseur. */
export const scoreTitle = (q: string, t: Title & { director?: string; credit?: string }) =>
  Math.max(...[t.title, t.original ?? '', ...(t.aliases ?? [])].map(x => match(q, x)), match(q, t.director ?? '') * 0.7, match(q, t.credit ?? '') * 0.5);
export function searchFree<T extends Title>(all: T[], q: string): T[] {
  return all.map(t => ({ t, n: scoreTitle(q, t) })).filter(x => x.n > 0.3).sort((a, b) => b.n - a.n || (b.t.popularity ?? 0) - (a.t.popularity ?? 0)).map(x => x.t);
}

/** Langue voulue d'abord, puis VF, VOSTFR, VO ; à langue égale, l'ordre du catalogue. */
export function orderSources(list: Source[], lang: Lang): Source[] {
  const rank = (s: Source) => s.lang === lang ? -1 : LANGS.indexOf(s.lang);
  return list.map((s, i) => ({ s, i })).sort((a, b) => rank(a.s) - rank(b.s) || a.i - b.i).map(x => x.s);
}
const flat = (t: FreeTitle) => t.seasons.flatMap(x => x.episodes.map(y => ({ s: x.n, e: y.n })));
const around = (t: FreeTitle, s: number, e: number, d: number) => { const l = flat(t), i = l.findIndex(x => x.s === s && x.e === e); return i < 0 ? undefined : l[i + d]; };
export const nextEpisode = (t: FreeTitle, s: number, e: number) => around(t, s, e, 1);
export const prevEpisode = (t: FreeTitle, s: number, e: number) => around(t, s, e, -1);
