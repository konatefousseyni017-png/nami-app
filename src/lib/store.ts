import { useSyncExternalStore } from 'react';
import type { Lang, Title } from '../types';

export interface Entry { t: Title; at: number; off?: boolean }
export interface Progress extends Entry { s: number; e: number; ep: string; pos: number; dur: number; done?: boolean }
export interface News { id: string; t: Title; count: number; at: number }
export interface Settings { tmdbKey: string; gistToken: string; lang: Lang; autoNext: boolean; oled: boolean; notify: boolean }
export interface State {
  fav: Record<string, Entry>;
  later: Record<string, Entry>;
  progress: Record<string, Progress>;
  seen: Record<string, number>;
  news: News[];
  lastCheck: number;
  lastSync: number;
  recent: string[];
  settings: Settings;
}
const KEY = 'nami-v1';
export const empty = (): State => ({
  fav: {}, later: {}, progress: {}, seen: {}, news: [], lastCheck: 0, lastSync: 0, recent: [],
  settings: { tmdbKey: import.meta.env?.VITE_TMDB_KEY ?? '', gistToken: '', lang: 'VF', autoNext: true, oled: false, notify: false },
});
function load(): State {
  const base = empty();
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { ...base, ...s, settings: { ...base.settings, ...s.settings } };
  } catch { return base; }
}
let state = load();
const subs = new Set<() => void>();
export const getState = () => state;
export function setState(f: (s: State) => Partial<State>) {
  state = { ...state, ...f(state) };
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* stockage plein : l'état reste en mémoire */ }
  subs.forEach(x => x());
}
export function useStore<T>(pick: (s: State) => T): T {
  return useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f); }; }, () => pick(state));
}

/** Ne garde que l'essentiel d'un titre. */
export const slim = (t: Title): Title => ({
  id: t.id, kind: t.kind, title: t.title, poster: t.poster, backdrop: t.backdrop, genres: t.genres,
  year: t.year, rating: t.rating, free: t.free, episodes: t.episodes,
});
export const toggle = (list: 'fav' | 'later', t: Title) => setState(s => {
  const on = s[list][t.id] && !s[list][t.id].off;
  return { [list]: { ...s[list], [t.id]: { t: slim(t), at: Date.now(), off: on || undefined } } };
});
export const setSettings = (p: Partial<Settings>) => setState(s => ({ settings: { ...s.settings, ...p } }));
export const epKey = (id: string, s: number, e: number) => `${id}|${s}|${e}`;
export function saveProgress(t: Title, s: number, e: number, ep: string, pos: number, dur: number) {
  const done = dur > 0 && pos / dur > 0.93;
  setState(st => ({ progress: { ...st.progress, [epKey(t.id, s, e)]: { t: slim(t), s, e, ep, pos, dur, done: done || undefined, at: Date.now() } } }));
}
export const active = <T extends Entry>(r: Record<string, T>): T[] => Object.values(r).filter(x => !x.off).sort((a, b) => b.at - a.at);
/** Dernier épisode regardé de chaque titre. */
export function latestByTitle(p: Record<string, Progress>): Progress[] {
  const ids = new Set<string>();
  return active(p).filter(x => !ids.has(x.t.id) && ids.add(x.t.id));
}
export const removeHistory = (id?: string) => setState(s => ({
  progress: Object.fromEntries(Object.entries(s.progress).map(([k, v]) => [k, !id || v.t.id === id ? { ...v, off: true, pos: 0, at: Date.now() } : v])),
}));

/** Ce qui voyage entre appareils : jamais les clés personnelles. */
export const exportable = (s: State) => ({ app: 'nami', fav: s.fav, later: s.later, progress: s.progress });
export type Shared = ReturnType<typeof exportable>;
const newest = <T extends Entry>(a: Record<string, T>, b: Record<string, T>) => {
  const out = { ...a };
  for (const [k, v] of Object.entries(b ?? {})) if (v?.t?.id && typeof v.at === 'number' && (!out[k] || v.at > out[k].at)) out[k] = v;
  return out;
};
export function mergeShared(a: Shared, b: Shared): Shared {
  if (b?.app !== 'nami') throw new Error('Ce fichier ne vient pas de NAMI.');
  return { app: 'nami', fav: newest(a.fav, b.fav), later: newest(a.later, b.later), progress: newest(a.progress, b.progress) };
}
export const importShared = (b: Shared) => setState(s => { const { app: _, ...m } = mergeShared(exportable(s), b); return m; });
