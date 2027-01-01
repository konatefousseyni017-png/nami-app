import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const at = p => fileURLToPath(new URL(`../../${p}`, import.meta.url));
export const read = (p, d) => existsSync(at(p)) ? JSON.parse(readFileSync(at(p), 'utf8')) : d;
/** Écriture en deux temps : un arrêt brutal ne laisse jamais un fichier à moitié écrit. */
export const save = (p, d) => { const f = at(p); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f + '.tmp', JSON.stringify(d)); renameSync(f + '.tmp', f); };
export const today = new Date().toISOString().slice(0, 10);
const UA = { 'User-Agent': 'nami-catalog/2.0', 'Accept-Language': 'fr-CA,fr;q=0.9' };

/** status 0 = panne réseau : on ne conclut rien sur la source. */
export async function get(url, init = {}) {
  for (let i = 0; i < 3; i++) {
    let wait = 1500 * (i + 1);
    try {
      const r = await fetch(url, { ...init, headers: { ...UA, ...init.headers }, signal: AbortSignal.timeout(25000) });
      if (r.status !== 429 && r.status < 500) return r;
      wait = Math.min(60, +(r.headers.get('retry-after') ?? 0)) * 1000 || wait;
    } catch { /* nouvel essai */ }
    await new Promise(r => setTimeout(r, wait));
  }
  return { ok: false, status: 0 };
}
export const report = { retirées: [], conservées: [] };
export async function graphql(query, variables = {}) {
  const r = await get('https://graphql.anilist.co', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ query, variables }) });
  return r.ok ? (await r.json()).data : undefined;
}
export const GENRE = { Action: 'Action', Adventure: 'Aventure', Romance: 'Romance', Horror: 'Horreur', Comedy: 'Comédie', Fantasy: 'Fantastique', 'Sci-Fi': 'Science-fiction', 'Science-Fiction': 'Science-fiction', Drama: 'Drame', Mystery: 'Mystère', Thriller: 'Thriller', Sports: 'Sport', Supernatural: 'Surnaturel', 'Slice of Life': 'Tranche de vie', Crime: 'Policier', Espionage: 'Thriller', Family: 'Famille', Children: 'Famille', History: 'Historique', War: 'Guerre', Western: 'Western', Music: 'Musique' };
export const genres = l => [...new Set((l ?? []).map(g => GENRE[g]).filter(Boolean))];
