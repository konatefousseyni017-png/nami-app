import { useSyncExternalStore } from 'react';
import type { Lang, Title } from '../types';
import { FIRST_TASTES } from './known';

export interface Entry { t: Title; at: number; off?: boolean }
/** `hand` : coché à la main comme vu, sans lecture dans NAMI. */
export interface Progress extends Entry { s: number; e: number; ep: string; pos: number; dur: number; done?: boolean; hand?: boolean }
export interface News { id: string; t: Title; text: string; at: number }
export type Alert = 'episode' | 'season' | 'vf' | 'film' | 'resume' | 'done';
export interface Settings {
  tmdbKey: string; gistToken: string; lang: Lang; autoNext: boolean; oled: boolean; notify: boolean;
  /** 0 = automatique. */
  quality: number; speed: number; brightness: number; volume: number; subs: string; wifiOnly: boolean;
  name: string; avatar: string; tastes: number[]; alerts: Record<Alert, boolean>;
}
export interface State {
  fav: Record<string, Entry>;
  list: Record<string, Entry>;
  later: Record<string, Entry>;
  /** Titres dont on veut les alertes. */
  follow: Record<string, Entry>;
  progress: Record<string, Progress>;
  /** Dernier état connu des titres suivis : épisodes, saison, suites, langues. */
  seen: Record<string, { n?: number; season?: number; sequels?: string[]; langs?: string[]; film?: boolean; nudged?: number }>;
  /** Langue et lecteur choisis pour un titre. */
  choice: Record<string, { lang?: Lang; player?: string }>;
  news: News[];
  lastCheck: number;
  lastSync: number;
  recent: string[];
  settings: Settings;
}
const KEY = 'nami-v1';
export const empty = (): State => ({
  fav: {}, list: {}, later: {}, follow: {}, progress: {}, seen: {}, choice: {}, news: [], lastCheck: 0, lastSync: 0, recent: [],
  settings: {
    tmdbKey: '', gistToken: '', lang: 'VF', autoNext: true, oled: false, notify: false, quality: 0, speed: 1, brightness: 1, volume: 1, subs: '', wifiOnly: false,
    name: '', avatar: '', tastes: FIRST_TASTES, alerts: { episode: true, season: true, vf: true, film: true, resume: true, done: true },
  },
});
function load(): State {
  const base = empty();
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    // Version 1 : les séries en favoris étaient suivies, et les alertes avaient un autre format.
    if (!s.follow) { s.follow = Object.fromEntries(Object.entries((s.fav ?? {}) as Record<string, Entry>).filter(([, e]) => !e.off && e.t.kind !== 'film')); s.seen = {}; s.news = []; }
    return { ...base, ...s, settings: { ...base.settings, ...s.settings, alerts: { ...base.settings.alerts, ...s.settings?.alerts } } };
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
  original: t.original, year: t.year, rating: t.rating, free: t.free, freeId: t.freeId, episodes: t.episodes, langs: t.langs, logo: t.logo,
});
export type ListName = 'fav' | 'list' | 'later' | 'follow';
export const toggle = (list: ListName, t: Title) => setState(s => {
  const on = s[list][t.id] && !s[list][t.id].off;
  return { [list]: { ...s[list], [t.id]: { t: slim(t), at: Date.now(), off: on || undefined } } };
});
export const setSettings = (p: Partial<Settings>) => setState(s => ({ settings: { ...s.settings, ...p } }));
export const epKey = (id: string, s: number, e: number) => `${id}|${s}|${e}`;
export function saveProgress(t: Title, s: number, e: number, ep: string, pos: number, dur: number) {
  const done = dur > 0 && pos / dur > 0.93;
  setState(st => ({ progress: { ...st.progress, [epKey(t.id, s, e)]: { t: slim(t), s, e, ep, pos, dur, done: done || undefined, at: Date.now() } } }));
}
/** Coche ou décoche un épisode comme vu. */
export const toggleSeen = (t: Title, s: number, e: number, ep: string) => setState(st => {
  const k = epKey(t.id, s, e), old = st.progress[k], on = old?.done && !old.off;
  return { progress: { ...st.progress, [k]: { t: slim(t), s, e, ep, pos: 0, dur: old?.dur ?? 0, done: !on || undefined, hand: true, off: on || undefined, at: Date.now() } } };
});
export const choose = (id: string, c: { lang?: Lang; player?: string }) => setState(s => ({ choice: { ...s.choice, [id]: { ...s.choice[id], ...c } } }));
export const active = <T extends Entry>(r: Record<string, T>): T[] => Object.values(r).filter(x => !x.off).sort((a, b) => b.at - a.at);
/** Dernier épisode regardé de chaque titre. */
export function latestByTitle(p: Record<string, Progress>): Progress[] {
  const ids = new Set<string>();
  return active(p).filter(x => !x.hand && !ids.has(x.t.id) && ids.add(x.t.id));
}
/** Retire un titre de l'historique et remet sa progression à zéro. */
export const removeHistory = (id?: string) => setState(s => ({
  progress: Object.fromEntries(Object.entries(s.progress).map(([k, v]) => [k, !id || v.t.id === id ? { ...v, off: true, pos: 0, at: Date.now() } : v])),
}));

/** Ce qui voyage entre appareils : jamais les clés personnelles. */
export const exportable = (s: State) => ({ app: 'nami', fav: s.fav, list: s.list, later: s.later, follow: s.follow, progress: s.progress });
export type Shared = ReturnType<typeof exportable>;
const newest = <T extends Entry>(a: Record<string, T>, b: Record<string, T>) => {
  const out = { ...a };
  for (const [k, v] of Object.entries(b ?? {})) if (v?.t?.id && typeof v.at === 'number' && (!out[k] || v.at > out[k].at)) out[k] = v;
  return out;
};
export function mergeShared(a: Shared, b: Shared): Shared {
  if (b?.app !== 'nami') throw new Error('Ce fichier ne vient pas de NAMI.');
  return { app: 'nami', fav: newest(a.fav, b.fav), list: newest(a.list, b.list), later: newest(a.later, b.later), follow: newest(a.follow, b.follow), progress: newest(a.progress, b.progress) };
}
export const importShared = (b: Shared) => setState(s => { const { app: _, ...m } = mergeShared(exportable(s), b); return m; });

/** Alerte de l'iPhone ; elle part seulement pendant que NAMI est ouverte, faute de serveur. */
export async function notifyUser(title: string, body: string, path = '/') {
  if (!state.settings.notify || !('Notification' in window) || Notification.permission !== 'granted') return;
  const reg = await navigator.serviceWorker?.getRegistration();
  await reg?.showNotification(title, { body, icon: './icons/icon-192.png', tag: `${title}${body}`, data: path }).catch(() => {});
}
