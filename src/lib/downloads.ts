import { useSyncExternalStore } from 'react';
import { db, type LocalVideo } from './db';

export interface Job { id: string; title: string; done: number; total: number; error?: string }
let jobs: Job[] = [], version = 0;
const stops = new Map<string, AbortController>(), subs = new Set<() => void>();
const emit = (j: Job[], changed = false) => { jobs = j; if (changed) version++; subs.forEach(f => f()); };
const sub = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const useJobs = () => useSyncExternalStore(sub, () => jobs);
/** Change dès qu'une vidéo est ajoutée ou retirée. */
export const useLibraryVersion = () => useSyncExternalStore(sub, () => version);
const patch = (id: string, p: Partial<Job>) => emit(jobs.map(j => j.id === id ? { ...j, ...p } : j));

export const downloadId = (titleId: string, s: number, e: number) => `dl-${titleId}-${s}-${e}`;
export const cancelJob = (id: string) => { stops.get(id)?.abort(); emit(jobs.filter(j => j.id !== id)); };
/** Les serveurs de lecture d'Internet Archive refusent la copie par script ; son adresse /cors/ l'autorise. */
export const copyUrl = (url: string) => url.replace('https://archive.org/download/', 'https://archive.org/cors/');
export async function download(url: string, meta: Omit<LocalVideo, 'blob' | 'size' | 'mime' | 'addedAt' | 'kind'>) {
  if (jobs.some(j => j.id === meta.id && !j.error)) return;
  const stop = new AbortController();
  stops.set(meta.id, stop);
  emit([...jobs.filter(j => j.id !== meta.id), { id: meta.id, title: meta.title, done: 0, total: 0 }]);
  try {
    navigator.storage?.persist?.().catch(() => {});
    const r = await fetch(copyUrl(url), { signal: stop.signal });
    if (!r.ok || !r.body) throw new Error();
    const total = +(r.headers.get('content-length') ?? 0), mime = r.headers.get('content-type')?.startsWith('video/') ? r.headers.get('content-type')! : 'video/mp4';
    const room = await navigator.storage?.estimate?.();
    if (total && room?.quota && room.quota - (room.usage ?? 0) < total * 1.1) throw new Error('place');
    const reader = r.body.getReader(), blobs: Blob[] = [];
    let part: BlobPart[] = [], held = 0, done = 0, shown = 0;
    for (;;) {
      const x = await reader.read();
      if (x.done) break;
      part.push(x.value as BlobPart); held += x.value.length; done += x.value.length;
      // Regroupe en blocs : le navigateur peut les sortir de la mémoire vive.
      if (held > 16e6) { blobs.push(new Blob(part)); part = []; held = 0; }
      if (Date.now() - shown > 400) { shown = Date.now(); patch(meta.id, { done, total }); }
    }
    if (total && done < total) throw new Error();
    const blob = new Blob([...blobs, ...part], { type: mime });
    await db.put('videos', meta.id, { ...meta, kind: 'download', blob, size: blob.size, mime, addedAt: Date.now() } satisfies LocalVideo);
    emit(jobs.filter(j => j.id !== meta.id), true);
  } catch (e) {
    if (stop.signal.aborted) return;
    const full = e instanceof Error && (e.message === 'place' || e.name === 'QuotaExceededError');
    patch(meta.id, { error: full ? 'Espace insuffisant sur l’appareil' : 'Téléchargement interrompu' });
  } finally { stops.delete(meta.id); }
}
export async function importVideo(f: File) {
  const id = `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  navigator.storage?.persist?.().catch(() => {});
  await db.put('videos', id, { id, kind: 'import', title: f.name.replace(/\.[^.]+$/, ''), blob: f, size: f.size, mime: f.type || 'video/mp4', addedAt: Date.now() } satisfies LocalVideo);
  emit(jobs, true);
}
export const removeVideo = async (id: string) => { await db.del('videos', id); emit(jobs, true); };
export const listVideos = async () => (await db.all<LocalVideo>('videos')).sort((a, b) => b.addedAt - a.addedAt);
