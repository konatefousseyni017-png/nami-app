import { EN_FR } from '../lib/genres';
import { getJSON } from '../lib/http';
import type { Details, EpisodeInfo, Title } from '../types';
import { plain } from './anilist';

/** Fiches de séries et de dramas, sans clé (TVmaze, CC BY-SA). */
const API = 'https://api.tvmaze.com', ASIA: Record<string, string> = { Korean: 'KR', Japanese: 'JP', Chinese: 'CN', Thai: 'TH' };
/* eslint-disable @typescript-eslint/no-explicit-any */
export const toTitle = (s: any): Title => ({
  id: `tvm-${s.id}`, kind: 'serie', title: s.name, poster: s.image?.medium ?? undefined, overview: plain(s.summary), overviewLang: 'en',
  genres: [...new Set<string>([...(s.genres ?? []).map((g: string) => EN_FR[g]), s.type === 'Animation' ? 'Animation' : '', s.type === 'Documentary' ? 'Documentaire' : ''].filter(Boolean))],
  year: s.premiered ? +s.premiered.slice(0, 4) : undefined, date: s.premiered ?? undefined, rating: s.rating?.average ?? undefined, popularity: s.weight, country: ASIA[s.language] ?? s.network?.country?.code ?? s.webChannel?.country?.code,
});
/** Les animés japonais ont déjà leur fiche AniList, plus complète. */
const keep = (s: any) => !s.genres?.includes('Anime') && ['Scripted', 'Animation', 'Documentary'].includes(s.type);
export const search = async (q: string): Promise<Title[]> => (await getJSON<any[]>(`${API}/search/shows?q=${encodeURIComponent(q)}`)).map(x => x.show).filter(keep).map(toTitle);
/** Séries d'un acteur : le nom doit correspondre presque exactement. */
export async function byActor(q: string): Promise<{ who: string; t: Title }[]> {
  const p = (await getJSON<any[]>(`${API}/search/people?q=${encodeURIComponent(q)}`))[0];
  if (!p || p.score < 0.85) return [];
  const c = await getJSON<any[]>(`${API}/people/${p.person.id}/castcredits?embed=show`);
  return c.map(x => x._embedded?.show).filter(s => s && keep(s)).sort((a, b) => b.weight - a.weight).slice(0, 8).map(s => ({ who: p.person.name as string, t: toTitle(s) }));
}
const full = (id: string) => getJSON<any>(`${API}/shows/${id.slice(4)}?embed[]=episodes&embed[]=cast&embed[]=akas&embed[]=crew`, { ttl: 720 });
const STATUS: Record<string, string> = { Running: 'En cours', Ended: 'Terminée', 'To Be Determined': 'Suite non confirmée', 'In Development': 'En préparation' };
const now = () => Date.now();
export async function details(id: string): Promise<Details> {
  const s = await full(id), e = s._embedded, eps = e.episodes.filter((x: any) => x.number), out = eps.filter((x: any) => x.airstamp && +new Date(x.airstamp) <= now()), next = eps.find((x: any) => x.airstamp && +new Date(x.airstamp) > now());
  const fr = ['CA', 'FR'].map(c => e.akas.find((a: any) => a.country?.code === c)?.name).find(Boolean), t = toTitle(s), count = new Map<number, number>();
  for (const x of out) count.set(x.season, (count.get(x.season) ?? 0) + 1);
  return {
    ...t, title: fr ?? t.title, original: t.title, aliases: e.akas.map((a: any) => a.name), poster: s.image?.original ?? t.poster, runtime: s.averageRuntime ?? undefined, status: STATUS[s.status], episodes: out.length || undefined, lastEp: out.at(-1)?.number,
    cast: e.cast.slice(0, 10).map((c: any) => c.person.name), director: e.crew.filter((c: any) => c.type === 'Creator').map((c: any) => c.person.name).join(', ') || undefined,
    seasonsInfo: [...count].map(([n, c]) => ({ n, name: `Saison ${n}`, count: c })), next: next ? { ep: next.number, at: +new Date(next.airstamp) } : undefined,
  };
}
export const episodes = async (id: string, season: number): Promise<EpisodeInfo[]> =>
  (await full(id))._embedded.episodes.filter((e: any) => e.season === season && e.number).map((e: any) => ({ n: e.number, title: /^Episode \d+$/.test(e.name) ? `Épisode ${e.number}` : e.name, date: e.airdate || undefined, still: e.image?.medium, overview: plain(e.summary) }));
/** Épisodes diffusés et dernière saison commencée. */
export async function statusOf(id: string): Promise<{ aired: number; season: number }> {
  const out = (await full(id))._embedded.episodes.filter((x: any) => x.airstamp && +new Date(x.airstamp) <= now());
  return { aired: out.length, season: Math.max(0, ...out.map((x: any) => x.season)) };
}
