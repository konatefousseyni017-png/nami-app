import { GENRES, THEMES } from '../lib/genres';
import { KNOWN } from '../lib/known';
import { cap, match, norm } from '../lib/text';
import { findFree, freeTitles, markFree, scoreTitle } from '../streaming/free';
import type { Details, EpisodeInfo, Kind, Lang, Title } from '../types';
import * as anime from './anime';
import * as local from './local';
import * as tmdb from './tmdb';
import * as tvmaze from './tvmaze';
import * as wiki from './wiki';
import type { Sort } from './tmdb';

/** Retire les doublons entre catalogues ; la version regardable gagne, puis celle qui a une affiche. */
export function dedupe(list: Title[]): Title[] {
  const out = new Map<string, Title>(), worth = (t: Title) => (t.free ? 4 : 0) + (t.poster ? t.logo ? 1 : 2 : 0);
  for (const t of list) {
    const k = [t.original ?? t.title, t.title].map(n => `${norm(n)}|${t.kind === 'film'}|${t.year ?? ''}`), same = k.find(x => out.has(x)), old = same && out.get(same);
    if (!old) { k.forEach(x => out.set(x, t)); continue; }
    if (worth(t) > worth(old)) for (const [x, y] of out) if (y === old) out.set(x, t);
    k.forEach(x => { if (!out.has(x)) out.set(x, out.get(same!)!); });
  }
  return [...new Set(out.values())];
}
/** Réunit ce qui répond ; ne signale une erreur que si tous les services échouent. */
async function gather(jobs: Promise<Title[]>[]): Promise<Title[][]> {
  const r = await Promise.allSettled(jobs);
  if (r.length && r.every(x => x.status === 'rejected')) throw (r[0] as PromiseRejectedResult).reason;
  return r.map(x => x.status === 'fulfilled' ? x.value : []);
}
export const interleave = (lists: Title[][]) => {
  const out: Title[] = [];
  for (let i = 0; i < Math.max(0, ...lists.map(l => l.length)); i++) for (const l of lists) if (l[i]) out.push(l[i]);
  return out;
};
const when = (t: Title) => t.date ?? String(t.year ?? 0);
const sorter = (s: Sort) => (a: Title, b: Title) => s === 'notes' ? (b.rating ?? 0) - (a.rating ?? 0) : s === 'recents' ? when(b).localeCompare(when(a)) : (b.popularity ?? 0) - (a.popularity ?? 0);

export type Shelf = Kind | 'drama' | 'dessin' | 'doc';
export interface Filters { kind?: Shelf; genre?: string; theme?: string; sort: Sort; from?: number; to?: number; min?: number; lang?: Lang; quality?: number; playable?: boolean; page?: number }
/** Langue, qualité et lecture n'existent que pour les titres réellement lisibles. */
export const onlyPlayable = (o: Filters) => !!(o.playable || o.lang || o.quality);
export function accepts(o: Filters, t: Title): boolean {
  const k = o.kind, cartoon = t.genres.includes('Animation');
  if (k === 'drama' ? !(t.kind === 'serie' && local.DRAMA.includes(t.country ?? '') && !cartoon) : k === 'dessin' ? !(cartoon && t.kind !== 'anime') : k === 'doc' ? !t.genres.includes('Documentaire') : k && t.kind !== k) return false;
  if (o.genre && !t.genres.includes(o.genre)) return false;
  if (o.theme && !local.inTheme(o.theme, t)) return false;
  if ((o.from && !(t.year && t.year >= o.from)) || (o.to && !(t.year && t.year <= o.to)) || (o.min && !(t.rating && t.rating >= o.min))) return false;
  return !((o.lang && !t.langs?.includes(o.lang)) || (o.quality && !((t.quality ?? 0) >= o.quality)));
}
const SIZE = 24;
export async function browse(o: Filters): Promise<Title[]> {
  const page = o.page ?? 1, free = await freeTitles(), T = tmdb.hasTmdb(), past = new Date().getFullYear(), from = (page - 1) * SIZE;
  const cut = (l: Title[]) => l.filter(t => accepts(o, t) && (o.sort !== 'notes' || t.rating)).sort(sorter(o.sort)).slice(from, from + SIZE);
  if (onlyPlayable(o)) return cut(free);
  const g = GENRES.find(x => x.name === o.genre), th = THEMES.find(x => x.slug === o.theme), jobs: Promise<Title[]>[] = [], k = o.kind;
  const range = { page, from: o.from, to: o.to, min: o.min, sort: o.sort };
  if (!th && (!k || k === 'anime') && (!o.genre || g?.anime)) jobs.push(anime.browse({ ...range, genre: o.genre }));
  const shelf = { drama: { countries: local.DRAMA }, dessin: { genre: 16 }, doc: { genre: 99 } }[k as string] as Partial<tmdb.Discover> | undefined;
  for (const x of ['film', 'serie'] as const) {
    if (th ? th.kind !== x : k && k !== x && !(shelf && (k !== 'drama' || x === 'serie'))) continue;
    if (T && (!o.genre || g?.[x] || shelf)) jobs.push(tmdb.discover(x, { ...range, genre: shelf?.genre ?? g?.[x], countries: th?.countries ?? shelf?.countries, keyword: th?.keyword }).then(l => l.filter(t => t.kind !== 'anime')));
    else if (!T) jobs.push((x === 'film' ? local.films() : local.series()).then(l => cut(l.filter(t => o.sort === 'tendances' || !t.year || t.year <= past))));
  }
  const lists = await gather(jobs), mine = cut(free);
  const all = dedupe([...markFree(free, o.sort === 'notes' || o.sort === 'recents' ? lists.flat() : interleave(lists)), ...mine]).filter(t => !th || t.kind === th.kind);
  // Les popularités n'ont pas la même échelle d'un catalogue à l'autre : on alterne. Notes et dates, elles, se comparent.
  return o.sort === 'populaires' || o.sort === 'tendances' ? all : all.sort(sorter(o.sort));
}

const mark = async (p: Promise<Title[]>) => markFree(await freeTitles(), await p);
const mix = (l: Title[]) => interleave((['film', 'serie', 'anime'] as const).map(k => l.filter(t => t.kind === k)));
/** Le meilleur du catalogue lisible : affiche, image large et durée avant tout. */
const showcase = (l: Title[]) => [...l].sort((a, b) => score(b) - score(a));
const score = (t: Title) => (t.popularity ?? 4) + (t.backdrop ? 2 : 0) + (t.quality && t.quality >= 720 ? 2 : 0) + (t.genres.includes('Documentaire') ? -3 : 0);
export const rows = {
  playable: async (k?: Shelf) => mix(showcase((await freeTitles()).filter(t => accepts({ kind: k, sort: 'populaires' }, t)))),
  trends: () => mark((async () => {
    const r = await local.rankings(), T = tmdb.hasTmdb(), top = (k: local.RankKind) => local.ranked(r, k, 1).titles;
    const [a, w] = await gather([anime.home().then(h => h.trend, () => top('anime')), T ? tmdb.trending(undefined, 'day').then(l => l.filter(t => t.kind !== 'anime')) : Promise.resolve(interleave([top('film'), top('serie')].map(l => [...l].sort((a, b) => +!!b.poster - +!!a.poster))))]);
    return interleave([a, w]);
  })()),
  anime: (k: Parameters<typeof pick>[0]) => mark(pick(k)),
  popular: (k: 'film' | 'serie') => mark(tmdb.hasTmdb() ? tmdb.discover(k, { sort: 'populaires' }) : (k === 'film' ? local.films() : local.series()).then(l => l.filter(t => (t.year ?? 0) <= new Date().getFullYear()).slice(0, 24))),
  week: () => mark(local.rankings().then(r => interleave((['anime', 'film', 'serie'] as const).map(k => local.ranked(r, k, 7).titles)).slice(0, 10))),
  added: async () => { const l = await freeTitles(), last = [...l].sort((a, b) => (b.addedAt ?? '').localeCompare(a.addedAt ?? '')); return showcase(last.slice(0, 60)).slice(0, 18); },
  lang: async (v: Lang) => showcase((await freeTitles()).filter(t => t.langs?.includes(v))).slice(0, 18),
  soon: async () => { const y = new Date().getFullYear(), [a, f] = await gather([pick('soon'), tmdb.hasTmdb() ? tmdb.upcoming() : local.films().then(l => l.filter(t => (t.year ?? 0) > y))]); return interleave([a, f]).slice(0, 18); },
  because: (t: Title) => mark(similar(t)),
  taste: async (ids: number[]) => mark(anime.likeThese(ids)),
};
const pick = (k: 'trend' | 'season' | 'popular' | 'top' | 'movies' | 'soon') => anime.home().then(h => h[k]);

/** Ce que la saisie veut dire : texte, année, genre, abréviation. */
export function parse(q: string) {
  const year = +(/(?:^|\s)((?:19|20)\d\d)(?=\s|$)/.exec(q)?.[1] ?? 0) || undefined, words = norm(year ? q.replace(String(year), ' ') : q);
  const one = words.replace(/ /g, ''), known: number[] = [], who = new Map<number, string>(), rough = new Set<number>();
  // Abréviation ou titre, puis personnage, puis titre mal orthographié.
  for (const k of words ? KNOWN : []) if (k.short?.includes(one)) known.unshift(k.id); else if (match(words, k.fr) > 0.75) known.push(k.id);
  for (const k of words.length > 2 && !known.length ? KNOWN : []) { const n = k.who?.find(x => x === words || (words.length > 3 && x.startsWith(words))); if (n) { known.push(k.id); who.set(k.id, n.split(' ').map(cap).join(' ')); } }
  for (const k of words.length > 3 && !known.length ? KNOWN : []) if (match(words, k.fr) > 0.6) { known.push(k.id); rough.add(k.id); }
  return { year, text: words, known, who, rough, genre: GENRES.find(g => norm(g.name) === words)?.name, theme: THEMES.find(t => norm(t.name) === words)?.slug };
}
export interface Found { t: Title; why?: string }
const inYear = (y?: number) => (t: Title) => !y || t.year === y;
/** Popularité ramenée de 0 à 1 : chaque service a son échelle. */
const fame = (t: Title) => { const p = t.popularity ?? 0; return Math.max(0, Math.min(1, t.id.startsWith('tvm-') ? (p - 60) / 40 : p / (t.id.startsWith('mal-') ? 40 : t.id.startsWith('tmdb-') ? 60 : 24))); };
/** Nom proche d'abord ; à nom comparable, le titre le plus connu, avec un petit avantage à ce qui se regarde ici. */
const relevance = (q: string, t: Title) => { const n = scoreTitle(q, t); return n && n + 0.25 * fame(t) + (t.free ? 0.05 : 0); };
/** Réponse immédiate, sans réseau, à partir des catalogues déjà reçus. */
export async function instant(q: string): Promise<Found[]> {
  const p = parse(q), [free, films, series, r] = await Promise.all([freeTitles(), local.films(), local.series(), local.rankings()]);
  if (!p.text) return p.year ? mix(showcase([...free, ...markFree(free, [...films, ...series])].filter(inYear(p.year)))).slice(0, 40).map(t => ({ t })) : [];
  const named = p.known.map(id => r.titles[`mal-${id}`]).filter(Boolean);
  const pool = dedupe([...free, ...markFree(free, [...films, ...series, ...Object.values(r.titles)])]).filter(inYear(p.year));
  return dedupe([...(p.rough.size ? [] : named), ...pool.map(t => ({ t, n: relevance(p.text, t) })).filter(x => x.n > 0.45).sort((a, b) => b.n - a.n).map(x => x.t), ...named]).slice(0, 40).map(t => ({ t, why: p.who.has(+t.id.slice(4)) && t.id.startsWith('mal-') ? `Personnage : ${p.who.get(+t.id.slice(4))}` : match(p.text, t.director ?? '') > 0.8 && scoreTitle(p.text, { ...t, director: undefined }) < 0.5 ? `De ${t.director}` : undefined }));
}
export async function search(q: string): Promise<Found[]> {
  const p = parse(q), base = await instant(q), why = new Map<string, string>(base.filter(f => f.why).map(f => [f.t.id, f.why!]));
  if (p.text.length < 2) return base;
  const free = await freeTitles(), ask = [
    anime.search(p.text).then(r => { r.byCharacter.forEach(x => why.set(x.t.id, `Personnage : ${x.who}`)); return [...r.titles, ...r.byCharacter.filter(x => match(p.text, x.who) > 0.6).map(x => x.t)]; }),
    tvmaze.search(p.text), p.text.length > 4 ? tvmaze.byActor(p.text).then(l => { l.forEach(x => why.set(x.t.id, `Avec ${x.who}`)); return l.map(x => x.t); }) : Promise.resolve([]),
    tmdb.hasTmdb() ? tmdb.search(p.text).then(r => { r.byActor.forEach(x => why.set(x.t.id, `Avec ${x.who}`)); return [...r.titles, ...r.byActor.map(x => x.t)]; }) : wiki.search(q),
  ];
  if (p.known.length) ask.push(anime.byIds(p.known.slice(0, 6)));
  const shelf = p.genre || p.theme ? await browse({ genre: p.genre, theme: p.theme, sort: 'populaires' }).catch(() => []) : [], place = new Map(shelf.map((t, i) => [t.id, i]));
  const lists = await gather(ask).catch(e => { if (base.length) return []; throw e; }), known = new Set(p.known.map(i => `mal-${i}`));
  const all = dedupe([...base.map(f => f.t), ...markFree(free, [...lists.flat(), ...shelf])]).filter(inYear(p.year));
  for (const [id, n] of p.who) why.set(`mal-${id}`, `Personnage : ${n}`);
  const rank = new Map(lists.flatMap(l => l.map((t, i) => [t.id, i] as const)));
  const note = (t: Title) => {
    if (known.has(t.id) && !p.rough.size) return 2 - p.known.indexOf(+t.id.slice(4)) / 100;
    if (place.has(t.id)) return 1.5 - place.get(t.id)! / 100;
    return Math.max(relevance(p.text, t), why.has(t.id) ? 0.7 + 0.25 * fame(t) : 0) - Math.min(0.1, (rank.get(t.id) ?? 5) * 0.005);
  };
  return all.map(t => ({ t, n: note(t) })).filter(x => x.n > 0.3 || why.has(x.t.id) || rank.has(x.t.id)).sort((a, b) => b.n - a.n).slice(0, 80).map(({ t }) => ({ t, why: scoreTitle(p.text, { ...t, director: undefined }) < 0.5 ? why.get(t.id) : undefined }));
}

export async function details(id: string): Promise<Details> {
  const free = await freeTitles();
  if (id.startsWith('nami-')) {
    const t = free.find(x => x.id === id);
    if (!t) throw new Error('Ce titre n’est plus disponible dans NAMI.');
    return { ...t, freeTitle: t };
  }
  let d: Details;
  if (id.startsWith('mal-')) d = await anime.details(id);
  else if (id.startsWith('tvm-')) d = await tvmaze.details(id);
  else if (id.startsWith('wiki-')) { d = await wiki.details(id); const s = [...await local.films(), ...Object.values((await local.rankings()).titles)].find(t => t.id === id); d = { ...d, genres: d.genres.length ? d.genres : s?.genres ?? [], country: d.country ?? s?.country }; }
  else if (id.startsWith('tmdb-')) {
    if (!tmdb.hasTmdb()) throw new Error('Cette fiche vient de TMDB : ajoute ta clé gratuite dans Profil pour l’ouvrir.');
    d = await tmdb.details(id);
  } else throw new Error('Titre inconnu.');
  const f = findFree(free, d);
  return f ? { ...d, free: 'app', langs: f.langs, quality: f.quality, freeTitle: f } : d;
}
/** Résumé français : TMDB avec une clé, sinon Wikipédia. Le texte anglais reste si rien ne correspond. Appelé après l'ouverture de la fiche, pour ne jamais la retarder. */
export async function inFrench(d: Details): Promise<Details> {
  if (!/^(mal|tvm)-/.test(d.id) || d.overviewLang === 'fr') return d;
  const names = [d.title, d.original ?? '', ...(d.aliases ?? [])];
  if (d.kind === 'anime' && tmdb.hasTmdb()) {
    const fr = await tmdb.frenchOverview(d.original ?? d.title, d.year);
    if (fr) return { ...d, overview: fr.overview, overviewLang: 'fr', backdrop: d.backdrop ?? fr.backdrop };
  }
  const kept = await local.summary(d.id), fr = kept ? { overview: kept.o, title: kept.t } : await wiki.french(names, d.kind === 'serie' ? d.year : undefined, d.kind === 'anime' ? 'manga anime' : 'série télévisée').catch(() => undefined);
  return fr ? { ...d, overview: fr.overview, overviewLang: 'fr', title: d.kind === 'serie' && fr.title ? fr.title : d.title } : d;
}
export async function similar(d: Title & { similar?: Title[] }): Promise<Title[]> {
  if (d.similar?.length) return d.similar;
  if (d.id.startsWith('mal-')) return (await anime.details(d.id)).similar ?? [];
  const { near } = await import('../lib/recommend');
  return near(d, d.id.startsWith('nami-') ? await freeTitles() : d.kind === 'serie' ? await local.series() : await local.films(), 9);
}
export const episodes = (id: string, s: number): Promise<EpisodeInfo[]> => id.startsWith('mal-') ? anime.episodes(id) : id.startsWith('tvm-') ? tvmaze.episodes(id, s) : tmdb.episodes(id, s);
/** État des titres suivis, pour les alertes. */
export async function statusOf(l: Title[]): Promise<{ id: string; aired: number; season?: number; sequels?: string[] }[]> {
  const a = await anime.statusOf(l.filter(t => t.id.startsWith('mal-')).map(t => t.id)).catch(() => []);
  const s = await Promise.all(l.filter(t => t.id.startsWith('tvm-') || (t.id.startsWith('tmdb-tv-') && tmdb.hasTmdb())).slice(0, 15).map(t => (t.id.startsWith('tvm-') ? tvmaze : tmdb).statusOf(t.id).then(x => [{ id: t.id, ...x }], () => [])));
  return [...a.map(x => ({ id: x.id, aired: x.aired, sequels: x.sequels.filter(q => q.out).map(q => q.id) })), ...s.flat()];
}
