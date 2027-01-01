import { getJSON } from '../lib/http';
import { EN_FR } from '../lib/genres';
import { frenchTitle } from '../lib/known';
import type { Airing, Details, EpisodeInfo, Related, Title } from '../types';
import type { Sort } from './tmdb';

/** Fiches d'animés. Aucun lecteur vidéo ne vient d'ici. */
const EN = Object.fromEntries(Object.entries(EN_FR).filter(([a]) => !['Science-Fiction', 'Crime', 'Family', 'Children', 'History', 'War', 'Western'].includes(a)).map(([a, b]) => [b, a]));
const CORE = 'idMal title{romaji english native} synonyms coverImage{extraLarge} bannerImage description(asHtml:false) genres startDate{year month day} averageScore popularity episodes nextAiringEpisode{episode airingAt} format status countryOfOrigin';

/* eslint-disable @typescript-eslint/no-explicit-any */
async function ask(query: string, variables: Record<string, unknown> = {}, ttl = 360): Promise<any> {
  const body = JSON.stringify({ query, variables });
  const r = await getJSON<any>('https://graphql.anilist.co', { ttl, key: `anilist:${body}`, init: { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body } });
  return r.data;
}
export const plain = (s?: string) => s?.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&').replace(/\(Source: [^)]*\)/gi, '').replace(/\n{2,}/g, '\n').trim() || undefined;
const day = (d: any) => d?.year && d.month && d.day ? `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}` : undefined;
const aired = (m: any): number => m.nextAiringEpisode ? m.nextAiringEpisode.episode - 1 : m.status === 'NOT_YET_RELEASED' ? 0 : m.episodes ?? 0;
export function toTitle(a: any): Title {
  const fr = frenchTitle(a.idMal), names = [a.title.english, a.title.native, ...(a.synonyms ?? [])].filter(Boolean);
  return {
    id: `mal-${a.idMal}`, kind: 'anime', title: fr ?? a.title.english ?? a.title.romaji, original: a.title.romaji, aliases: names.length ? names : undefined,
    poster: a.coverImage?.extraLarge, backdrop: a.bannerImage ?? undefined, overview: plain(a.description), overviewLang: 'en',
    genres: [...new Set<string>((a.genres ?? []).map((g: string) => EN_FR[g]).filter(Boolean))],
    year: a.startDate?.year ?? undefined, date: day(a.startDate), country: a.countryOfOrigin ?? undefined,
    rating: a.averageScore ? a.averageScore / 10 : undefined, popularity: a.popularity ? a.popularity / 5000 : undefined, episodes: a.episodes ?? undefined,
    lastEp: a.format !== 'MOVIE' && aired(a) > 0 ? aired(a) : undefined,
  };
}
const titles = (l: any[]): Title[] => l.filter(a => a?.idMal).map(toTitle);
const list = async (args: string, vars = '', values = {}, page = 1, n = 24) =>
  titles((await ask(`query(${['$page:Int', vars].filter(Boolean).join(',')}){Page(page:$page,perPage:${n}){media(type:ANIME,isAdult:false,${args}){${CORE}}}}`, { page, ...values })).Page.media);

export function seasonOf(d = new Date(), shift = 0) {
  const i = d.getFullYear() * 4 + Math.floor(d.getMonth() / 3) + shift;
  return { year: Math.floor(i / 4), season: ['WINTER', 'SPRING', 'SUMMER', 'FALL'][i % 4] };
}
export type HomeKey = 'trend' | 'season' | 'popular' | 'top' | 'soon' | 'movies';
/** Une seule requête pour toutes les rangées d'animés de l'accueil. */
export async function home(): Promise<Record<HomeKey, Title[]>> {
  const now = seasonOf(), next = seasonOf(new Date(), 1), part = (k: HomeKey, a: string, n = 18) => `${k}:Page(perPage:${n}){media(type:ANIME,isAdult:false,${a}){${CORE}}}`;
  const d = await ask(`{${[part('trend', 'sort:TRENDING_DESC', 24), part('season', `season:${now.season},seasonYear:${now.year},sort:POPULARITY_DESC`), part('popular', 'sort:POPULARITY_DESC', 24),
    part('top', 'sort:SCORE_DESC,popularity_greater:60000'), part('soon', `season:${next.season},seasonYear:${next.year},sort:POPULARITY_DESC`), part('movies', 'format:MOVIE,sort:POPULARITY_DESC')].join('')}}`, {}, 180);
  return Object.fromEntries(Object.entries<any>(d).map(([k, v]) => [k, titles(v.media)])) as Record<HomeKey, Title[]>;
}
/** Épisodes diffusés entre deux dates (secondes), 250 au plus. */
export async function airing(from: number, to: number, desc = false): Promise<Airing[]> {
  const out: Airing[] = [];
  for (let page = 1; page <= (desc ? 1 : 5); page++) {
    const p = (await ask(`query($a:Int,$b:Int,$p:Int){Page(page:$p,perPage:50){pageInfo{hasNextPage} airingSchedules(airingAt_greater:$a,airingAt_lesser:$b,sort:${desc ? 'TIME_DESC' : 'TIME'}){episode airingAt media{${CORE} isAdult}}}}`, { a: from, b: to, p: page }, 60)).Page;
    for (const x of p.airingSchedules) if (x.media?.idMal && !x.media.isAdult) out.push({ t: toTitle(x.media), ep: x.episode, at: x.airingAt * 1000 });
    if (!p.pageInfo.hasNextPage) break;
  }
  return out;
}
export const byIds = async (ids: number[]): Promise<Title[]> => {
  if (!ids.length) return [];
  const l = titles((await ask(`query($i:[Int]){Page(perPage:50){media(type:ANIME,idMal_in:$i){${CORE}}}}`, { i: ids }, 720)).Page.media), at = (t: Title) => ids.indexOf(num(t.id));
  return l.sort((a, b) => at(a) - at(b));
};
/** Titres trouvés par leur nom, puis par le nom d'un personnage. */
export async function search(q: string): Promise<{ titles: Title[]; byCharacter: { who: string; t: Title }[] }> {
  const d = await ask(`query($q:String){a:Page(perPage:20){media(type:ANIME,isAdult:false,search:$q,sort:SEARCH_MATCH){${CORE}}} b:Page(perPage:3){characters(search:$q,sort:SEARCH_MATCH){name{full alternative} media(type:ANIME,sort:POPULARITY_DESC,perPage:3){nodes{${CORE}}}}}}`, { q });
  return { titles: titles(d.a.media), byCharacter: d.b.characters.flatMap((c: any) => titles(c.media.nodes).map(t => ({ who: c.name.full as string, t }))) };
}
export interface Range { genre?: string; page?: number; from?: number; to?: number; min?: number; sort: Sort; film?: boolean }
export function browse(o: Range): Promise<Title[]> {
  const g = o.genre && EN[o.genre];
  if (o.genre && !g) return Promise.resolve([]);
  const sort = { populaires: 'sort:POPULARITY_DESC', notes: 'sort:SCORE_DESC,popularity_greater:15000', recents: 'sort:START_DATE_DESC,status_not:NOT_YET_RELEASED', tendances: 'sort:TRENDING_DESC' }[o.sort];
  return list([sort, g ? 'genre:$g' : '', o.from ? `startDate_greater:${o.from}0000` : '', o.to ? `startDate_lesser:${o.to}1232` : '', o.min ? `averageScore_greater:${o.min * 10 - 1}` : '', o.film ? 'format:MOVIE' : ''].filter(Boolean).join(','), g ? '$g:String' : '', g ? { g } : {}, o.page);
}
const num = (id: string) => +id.replace('mal-', '');
const one = async (id: string, fields: string, ttl?: number) => (await ask(`query($id:Int){Media(idMal:$id,type:ANIME){${fields}}}`, { id: num(id) }, ttl)).Media;
const STATUS: Record<string, string> = { RELEASING: 'En cours de diffusion', FINISHED: 'Terminé', NOT_YET_RELEASED: 'À venir', CANCELLED: 'Annulé', HIATUS: 'En pause' };
export async function details(id: string): Promise<Details> {
  const m = await one(id, `${CORE} duration staff(perPage:8){edges{role node{name{full}}}} characters(sort:ROLE,perPage:8){edges{voiceActors(language:JAPANESE){name{full}}}} recommendations(perPage:9,sort:RATING_DESC){nodes{mediaRecommendation{${CORE}}}}`);
  if (!m) throw new Error('Cette fiche n’existe plus.');
  const n = aired(m);
  return {
    ...toTitle(m), runtime: m.duration ?? undefined, status: STATUS[m.status], director: m.staff.edges.find((e: any) => /^(chief )?director$/i.test(e.role))?.node.name.full,
    cast: [...new Set<string>(m.characters.edges.map((e: any) => e.voiceActors?.[0]?.name.full).filter(Boolean))], next: m.nextAiringEpisode ? { ep: m.nextAiringEpisode.episode, at: m.nextAiringEpisode.airingAt * 1000 } : undefined,
    seasonsInfo: m.format === 'MOVIE' || !n ? [] : [{ n: 1, name: 'Épisodes', count: n }], similar: titles(m.recommendations.nodes.map((x: any) => x.mediaRecommendation)),
  };
}
/** Suggestions liées à plusieurs titres aimés ; celles qui reviennent le plus passent devant. */
export async function likeThese(ids: number[]): Promise<Title[]> {
  if (!ids.length) return [];
  const d = await ask(`query($i:[Int]){Page(perPage:12){media(type:ANIME,idMal_in:$i){recommendations(perPage:10,sort:RATING_DESC){nodes{rating mediaRecommendation{${CORE}}}}}}}`, { i: ids.slice(0, 12) }, 1440), score = new Map<string, { t: Title; n: number }>();
  for (const m of d.Page.media) m.recommendations.nodes.forEach((x: any, i: number) => {
    const t = titles([x.mediaRecommendation])[0];
    if (t && !ids.includes(num(t.id))) score.set(t.id, { t, n: (score.get(t.id)?.n ?? 0) + 10 - i });
  });
  return [...score.values()].sort((a, b) => b.n - a.n).map(x => x.t);
}
const FORMAT: Record<string, string> = { TV: 'Série', TV_SHORT: 'Série courte', MOVIE: 'Film', SPECIAL: 'Épisode spécial', OVA: 'OVA', ONA: 'Série web', MUSIC: 'Clip' };
/** Parcourt suites et préquelles de proche en proche, et range le tout par date de sortie. */
export async function family(id: string): Promise<Related[]> {
  const found = new Map<number, Related>(), visited = new Set<number>(), N = 'idMal type format title{romaji english} startDate{year month day} coverImage{extraLarge} episodes status';
  const put = (n: any, main: boolean) => { const old = found.get(n.idMal); if (!old || (main && !old.main)) found.set(n.idMal, { id: `mal-${n.idMal}`, title: frenchTitle(n.idMal) ?? n.title.english ?? n.title.romaji, poster: n.coverImage?.extraLarge, format: FORMAT[n.format] ?? 'Série', year: n.startDate?.year ?? undefined, date: day(n.startDate), episodes: n.episodes ?? undefined, main }); };
  let todo = [num(id)];
  for (let round = 0; round < 4 && todo.length && found.size < 40; round++) {
    const l = (await ask(`query($i:[Int]){Page(perPage:25){media(type:ANIME,idMal_in:$i){${N} relations{edges{relationType node{${N}}}}}}}`, { i: todo.slice(0, 25) }, 4320)).Page.media;
    const next: number[] = [];
    for (const m of l) {
      visited.add(m.idMal);
      if (!found.has(m.idMal)) put(m, true);
      const main = found.get(m.idMal)!.main;
      for (const { relationType: r, node: n } of m.relations.edges) {
        if (n.type !== 'ANIME' || !n.idMal || n.format === 'MUSIC' || !['PREQUEL', 'SEQUEL', 'PARENT', 'SIDE_STORY', 'SPIN_OFF', 'SUMMARY'].includes(r)) continue;
        const line = ['PREQUEL', 'SEQUEL', 'PARENT'].includes(r);
        put(n, main && line && n.format !== 'SPECIAL');
        if (line && !visited.has(n.idMal)) next.push(n.idMal);
      }
    }
    todo = [...new Set(next)].filter(x => !visited.has(x));
  }
  return found.size < 2 ? [] : [...found.values()].sort((a, b) => (a.date ?? `${a.year ?? 9999}`).localeCompare(b.date ?? `${b.year ?? 9999}`));
}
export async function episodes(id: string): Promise<EpisodeInfo[]> {
  const m = await one(id, 'episodes status nextAiringEpisode{episode} streamingEpisodes{title thumbnail}');
  const names = new Map<number, { title: string; still?: string }>((m.streamingEpisodes ?? []).map((e: any) => [/^Episode (\d+)\s*[-–]\s*(.+)/.exec(e.title), e.thumbnail]).filter((x: any) => x[0]).map(([x, still]: any) => [+x[1], { title: x[2], still }]));
  return Array.from({ length: Math.min(aired(m), 2000) }, (_, i) => ({ n: i + 1, title: names.get(i + 1)?.title ?? `Épisode ${i + 1}`, still: names.get(i + 1)?.still }));
}
/** État de plusieurs titres suivis, en une requête. */
export async function statusOf(ids: string[]): Promise<{ id: string; aired: number; sequels: { id: string; title: string; out: boolean }[] }[]> {
  if (!ids.length) return [];
  const d = await ask('query($i:[Int]){Page(perPage:50){media(type:ANIME,idMal_in:$i){idMal episodes status nextAiringEpisode{episode} relations{edges{relationType node{idMal type format status title{romaji english}}}}}}}', { i: ids.map(num) }, 170);
  return d.Page.media.map((m: any) => ({ id: `mal-${m.idMal}`, aired: aired(m), sequels: m.relations.edges.filter((e: any) => e.relationType === 'SEQUEL' && e.node.type === 'ANIME' && e.node.idMal).map((e: any) => ({ id: `mal-${e.node.idMal}`, title: e.node.title.english ?? e.node.title.romaji, out: e.node.status !== 'NOT_YET_RELEASED' })) }));
}
