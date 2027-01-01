import { getJSON } from '../lib/http';
import { jikanGenres } from '../lib/genres';
import type { Details, EpisodeInfo, Title } from '../types';
import type { Sort } from './tmdb';

const API = 'https://api.jikan.moe/v4';
const call = <T,>(path: string, ttl = 360) => getJSON<T>(API + path, { ttl, slow: true });

/* eslint-disable @typescript-eslint/no-explicit-any */
export function toTitle(a: any): Title {
  const date = a.aired?.from?.slice(0, 10);
  const fr = a.titles?.find((t: any) => t.type === 'French')?.title;
  return {
    id: `mal-${a.mal_id}`, kind: 'anime', title: fr ?? a.title_english ?? a.title, original: a.title,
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
export const search = (q: string) => list(`/anime?sfw=true&limit=15&q=${encodeURIComponent(q)}`);
export function browse(o: { sort: Sort; genre?: number; page?: number }) {
  const p = `page=${o.page ?? 1}&limit=24&sfw=true`;
  if (!o.genre && o.sort !== 'recents') return list(`/top/anime?${p}${o.sort === 'populaires' ? '&filter=bypopularity' : ''}`);
  const sort = { populaires: 'order_by=members&sort=desc', notes: 'order_by=score&sort=desc&min_score=6', recents: 'order_by=start_date&sort=desc&status=airing' }[o.sort];
  return list(`/anime?${p}&${sort}${o.genre ? `&genres=${o.genre}` : ''}`);
}
const num = (id: string) => id.replace('mal-', '');
export async function details(id: string): Promise<Details> {
  const a = (await call<any>(`/anime/${num(id)}/full`)).data;
  const t = toTitle(a);
  return {
    ...t, trailer: a.trailer?.youtube_id ?? a.trailer?.embed_url?.match(/embed\/([\w-]{11})/)?.[1],
    status: a.status === 'Currently Airing' ? 'En cours de diffusion' : a.status === 'Finished Airing' ? 'Terminé' : 'À venir',
    seasonsInfo: a.type === 'Movie' ? [] : [{ n: 1, name: 'Épisodes', count: a.episodes ?? 0 }],
    // Jikan ne précise pas le pays : on le dit dans l'interface.
    providers: { free: [], paid: (a.streaming ?? []).map((s: any) => ({ name: s.name, url: s.url })), verifiedCanada: false },
  };
}
export async function similar(id: string): Promise<Title[]> {
  const r = await call<any>(`/anime/${num(id)}/recommendations`, 2880);
  return r.data.slice(0, 9).map((x: any) => toTitle(x.entry));
}
export async function episodes(id: string): Promise<EpisodeInfo[]> {
  const first = await call<any>(`/anime/${num(id)}/episodes`);
  return first.data.map((e: any) => ({ n: e.mal_id, title: e.title, date: e.aired?.slice(0, 10) }));
}
export async function airedCount(id: string): Promise<number> {
  let r = await call<any>(`/anime/${num(id)}/episodes`, 300);
  const last = r.pagination?.last_visible_page ?? 1;
  if (last > 1) r = await call<any>(`/anime/${num(id)}/episodes?page=${last}`, 300);
  const now = Date.now();
  return Math.max(0, ...r.data.filter((e: any) => !e.aired || +new Date(e.aired) <= now).map((e: any) => e.mal_id));
}
