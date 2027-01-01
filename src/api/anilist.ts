import { getJSON } from '../lib/http';
import type { Details, EpisodeInfo, Title } from '../types';
import type { Sort } from './tmdb';

/** Relais de Jikan : même identifiant MyAnimeList, donc mêmes fiches, favoris et progression. */
const FR: Record<string, string> = { Action: 'Action', Adventure: 'Aventure', Romance: 'Romance', Horror: 'Horreur', Comedy: 'Comédie', Fantasy: 'Fantastique', 'Sci-Fi': 'Science-fiction', Drama: 'Drame', Mystery: 'Mystère', Thriller: 'Thriller', Sports: 'Sport', Supernatural: 'Surnaturel', 'Slice of Life': 'Tranche de vie', Music: 'Musique' };
const EN = Object.fromEntries(Object.entries(FR).map(([a, b]) => [b, a]));
const CORE = 'idMal title{romaji english} coverImage{extraLarge} bannerImage description(asHtml:false) genres startDate{year month day} averageScore popularity episodes nextAiringEpisode{episode} format';

/* eslint-disable @typescript-eslint/no-explicit-any */
async function ask(query: string, variables: Record<string, unknown> = {}, ttl = 360): Promise<any> {
  const body = JSON.stringify({ query, variables });
  const r = await getJSON<any>('https://graphql.anilist.co', { ttl, key: `anilist:${body}`, init: { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body } });
  return r.data;
}
const plain = (s?: string) => s?.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&').replace(/\n{2,}/g, '\n').trim() || undefined;
export function toTitle(a: any): Title {
  const d = a.startDate ?? {}, p = (n: number) => String(n).padStart(2, '0');
  return {
    id: `mal-${a.idMal}`, kind: 'anime', title: a.title.english ?? a.title.romaji, original: a.title.romaji,
    poster: a.coverImage?.extraLarge, backdrop: a.bannerImage ?? undefined, overview: plain(a.description), overviewLang: 'en',
    genres: (a.genres ?? []).map((g: string) => FR[g]).filter(Boolean),
    year: d.year ?? undefined, date: d.year && d.month && d.day ? `${d.year}-${p(d.month)}-${p(d.day)}` : undefined,
    rating: a.averageScore ? a.averageScore / 10 : undefined, popularity: a.popularity ? a.popularity / 5000 : undefined, episodes: a.episodes ?? undefined,
  };
}
const list = async (args: string, vars = '', values = {}, page = 1, n = 24) =>
  (await ask(`query(${['$page:Int', vars].filter(Boolean).join(',')}){Page(page:$page,perPage:${n}){media(type:ANIME,isAdult:false,${args}){${CORE}}}}`, { page, ...values })).Page.media.filter((a: any) => a.idMal).map(toTitle) as Title[];
export function seasonOf(d = new Date(), shift = 0) {
  const i = d.getFullYear() * 4 + Math.floor(d.getMonth() / 3) + shift;
  return { year: Math.floor(i / 4), season: ['WINTER', 'SPRING', 'SUMMER', 'FALL'][i % 4] };
}
const bySeason = (shift: number) => { const s = seasonOf(new Date(), shift); return list(`season:${s.season},seasonYear:${s.year},sort:POPULARITY_DESC`); };
export const season = () => bySeason(0);
export const upcoming = () => bySeason(1);
export const search = (q: string) => list('search:$q,sort:SEARCH_MATCH', '$q:String', { q }, 1, 15);
export function browse(o: { sort: Sort; genre?: string; page?: number }): Promise<Title[]> {
  const g = o.genre && EN[o.genre];
  if (o.genre && !g) return Promise.resolve([]);
  const sort = { populaires: 'sort:POPULARITY_DESC', notes: 'sort:SCORE_DESC,popularity_greater:20000', recents: 'sort:START_DATE_DESC,status:RELEASING' }[o.sort];
  return list(`${sort}${g ? ',genre:$g' : ''}`, g ? '$g:String' : '', g ? { g } : {}, o.page);
}
const num = (id: string) => +id.replace('mal-', '');
const one = async (id: string, fields: string, ttl?: number) => (await ask(`query($id:Int){Media(idMal:$id,type:ANIME){${fields}}}`, { id: num(id) }, ttl)).Media;
const aired = (m: any): number => m.nextAiringEpisode ? m.nextAiringEpisode.episode - 1 : m.status === 'NOT_YET_RELEASED' ? 0 : m.episodes ?? 0;
export async function details(id: string): Promise<Details> {
  const m = await one(id, `${CORE} status duration trailer{id site} externalLinks{site url type}`);
  const status: Record<string, string> = { RELEASING: 'En cours de diffusion', FINISHED: 'Terminé', NOT_YET_RELEASED: 'À venir' };
  return {
    ...toTitle(m), trailer: m.trailer?.site === 'youtube' ? m.trailer.id : undefined, runtime: m.duration ?? undefined, status: status[m.status],
    seasonsInfo: m.format === 'MOVIE' || !aired(m) ? [] : [{ n: 1, name: 'Épisodes', count: aired(m) }],
    providers: { free: [], paid: [...new Map<string, any>((m.externalLinks ?? []).filter((l: any) => l.type === 'STREAMING').map((l: any) => [l.site, { name: l.site, url: l.url }])).values()], verifiedCanada: false },
  };
}
export const similar = async (id: string): Promise<Title[]> =>
  (await one(id, `recommendations(perPage:9,sort:RATING_DESC){nodes{mediaRecommendation{${CORE}}}}`, 2880)).recommendations.nodes.map((n: any) => n.mediaRecommendation).filter((a: any) => a?.idMal).map(toTitle);
export async function episodes(id: string): Promise<EpisodeInfo[]> {
  const m = await one(id, 'episodes status nextAiringEpisode{episode} streamingEpisodes{title}');
  const names = new Map<number, string>((m.streamingEpisodes ?? []).map((e: any) => /^Episode (\d+)\s*[-–]\s*(.+)/.exec(e.title)).filter(Boolean).map((x: any) => [+x[1], x[2]]));
  return Array.from({ length: Math.min(aired(m), 300) }, (_, i) => ({ n: i + 1, title: names.get(i + 1) ?? `Épisode ${i + 1}` }));
}
export const airedCount = async (id: string): Promise<number> => aired(await one(id, 'episodes status nextAiringEpisode{episode}', 300));
