import { GENRES } from '../lib/genres';
import * as anilist from './anilist';
import * as jikan from './jikan';
import type { HomeKey, Range } from './anilist';
import type { Title } from '../types';

let downUntil = 0;
/** AniList d'abord ; s'il tombe, Jikan prend le relais pendant dix minutes. */
export async function withBackup<T>(first: () => Promise<T>, backup: () => Promise<T>): Promise<T> {
  if (Date.now() < downUntil) return backup();
  try { return await first(); } catch (e) {
    if (!navigator.onLine) throw e;
    downUntil = Date.now() + 600e3;
    return backup();
  }
}
export const home = () => withBackup(anilist.home, async (): Promise<Record<HomeKey, Title[]>> => {
  const [trend, popular, top, soon, movies] = await Promise.all([jikan.season(), jikan.top('bypopularity'), jikan.top(), jikan.upcoming(), jikan.browse({ sort: 'populaires', film: true })]);
  return { trend, season: trend, popular, top, soon, movies };
});
export const search = (q: string) => withBackup(() => anilist.search(q), async () => ({ titles: await jikan.search(q), byCharacter: [] }));
export const browse = (o: Range) => withBackup(() => anilist.browse(o), () => jikan.browse({ ...o, genre: GENRES.find(g => g.name === o.genre)?.anime }));
export const details = (id: string) => withBackup(() => anilist.details(id), () => jikan.details(id));
export const episodes = (id: string) => withBackup(() => anilist.episodes(id), () => jikan.episodes(id));
export const { airing, byIds, family, likeThese, statusOf } = anilist;
