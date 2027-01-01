import { GENRES } from '../lib/genres';
import * as anilist from './anilist';
import * as jikan from './jikan';
import type { Sort } from './tmdb';

let downUntil = 0;
/** Jikan d'abord ; s'il tombe, AniList prend le relais pendant dix minutes. */
export async function withBackup<T>(first: () => Promise<T>, backup: () => Promise<T>): Promise<T> {
  if (Date.now() < downUntil) return backup();
  try { return await first(); } catch (e) {
    if (!navigator.onLine) throw e;
    downUntil = Date.now() + 600e3;
    return backup();
  }
}
export const season = () => withBackup(jikan.season, anilist.season);
export const upcoming = () => withBackup(jikan.upcoming, anilist.upcoming);
export const search = (q: string) => withBackup(() => jikan.search(q), () => anilist.search(q));
export const browse = (o: { sort: Sort; genre?: string; page?: number }) =>
  withBackup(() => jikan.browse({ ...o, genre: GENRES.find(g => g.name === o.genre)?.anime }), () => anilist.browse(o));
export const details = (id: string) => withBackup(() => jikan.details(id), () => anilist.details(id));
export const similar = (id: string) => withBackup(() => jikan.similar(id), () => anilist.similar(id));
export const episodes = (id: string) => withBackup(() => jikan.episodes(id), () => anilist.episodes(id));
export const airedCount = (id: string) => withBackup(() => jikan.airedCount(id), () => anilist.airedCount(id));
