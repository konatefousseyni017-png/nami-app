import { db } from './db';

interface Cached { at: number; data: unknown }
const memory = new Map<string, Cached>();
const pending = new Map<string, Promise<unknown>>();
let jikanTurn: Promise<void> = Promise.resolve();

export class HttpError extends Error { constructor(public status: number) { super(`HTTP ${status}`); } }
const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

async function request(url: string, init?: RequestInit, ms = 15000, tries = 2): Promise<unknown> {
  for (let attempt = 0; ; attempt++) {
    const r = await fetch(url, { ...init, signal: AbortSignal.timeout(ms) });
    if (r.ok) return r.json();
    if ((r.status === 429 || r.status >= 500) && attempt < tries) { await wait(1200 * (attempt + 1)); continue; }
    throw new HttpError(r.status);
  }
}

/** JSON mis en cache ; en panne ou hors connexion, la dernière copie connue est rendue. */
export async function getJSON<T>(url: string, o: { ttl?: number; key?: string; init?: RequestInit; slow?: boolean } = {}): Promise<T> {
  const key = o.key ?? url, ttl = (o.ttl ?? 360) * 60000;
  let hit = memory.get(key) ?? await db.get<Cached>('http', key).catch(() => undefined);
  if (hit && Date.now() - hit.at < ttl) { memory.set(key, hit); return hit.data as T; }
  const running = pending.get(key);
  if (running) return running as Promise<T>;
  const job = (async () => {
    try {
      if (o.slow) { // Jikan : 3 requêtes par seconde au maximum
        const turn = jikanTurn;
        jikanTurn = turn.then(() => wait(380));
        await turn;
      }
      const data = await request(url, o.init, o.slow ? 7000 : undefined, o.slow ? 1 : undefined);
      hit = { at: Date.now(), data };
      memory.set(key, hit);
      db.put('http', key, hit).catch(() => {});
      return data;
    } catch (e) {
      if (hit) return hit.data;
      throw e;
    } finally { pending.delete(key); }
  })();
  pending.set(key, job);
  return job as Promise<T>;
}
