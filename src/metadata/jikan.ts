import { getJSON } from '../lib/http';
import { jikanGenres } from '../lib/genres';
import { frenchTitle } from '../lib/known';
import type { Details, EpisodeInfo, Title } from '../types';
import type { Range } from './anilist';

/** Relais d'AniList : même identifiant MyAnimeList, donc mêmes favoris et même progression. */
const API = 'https://api.jikan.moe/v4';
const call = <T,>(path: string, ttl = 360) => getJSON<T>(API + path, { ttl, slow: true });

/* eslint-disable @typescript-eslint/no-explicit-any */
export function toTitle(a: any): Title {
  const date = a.aired?.from?.slice(0, 10), fr = frenchTitle(a.mal_id) ?? a.titles?.find((t: any) => t.type === 'French')?.title;
  return {
    id: `mal-${a.mal_id}`, kind: 'anime', title: fr ?? a.title_english ?? a.title, original: a.title, aliases: [a.title_english, a.title_japanese].filter(Boolean),
    poster: a.images?.webp?.large_image_url ?? a.images?.jpg?.large_image_url,
    overview: a.synopsis?.replace(/\s*\[Written by MAL Rewrite\]\s*$/, '') || undefined, overviewLang: 'en',
    genres: jikanGenres([...(a.genres ?? []), ...(a.themes ?? [])].map((g: any) => g.mal_id)),
    year: a.year ?? (date ? +date.slice(0, 4) : undefined), date, rating: a.score ?? undefined,
    popularity: a.members ? a.members / 20000 : undefined, episodes: a.episodes ?? undefined,
  };
}
const list = async (path: string) => {
  const seen = new Set<number>();
  return (await call<any>(path)).data.filter((a: any) => !seen.has(a.mal_id) && seen.add(a.mal_id)).map(toTitle) as Title[];
};
export const season = () => list('/seasons/now?sfw=true&limit=24');
export const upcoming = () => list('/seasons/upcoming?sfw=true&limit=12');
export const top = (filter = '') => list(`/top/anime?sfw=true&limit=24${filter && `&filter=${filter}`}`);
export const search = (q: string) => list(`/anime?sfw=true&limit=15&q=${encodeURIComponent(q)}`);
export function browse(o: Omit<Range, 'genre'> & { genre?: number }) {
  const sort = { populaires: 'order_by=members&sort=desc', notes: 'order_by=score&sort=desc', recents: 'order_by=start_date&sort=desc&status=airing', tendances: 'order_by=members&sort=desc&status=airing' }[o.sort];
  return list(`/anime?page=${o.page ?? 1}&limit=24&sfw=true&${sort}${o.genre ? `&genres=${o.genre}` : ''}${o.from ? `&start_date=${o.from}-01-01` : ''}${o.to ? `&end_date=${o.to}-12-31` : ''}${o.min ? `&min_score=${o.min}` : ''}${o.film ? '&type=movie' : ''}`);
}
const num = (id: string) => id.replace('mal-', '');
export async function details(id: string): Promise<Details> {
  const a = (await call<any>(`/anime/${num(id)}/full`)).data;
  return { ...toTitle(a), status: a.status === 'Currently Airing' ? 'En cours de diffusion' : a.status === 'Finished Airing' ? 'Terminé' : 'À venir', seasonsInfo: a.type === 'Movie' ? [] : [{ n: 1, name: 'Épisodes', count: a.episodes ?? 0 }] };
}
export const episodes = async (id: string): Promise<EpisodeInfo[]> =>
  (await call<any>(`/anime/${num(id)}/episodes`)).data.map((e: any) => ({ n: e.mal_id, title: e.title, date: e.aired?.slice(0, 10) }));
