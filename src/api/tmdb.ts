import { getJSON } from '../lib/http';
import { tmdbGenres } from '../lib/genres';
import { getState } from '../lib/store';
import type { Details, EpisodeInfo, Kind, Provider, Title } from '../types';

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
    poster: img(r.poster_path, 'w342'), backdrop: img(r.backdrop_path, 'w780'),
    overview: r.overview || undefined, overviewLang: 'fr', genres: tmdbGenres(tv ? 'serie' : 'film', ids),
    year: date ? +date.slice(0, 4) : undefined, date: date || undefined,
    rating: r.vote_count > 5 ? r.vote_average : undefined, popularity: r.popularity,
  };
}
const list = async (path: string, params: Record<string, string>, type?: 'movie' | 'tv') =>
  (await call<any>(path, { include_adult: 'false', ...params })).results.filter((r: any) => r.media_type !== 'person').map((r: any) => toTitle(r, type)) as Title[];

export type Sort = 'populaires' | 'notes' | 'recents';
const today = () => new Date().toISOString().slice(0, 10);
const typeOf = (k: Kind) => k === 'film' ? 'movie' as const : 'tv' as const;

export const trending = (k?: Kind) => list(`/trending/${k ? typeOf(k) : 'all'}/week`, {}, k && typeOf(k));
export const search = (q: string) => list('/search/multi', { query: q });
export function discover(k: 'film' | 'serie', o: { sort: Sort; genre?: number; page?: number; free?: boolean }) {
  const d = k === 'film' ? 'primary_release_date' : 'first_air_date';
  return list(`/discover/${typeOf(k)}`, {
    page: String(o.page ?? 1),
    sort_by: o.sort === 'notes' ? 'vote_average.desc' : o.sort === 'recents' ? `${d}.desc` : 'popularity.desc',
    'vote_count.gte': o.sort === 'notes' ? '400' : o.sort === 'recents' ? '5' : '0',
    [`${d}.lte`]: today(),
    ...(o.genre ? { with_genres: String(o.genre) } : {}),
    // Gratuit ou gratuit avec publicité, au Canada uniquement.
    ...(o.free ? { watch_region: 'CA', with_watch_monetization_types: 'free|ads' } : {}),
  }, typeOf(k)).then(x => o.free ? x.map(t => ({ ...t, free: 'externe' as const })) : x);
}

export async function details(id: string): Promise<Details> {
  const [, type, n] = id.split('-') as [string, 'movie' | 'tv', string];
  const r = await call<any>(`/${type}/${n}`, {
    append_to_response: 'videos,credits,recommendations,watch/providers', include_video_language: 'fr,en,ja',
  });
  const ca = r['watch/providers']?.results?.CA;
  const prov = (x: any[] = []): Provider[] => x.map(p => ({ name: p.provider_name, logo: img(p.logo_path, 'w92') }));
  const uniq = (x: Provider[]) => [...new Map(x.map(p => [p.name, p])).values()];
  const vids = (r.videos?.results ?? []).filter((v: any) => v.site === 'YouTube' && ['Trailer', 'Teaser'].includes(v.type));
  vids.sort((a: any, b: any) => +(b.iso_639_1 === 'fr') - +(a.iso_639_1 === 'fr') || +(b.type === 'Trailer') - +(a.type === 'Trailer'));
  const free = uniq([...prov(ca?.free), ...prov(ca?.ads)]);
  const t = toTitle(r, type);
  return {
    ...t, backdrop: img(r.backdrop_path, 'w1280'), trailer: vids[0]?.key,
    runtime: r.runtime ?? r.episode_run_time?.[0], status: r.status,
    episodes: r.last_episode_to_air ? r.number_of_episodes : undefined,
    cast: r.credits?.cast?.slice(0, 8).map((c: any) => c.name),
    seasonsInfo: r.seasons?.filter((s: any) => s.season_number > 0).map((s: any) => ({ n: s.season_number, name: s.name, count: s.episode_count })),
    similar: r.recommendations?.results?.slice(0, 9).map((x: any) => toTitle(x, type)),
    providers: { link: ca?.link, free, paid: uniq([...prov(ca?.flatrate), ...prov(ca?.rent), ...prov(ca?.buy)]), verifiedCanada: true },
    free: free.length ? 'externe' : undefined,
  };
}
export async function episodes(id: string, season: number): Promise<EpisodeInfo[]> {
  const r = await call<any>(`/tv/${id.split('-')[2]}/season/${season}`);
  return r.episodes.map((e: any) => ({ n: e.episode_number, title: e.name, date: e.air_date, overview: e.overview }));
}
/** Nombre d'épisodes réellement diffusés. */
export async function airedCount(id: string): Promise<number> {
  const r = await call<any>(`/tv/${id.split('-')[2]}`, {}, 300), last = r.last_episode_to_air;
  if (!last) return 0;
  return r.seasons.filter((s: any) => s.season_number > 0 && s.season_number < last.season_number).reduce((a: number, s: any) => a + s.episode_count, 0) + last.episode_number;
}
/** Résumé français d'un animé connu par Jikan. */
export async function frenchOverview(title: string, year?: number) {
  const r = await list('/search/tv', { query: title }, 'tv').catch(() => [] as Title[]);
  const t = r.find(x => x.kind === 'anime' && (!year || !x.year || Math.abs(x.year - year) <= 1));
  return t?.overview ? { overview: t.overview, backdrop: t.backdrop, title: t.title } : undefined;
}
