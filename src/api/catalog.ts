import { GENRES } from '../lib/genres';
import { norm } from '../lib/text';
import type { Details, EpisodeInfo, Kind, Title } from '../types';
import { findFree, freeById, freeTitles, markFree, searchFree } from './free';
import * as jikan from './anime';
import * as tmdb from './tmdb';
import type { Sort } from './tmdb';

/** Retire les doublons entre catalogues ; la version regardable gagne. */
export function dedupe(list: Title[]): Title[] {
  const out = new Map<string, Title>();
  for (const t of list) {
    const k = `${norm(t.original ?? t.title)}|${t.kind === 'film'}|${t.year ?? ''}`;
    const old = out.get(k);
    if (!old || (t.free === 'app' && old.free !== 'app')) out.set(k, t);
  }
  return [...out.values()];
}
/** Réunit ce qui répond ; ne signale une erreur que si toutes les sources échouent. */
async function gather(jobs: Promise<Title[]>[]): Promise<Title[][]> {
  const r = await Promise.allSettled(jobs);
  if (r.length && r.every(x => x.status === 'rejected')) throw (r[0] as PromiseRejectedResult).reason;
  return r.map(x => x.status === 'fulfilled' ? x.value : []);
}
const interleave = (lists: Title[][]) => {
  const out: Title[] = [];
  for (let i = 0; i < Math.max(0, ...lists.map(l => l.length)); i++) for (const l of lists) if (l[i]) out.push(l[i]);
  return out;
};
const sorter = (s: Sort) => (a: Title, b: Title) =>
  s === 'notes' ? (b.rating ?? 0) - (a.rating ?? 0) : s === 'recents' ? (b.date ?? String(b.year ?? 0)).localeCompare(a.date ?? String(a.year ?? 0)) : (b.popularity ?? 0) - (a.popularity ?? 0);

export async function browse(o: { kind?: Kind; sort: Sort; genre?: string; page?: number; free?: boolean }): Promise<Title[]> {
  const g = GENRES.find(x => x.name === o.genre), jobs: Promise<Title[]>[] = [];
  const want = (k: Kind) => !o.kind || o.kind === k;
  if (!o.free && want('anime') && (!g || g.anime)) jobs.push(jikan.browse(o));
  if (tmdb.hasTmdb()) for (const k of ['film', 'serie'] as const)
    if (want(k) && (!g || g[k])) jobs.push(tmdb.discover(k, { ...o, genre: g?.[k] }));
  const free = await freeTitles();
  // Le catalogue gratuit est local : 24 titres par page, triés comme le reste.
  const from = ((o.page ?? 1) - 1) * 24;
  const mine = free.filter(t => want(t.kind) && (!g || t.genres.includes(g.name))).sort(sorter(o.sort)).slice(from, from + 24);
  const lists = await gather(jobs);
  const all = dedupe([...markFree(free, o.sort === 'notes' || o.sort === 'recents' ? lists.flat() : interleave(lists)), ...mine]);
  // Les popularités TMDB et Jikan n'ont pas la même échelle : on alterne. Notes et dates, elles, se comparent.
  return o.sort === 'populaires' ? all : all.sort(sorter(o.sort));
}

/** Alterne séries, animés et films ; le contenu en français passe devant. */
const mix = (l: Title[]) => interleave((['serie', 'anime', 'film'] as const).map(k => l.filter(t => t.kind === k)));
export interface Row { id: string; title: string; items: Title[]; error?: boolean }
export type Tab = 'accueil' | 'gratuit' | Kind;
const row = (id: string, title: string, p: Promise<Title[]>, n = 12): Promise<Row> =>
  p.then(items => ({ id, title, items: items.slice(0, n) }), () => ({ id, title, items: [], error: true }));
/** Chaque rangée arrive indépendamment : une panne n'en bloque aucune autre. */
export function homeRows(tab: Tab): Promise<Row>[] {
  const free = freeTitles(), T = tmdb.hasTmdb();
  const mark = (p: Promise<Title[]>) => Promise.all([free, p]).then(([f, l]) => markFree(f, l));
  const mine = (k?: Kind) => free.then(f => f.filter(t => !k || t.kind === k));
  const out: Promise<Row>[] = [];
  if (tab === 'accueil') {
    if (T) out.push(row('tendances', 'Tendances de la semaine', mark(tmdb.trending())));
    out.push(row('gratuit', 'À regarder maintenant', mine().then(mix), 12));
    out.push(row('saison', 'Animés de la saison', mark(jikan.season())));
    if (T) out.push(row('recents', 'Films récents', mark(tmdb.discover('film', { sort: 'recents' }))));
    out.push(row('avenir', 'Animés à venir', mark(jikan.upcoming()), 6));
  } else if (tab === 'gratuit') {
    for (const [k, n] of [['anime', 'Animés'], ['serie', 'Séries'], ['film', 'Films']] as const) out.push(row(`libre-${k}`, `${n} à regarder dans NAMI`, mine(k), 24));
    if (T) {
      out.push(row('ext-film', 'Films gratuits chez un diffuseur canadien', tmdb.discover('film', { sort: 'populaires', free: true }), 18));
      out.push(row('ext-serie', 'Séries gratuites chez un diffuseur canadien', tmdb.discover('serie', { sort: 'populaires', free: true }), 18));
    }
  } else if (tab === 'anime') {
    out.push(row('libre', 'Gratuits dans NAMI', mine('anime'), 9), row('saison', 'De la saison', mark(jikan.season())),
      row('pop', 'Les plus populaires', mark(jikan.browse({ sort: 'populaires' }))), row('avenir', 'À venir', mark(jikan.upcoming())));
  } else {
    out.push(row('libre', 'Gratuits dans NAMI', mine(tab), 12));
    if (T) out.push(row('tendances', 'Tendances', mark(tmdb.trending(tab))), row('recents', 'Nouveautés', mark(tmdb.discover(tab, { sort: 'recents' }))),
      row('notes', 'Les mieux notés', mark(tmdb.discover(tab, { sort: 'notes' }))));
  }
  return out;
}

export async function search(q: string): Promise<Title[]> {
  const free = await freeTitles(), mine = searchFree(free, q);
  const jobs = [jikan.search(q)];
  if (tmdb.hasTmdb()) jobs.unshift(tmdb.search(q));
  const lists = await gather(jobs).catch(e => { if (mine.length) return []; throw e; });
  return dedupe([...mine, ...interleave(lists.map(l => markFree(free, l)))]);
}

export async function details(id: string): Promise<Details> {
  const free = await freeTitles();
  if (id.startsWith('nami-')) {
    const t = free.find(x => x.id === id);
    if (!t) throw new Error("Ce titre n'est plus disponible dans le catalogue gratuit.");
    return { ...t, freeTitle: t, similar: free.filter(x => x.id !== id && x.genres.some(g => t.genres.includes(g))).slice(0, 9) };
  }
  let d: Details;
  if (id.startsWith('mal-')) {
    d = await jikan.details(id);
    if (tmdb.hasTmdb()) {
      const fr = await tmdb.frenchOverview(d.original ?? d.title, d.year);
      if (fr) d = { ...d, overview: fr.overview, overviewLang: 'fr', backdrop: fr.backdrop };
    }
  } else if (id.startsWith('tmdb-')) {
    if (!tmdb.hasTmdb()) throw new Error('Ajoute ta clé TMDB gratuite dans Profil pour ouvrir cette fiche.');
    d = await tmdb.details(id);
  } else throw new Error('Titre inconnu.');
  const f = findFree(free, d);
  return f ? { ...d, free: 'app', freeTitle: f } : d;
}
export const similar = (d: Details) => d.id.startsWith('mal-') ? jikan.similar(d.id) : Promise.resolve(d.similar ?? []);
export const episodes = (id: string, s: number): Promise<EpisodeInfo[]> => id.startsWith('mal-') ? jikan.episodes(id) : tmdb.episodes(id, s);
export async function airedCount(t: Title): Promise<number> {
  if (t.id.startsWith('mal-')) return jikan.airedCount(t.id);
  if (t.id.startsWith('tmdb-tv-')) return tmdb.hasTmdb() ? tmdb.airedCount(t.id) : 0;
  return (await freeById(t.id))?.seasons.reduce((a, s) => a + s.episodes.length, 0) ?? 0;
}
