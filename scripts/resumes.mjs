#!/usr/bin/env node
/** Résumés en français des animés et des séries les plus demandés, d'après Wikipédia. Chaque nuit complète la précédente. */
import { KNOWN } from '../src/lib/known.ts';
import { norm } from '../src/lib/text.ts';
import { frenchText } from '../src/lib/wikiparse.ts';
import { read, save, today } from './sources/net.mjs';
import { pages } from './sources/wiki.mjs';

const OUT = 'public/data/resumes.json', CACHE = 'scripts/cache/resumes.json', out = read(OUT, {}), tried = read(CACHE, {});
const rank = read('public/data/rankings.json', { titles: {} }).titles, series = read('public/data/series.json', { titles: [] }).titles;
const top = [...KNOWN.map(k => rank[`mal-${k.id}`]), ...Object.values(rank).filter(t => t.kind === 'anime'), ...series.slice(0, 300)].filter(Boolean);
const age = id => (Date.now() - +new Date(tried[id] ?? 0)) / 864e5;
// Un résumé trouvé est relu après six mois ; un titre sans article, après un mois.
const due = [...new Map(top.map(t => [t.id, t])).values()].filter(t => age(t.id) > (out[t.id] ? 180 : 30));
const end = Date.now() + +(process.env.RESUMES_MINUTES ?? 7) * 6e4;
let found = 0, done = 0;
for (const t of due) {
  if (Date.now() > end) break;
  const anime = t.kind === 'anime', names = [t.title, t.original ?? '', KNOWN.find(k => `mal-${k.id}` === t.id)?.fr ?? ''];
  const p = await pages(`generator=search&gsrlimit=6&gsrsearch=${encodeURIComponent(`${t.title} ${anime ? 'manga anime' : 'série télévisée'}`)}`, 900);
  if (!p) continue;
  const fr = frenchText(p, names, anime ? undefined : t.year, norm);
  tried[t.id] = today; done++;
  if (fr) { out[t.id] = { o: fr.overview, ...(!anime && fr.title ? { t: fr.title } : {}) }; found++; }
  if (done % 10 === 0) { save(OUT, out); save(CACHE, tried); }
}
save(OUT, out); save(CACHE, tried);
console.log(`${Object.keys(out).length} résumés français ; ${found} trouvés sur ${done} recherches, ${due.length - done} restantes.`);
