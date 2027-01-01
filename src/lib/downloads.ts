import { useEffect, useState, useSyncExternalStore } from 'react';
import type { Episode, FreeTitle, Lang, Source, Title } from '../types';
import { PROVIDERS } from '../streaming/providers';
import { db, type LocalVideo } from './db';
import { getState, notifyUser, slim } from './store';
import { guessFile } from './text';

export interface Job { id: string; title: string; url: string; quality: string; done: number; total: number; parts: number; state: 'attente' | 'encours' | 'pause' | 'erreur'; error?: string; meta: Partial<LocalVideo> }
let jobs: Job[] = [], version = 0;
const stops = new Map<string, AbortController>(), subs = new Set<() => void>();
const emit = (j: Job[], changed = false) => { jobs = j; if (changed) version++; subs.forEach(f => f()); };
const sub = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const useJobs = () => useSyncExternalStore(sub, () => jobs);
const useVersion = () => useSyncExternalStore(sub, () => version);
const patch = (id: string, p: Partial<Job>, save = false) => { emit(jobs.map(j => j.id === id ? { ...j, ...p } : j)); const j = jobs.find(x => x.id === id); if (save && j) db.put('jobs', id, j).catch(() => {}); };
const PART = 8e6, AT_ONCE = 2;
const key = (id: string, n: number) => `${id}|${String(n).padStart(6, '0')}`;

export const downloadId = (titleId: string, s: number, e: number) => `dl-${titleId}-${s}-${e}`;
/** Les serveurs de lecture d'Internet Archive refusent la copie par script ; son adresse /cors/ l'autorise. */
export const copyUrl = (url: string) => url.replace('https://archive.org/download/', 'https://archive.org/cors/');
type Net = { type?: string };
const net = () => (navigator as { connection?: Net }).connection;
/** iOS ne dit pas si l'iPhone est en Wi-Fi : l'option n'apparaît que là où elle fonctionne. */
export const knowsWifi = () => net()?.type !== undefined;
const blocked = () => getState().settings.wifiOnly && net()?.type === 'cellular';
export const downloadable = (e: Episode): Source | undefined => e.sources.find(s => PROVIDERS[s.provider].download && s.variants?.length);

/** Au démarrage : les téléchargements coupés par la fermeture de NAMI attendent en pause. */
export const restoreJobs = async () => { const l = await db.all<Job>('jobs').catch(() => []); if (l.length) emit([...jobs, ...l.filter(j => !jobs.some(x => x.id === j.id)).map(j => ({ ...j, state: 'pause' as const, error: undefined }))]); };
export async function download(f: FreeTitle, s: number, e: Episode, src: Source, v: { url: string; label: string; size?: number }) {
  const id = downloadId(f.id, s, e.n);
  if (jobs.some(j => j.id === id)) return;
  const many = f.seasons.flatMap(x => x.episodes).length > 1;
  navigator.storage?.persist?.().catch(() => {});
  const job: Job = { id, title: many ? `${f.title} – ${e.title || `Épisode ${e.n}`}` : f.title, url: v.url, quality: v.label, done: 0, total: v.size ?? 0, parts: 0, state: 'attente', meta: { poster: f.poster, titleId: f.id, s, e: e.n, lang: src.lang, t: slim(f) } };
  emit([...jobs, job]);
  await db.put('jobs', id, job).catch(() => {});
  next();
}
const next = () => { for (const j of jobs) if (j.state === 'attente' && jobs.filter(x => x.state === 'encours').length < AT_ONCE) run(j.id); };
export const pauseJob = (id: string) => { patch(id, { state: 'pause' }, true); stops.get(id)?.abort(); next(); };
export const resumeJob = (id: string) => { patch(id, { state: 'attente', error: undefined }); next(); };
export async function cancelJob(id: string) { emit(jobs.filter(j => j.id !== id)); stops.get(id)?.abort(); await Promise.all([db.del('jobs', id), db.delParts(id)]).catch(() => {}); next(); }

async function run(id: string): Promise<void> {
  const j = jobs.find(x => x.id === id)!;
  if (blocked()) { patch(id, { state: 'pause', error: 'En attente du Wi-Fi' }, true); return; }
  const stop = new AbortController();
  stops.set(id, stop); patch(id, { state: 'encours', error: undefined });
  let { done, parts } = j;
  try {
    const r = await fetch(copyUrl(j.url), { signal: stop.signal, headers: done ? { Range: `bytes=${done}-` } : undefined });
    if (!r.ok || !r.body) throw new Error();
    // Le serveur ne sait pas reprendre : on repart du début plutôt que de coller deux morceaux qui ne se suivent pas.
    if (done && r.status !== 206) { done = 0; parts = 0; await db.delParts(id); }
    const len = +(r.headers.get('content-length') ?? 0), total = len ? len + done : j.total, type = r.headers.get('content-type') ?? '', mime = type.startsWith('video/') ? type : 'video/mp4';
    const room = await navigator.storage?.estimate?.();
    if (total && room?.quota && room.quota - (room.usage ?? 0) < (total - done) * 1.05) throw new Error('place');
    const reader = r.body.getReader();
    let held: BlobPart[] = [], size = 0, shown = 0;
    const flush = async () => { if (!size) return; await db.put('parts', key(id, parts), new Blob(held, { type: mime })); parts++; done += size; held = []; size = 0; patch(id, { done, parts, total }, true); };
    for (;;) {
      const x = await reader.read();
      if (x.done) break;
      held.push(x.value as BlobPart); size += x.value.length;
      if (size >= PART) await flush();
      else if (Date.now() - shown > 400) { shown = Date.now(); patch(id, { done: done + size, total }); }
    }
    await flush();
    if (total && done < total) throw new Error();
    if (!jobs.some(x => x.id === id)) return void await db.delParts(id);
    await db.put('videos', id, { ...j.meta, id, title: j.title, quality: j.quality, kind: 'download', parts, size: done, mime, addedAt: Date.now() } as LocalVideo);
    await db.del('jobs', id);
    emit(jobs.filter(x => x.id !== id), true);
    if (getState().settings.alerts.done) notifyUser('Téléchargement terminé', j.title, `/lecture/${j.meta.titleId}/${j.meta.s}/${j.meta.e}`);
  } catch (e) {
    if (stop.signal.aborted) { if (jobs.some(x => x.id === id)) patch(id, { done, parts }, true); return; }
    const full = e instanceof Error && (e.message === 'place' || e.name === 'QuotaExceededError');
    patch(id, { done, parts, state: 'erreur', error: full ? 'Espace insuffisant sur l’appareil' : 'Connexion interrompue' }, true);
  } finally { stops.delete(id); next(); }
}

/** Enregistre un fichier de l'utilisateur, seul ou rattaché à l'épisode d'une fiche. */
export async function importVideo(f: File, to?: { t: Title; s?: number; e?: number; lang?: Lang }) {
  const g = guessFile(f.name), id = `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, film = to?.t.kind === 'film';
  navigator.storage?.persist?.().catch(() => {});
  await db.put('videos', id, {
    id, kind: 'import', title: f.name.replace(/\.[^.]+$/, ''), blob: f, size: f.size, mime: f.type || 'video/mp4', addedAt: Date.now(),
    ...(to ? { titleId: to.t.id, t: slim(to.t), poster: to.t.poster, s: film ? 1 : to.s ?? g.s, e: film ? 1 : to.e ?? g.e ?? 1, lang: to.lang ?? g.lang } : {}),
  } satisfies LocalVideo);
  emit(jobs, true);
}
export const removeVideo = async (id: string) => { await Promise.all([db.del('videos', id), db.delParts(id)]); emit(jobs, true); };
export const listVideos = async () => (await db.all<LocalVideo>('videos')).sort((a, b) => b.addedAt - a.addedAt);
export const videoBlob = async (v: LocalVideo) => v.parts ? new Blob(await db.parts(v.id), { type: v.mime }) : v.blob!;
export function useVideos() {
  const v = useVersion(), [l, set] = useState<LocalVideo[]>();
  useEffect(() => { let on = true; listVideos().then(x => { if (on) set(x); }, () => { if (on) set([]); }); return () => { on = false; }; }, [v]);
  return l;
}
const LOCAL = (v: LocalVideo): Source => ({ id: v.id, provider: 'local', type: 'file', lang: v.lang ?? 'VO', licence: v.kind === 'import' ? 'Ma vidéo' : `Téléchargé${v.quality ? ` en ${v.quality}` : ''}`, variants: [{ label: v.quality ?? 'Original', height: parseInt(v.quality ?? '0') || 0, url: '', size: v.size }] });
/** Ajoute les vidéos de l'appareil à un titre ; sans titre en ligne, elles forment à elles seules un titre lisible. */
export function withLocal(free: FreeTitle | undefined, id: string, all: LocalVideo[]): FreeTitle | undefined {
  const mine = all.filter(v => v.titleId === id);
  if (!mine.length) return free;
  const base: FreeTitle = free ?? { ...(mine[0].t ?? { id, kind: 'film', title: mine[0].title, genres: [] }), id, free: 'app', seasons: [] };
  const seasons = base.seasons.map(s => ({ ...s, episodes: s.episodes.map(e => ({ ...e, sources: [...e.sources] })) }));
  for (const v of mine) {
    const sn = v.s ?? 1, en = v.e ?? 1;
    let s = seasons.find(x => x.n === sn);
    if (!s) seasons.push(s = { n: sn, name: `Saison ${sn}`, episodes: [] });
    const e = s.episodes.find(x => x.n === en);
    if (e) e.sources.unshift(LOCAL(v)); else s.episodes.push({ n: en, title: '', sources: [LOCAL(v)] });
  }
  for (const s of seasons) s.episodes.sort((a, b) => a.n - b.n);
  return { ...base, free: 'app', seasons: seasons.sort((a, b) => a.n - b.n) };
}
