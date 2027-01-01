import { getJSON } from '../lib/http';
import { tmdbGenres } from '../lib/genres';
import { getState } from '../lib/store';
import type { Details, EpisodeInfo, Kind, Title } from '../types';

/** Fiches de films et séries, avec la clé personnelle gratuite de l'utilisateur. */

const API = 'https://api.themoviedb.org/3';
const img = (p: string | null | undefined, w: string) => p ? `https://image.tmdb.org/t/p/${w}${p}` : undefined;
export const hasTmdb = () => !!getState().settings.tmdbKey;

export function auth(key: string, params: Record<string, string>) {
  const q = new URLSearchParams({ language: 'fr-CA', region: 'CA', ...params });
  const cacheId = q.toString();
  const v4 = key.length > 40; // jeton de lecture (v4) ou clé courte (v3)
  if (!v4) q.set('api_key', key);
  return { q, cacheId, init: v4 ? { headers: { Authorization: `Bearer ${key}` } } : undefined };
}
async function call<T>(path: string, params: Record<string, string> = {}, ttl = 360): Promise<T> {
  const a = auth(getState().settings.tmdbKey, params);
  // La clé personnelle n'entre pas dans le nom du cache.
  return getJSON<T>(`${API}${path}?${a.q}`, { ttl, key: `tmdb${path}?${a.cacheId}`, init: a.init });
}
export async function testKey(key: string): Promise<boolean> {
  const a = auth(key, {});
  const r = await fetch(`${API}/configuration?${a.q}`, a.init);
  if (r.status === 401) return false;
  if (!r.ok) throw new Error('TMDB ne répond pas');
  return true;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export function toTitle(r: any, type?: 'movie' | 'tv'): Title {
  const tv = (type ?? r.media_type) === 'tv';
  const ids: number[] = r.genre_ids ?? r.genres?.map((g: any) => g.id) ?? [];
  const anime = ids.includes(16) && r.original_language === 'ja';
  const date = tv ? r.first_air_date : r.release_date;
  return {
    id: `tmdb-${tv ? 'tv' : 'movie'}-${r.id}`, kind: anime ? 'anime' : tv ? 'serie' : 'film',
    title: (tv ? r.name : r.title) ?? '', original: tv ? r.original_name : r.original_title,
    country: r.origin_country?.[0] ?? r.production_countries?.[0]?.iso_3166_1,
    poster: img(r.poster_path, 'w500'), backdrop: img(r.backdrop_path, 'w1280'),
    overview: r.overview || undefined, overviewLang: 'fr', genres: tmdbGenres(tv ? 'serie' : 'film', ids),
    year: date ? +date.slice(0, 4) : undefined, date: date || undefined,
    rating: r.vote_count > 5 ? r.vote_average : undefined, popularity: r.popularity,
  };
}
const raw = async (path: string, params: Record<string, string>): Promise<any[]> => (await call<any>(path, { include_adult: 'false', ...params })).results;
const list = async (path: string, params: Record<string, string>, type?: 'movie' | 'tv') => (await raw(path, params)).filter(r => r.media_type !== 'person').map(r => toTitle(r, type));

export type Sort = 'populaires' | 'notes' | 'recents' | 'tendances';
const today = () => new Date().toISOString().slice(0, 10);
const typeOf = (k: Kind) => k === 'film' ? 'movie' as const : 'tv' as const;

export const trending = (k?: Kind, span: 'day' | 'week' = 'week') => list(`/trending/${k ? typeOf(k) : 'all'}/${span}`, {}, k && typeOf(k));
/** Titres, puis filmographie des personnes trouvées. */
export async function search(q: string): Promise<{ titles: Title[]; byActor: { who: string; t: Title }[] }> {
  const r = await raw('/search/multi', { query: q });
  return { titles: r.filter(x => x.media_type !== 'person').map(x => toTitle(x)), byActor: r.filter(x => x.media_type === 'person').slice(0, 2).flatMap(x => (x.known_for ?? []).map((k: any) => ({ who: x.name as string, t: toTitle(k) }))) };
}
export interface Discover { sort: Sort; genre?: number; page?: number; from?: number; to?: number; min?: number; countries?: string[]; keyword?: number }
export function discover(k: 'film' | 'serie', o: Discover) {
  const d = k === 'film' ? 'primary_release_date' : 'first_air_date', last = o.to ? `${o.to}-12-31` : today();
  return list(`/discover/${typeOf(k)}`, {
    page: String(o.page ?? 1),
    sort_by: o.sort === 'notes' ? 'vote_average.desc' : o.sort === 'recents' ? `${d}.desc` : 'popularity.desc',
    'vote_count.gte': o.sort === 'notes' ? '400' : o.sort === 'recents' ? '5' : '0', [`${d}.lte`]: last < today() ? last : today(),
    ...(o.from ? { [`${d}.gte`]: `${o.from}-01-01` } : {}), ...(o.min ? { 'vote_average.gte': String(o.min) } : {}), ...(o.genre ? { with_genres: String(o.genre) } : {}),
    ...(o.countries ? { with_origin_country: o.countries.join('|') } : {}), ...(o.keyword ? { with_keywords: String(o.keyword) } : {}),
  }, typeOf(k));
}
export const upcoming = () => list('/movie/upcoming', {}, 'movie');

const STATUS: Record<string, string> = { Released: 'Sorti', 'Returning Series': 'En cours', Ended: 'Terminée', Canceled: 'Annulée', 'In Production': 'En production', 'Post Production': 'En production', Planned: 'Annoncé' };
export async function details(id: string): Promise<Details> {
  const [, type, n] = id.split('-') as [string, 'movie' | 'tv', string], r = await call<any>(`/${type}/${n}`, { append_to_response: 'credits,recommendations' }), t = toTitle(r, type), next = r.next_episode_to_air;
  return {
    ...t, runtime: r.runtime ?? r.episode_run_time?.[0], status: STATUS[r.status], episodes: r.last_episode_to_air ? r.number_of_episodes : undefined, lastEp: r.last_episode_to_air?.episode_number,
    cast: r.credits?.cast?.slice(0, 10).map((c: any) => c.name), director: (r.created_by?.length ? r.created_by : r.credits?.crew?.filter((c: any) => c.job === 'Director'))?.map((c: any) => c.name).join(', ') || undefined,
    seasonsInfo: r.seasons?.filter((s: any) => s.season_number > 0).map((s: any) => ({ n: s.season_number, name: s.name, count: s.episode_count })),
    similar: r.recommendations?.results?.slice(0, 9).map((x: any) => toTitle(x, type)), next: next ? { ep: next.episode_number, at: +new Date(`${next.air_date}T12:00:00`) } : undefined,
  };
}
export async function episodes(id: string, season: number): Promise<EpisodeInfo[]> {
  const r = await call<any>(`/tv/${id.split('-')[2]}/season/${season}`);
  return r.episodes.map((e: any) => ({ n: e.episode_number, title: e.name, date: e.air_date, overview: e.overview || undefined, still: img(e.still_path, 'w300') }));
}
/** Épisodes diffusés et dernière saison commencée. */
export async function statusOf(id: string): Promise<{ aired: number; season: number }> {
  const r = await call<any>(`/tv/${id.split('-')[2]}`, {}, 300), last = r.last_episode_to_air;
  if (!last) return { aired: 0, season: 0 };
  return { season: last.season_number, aired: r.seasons.filter((s: any) => s.season_number > 0 && s.season_number < last.season_number).reduce((a: number, s: any) => a + s.episode_count, 0) + last.episode_number };
}
/** Résumé français d'un animé. */
export async function frenchOverview(title: string, year?: number) {
  const r = await list('/search/tv', { query: title }, 'tv').catch(() => [] as Title[]);
  const t = r.find(x => x.kind === 'anime' && (!year || !x.year || Math.abs(x.year - year) <= 1));
  return t?.overview ? { overview: t.overview, backdrop: t.backdrop, title: t.title } : undefined;
}
