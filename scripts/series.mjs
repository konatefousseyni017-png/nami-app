#!/usr/bin/env node
/** Fiches des séries et dramas les plus suivis (TVmaze, données libres CC BY-SA), pour un catalogue sans clé ni compte. */
import { pool } from './lib.mjs';
import { genres, get, read, save } from './sources/net.mjs';

const OUT = 'public/data/series.json', old = read(OUT, { titles: [] }), shows = [];
let page = 0, end = false, failed = 0;
// TVmaze accepte 20 requêtes par 10 secondes.
while (!end && page < 500) {
  const start = Date.now();
  await pool([0, 1, 2, 3, 4, 5].map(i => page + i), 6, async p => {
    const r = await get(`https://api.tvmaze.com/shows?page=${p}`);
    if (r.status === 404) end = true; else if (!r.ok) failed++; else shows.push(...await r.json());
  });
  page += 6;
  if (process.env.SERIES_MAX && page >= +process.env.SERIES_MAX) break;
  await new Promise(r => setTimeout(r, Math.max(0, 3200 - (Date.now() - start))));
}
const ASIA = { Korean: 'KR', Japanese: 'JP', Chinese: 'CN', Thai: 'TH' };
const country = s => s.network?.country?.code ?? s.webChannel?.country?.code ?? ASIA[s.language] ?? undefined;
const slim = s => ({
  id: `tvm-${s.id}`, kind: 'serie', title: s.name, poster: s.image?.medium, genres: [...new Set([...genres(s.genres), ...(s.type === 'Animation' ? ['Animation'] : s.type === 'Documentary' ? ['Documentaire'] : [])])],
  year: s.premiered ? +s.premiered.slice(0, 4) : undefined, date: s.premiered ?? undefined, rating: s.rating?.average ?? undefined, popularity: s.weight, country: ASIA[s.language] ?? country(s), ended: s.status === 'Ended' || undefined,
});
const ok = shows.filter(s => s.image && s.name && ['Scripted', 'Animation', 'Documentary'].includes(s.type) && !(s.type === 'Animation' && s.language === 'Japanese'));
const top = (l, n) => l.sort((a, b) => b.weight - a.weight || (b.rating?.average ?? 0) - (a.rating?.average ?? 0)).slice(0, n);
const pick = new Map([...top(ok.filter(s => s.type === 'Scripted' && !ASIA[s.language]), 900), ...top(ok.filter(s => s.type === 'Scripted' && ASIA[s.language]), 400), ...top(ok.filter(s => s.type === 'Animation'), 250), ...top(ok.filter(s => s.type === 'Documentary'), 120)].map(s => [s.id, s]));
const titles = [...pick.values()].map(slim);
if (titles.length < old.titles.length * 0.6) { console.warn(`Séries : ${titles.length} fiches seulement, ancienne liste conservée.`); process.exit(0); }
save(OUT, { generatedAt: new Date().toISOString(), titles });
console.log(`${titles.length} séries sur ${shows.length} lues (${titles.filter(t => ['KR', 'JP', 'CN', 'TH'].includes(t.country)).length} dramas asiatiques, ${failed} page(s) en échec).`);
