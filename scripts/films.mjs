#!/usr/bin/env node
/** Fiches de films en français, d'après Wikipédia. Chaque passage refait les listes les plus anciennes (FILMS_MAX). */
import { image, wikiTitle } from '../src/lib/wikiparse.ts';
import { read, save, today } from './sources/net.mjs';
import { pages, views } from './sources/wiki.mjs';

const OUT = 'public/data/films.json', CACHE = 'scripts/cache/films.json', cache = read(CACHE, { lists: {} });
const year = +today.slice(0, 4), lists = [], add = (q, country) => lists.push({ q, country });
// Les grandes sagas et les cinémas d'Afrique d'abord, puis les années, des plus récentes aux plus anciennes.
for (const s of ['Avengers', 'Spider-Man', 'Harry Potter', 'Fast and Furious', 'Star Wars', 'X-Men', 'Le Seigneur des anneaux', 'Mission impossible', 'James Bond', 'Jurassic', 'Matrix', 'Batman', 'Pirates des Caraïbes', 'Transformers', 'John Wick']) add(`intitle:"${s}" film`);
for (const g of ['Film de super-héros', 'Film Marvel Comics', 'Film DC Comics', "Film d'arts martiaux", 'Film de Walt Disney Animation Studios', 'Film d\'animation Pixar']) add(`deepcat:"${g}"`);
for (const [a, c] of [['sénégalais', 'SN'], ['ivoirien', 'CI'], ['malien', 'ML'], ['burkinabé', 'BF'], ['nigérian', 'NG'], ['camerounais', 'CM'], ['marocain', 'MA'], ['algérien', 'DZ'], ['tunisien', 'TN'], ['égyptien', 'EG'], ['sud-africain', 'ZA']]) add(`deepcat:"Film ${a}"`, c);
for (let y = year + 1; y >= 1970; y--) {
  add(`incategory:"Film américain sorti en ${y}"`, 'US'); add(`incategory:"Film français sorti en ${y}"`, 'FR');
  if (y >= 1985) add(`incategory:"Film japonais sorti en ${y}"`, 'JP');
  if (y >= 2000) { add(`incategory:"Film britannique sorti en ${y}"`, 'GB'); add(`incategory:"Film sud-coréen sorti en ${y}"`, 'KR'); add(`incategory:"Film québécois sorti en ${y}"`, 'CA'); }
}

const due = lists.filter(l => cache.lists[l.q]?.at !== today).sort((a, b) => (cache.lists[a.q]?.at ?? '').localeCompare(cache.lists[b.q]?.at ?? '')).slice(0, +(process.env.FILMS_MAX ?? 60));
// Wikipédia limite le débit : passé ce délai, on publie ce qui est lu et la prochaine nuit continue.
const end = Date.now() + +(process.env.FILMS_MINUTES ?? 15) * 6e4, half = Date.now() + (end - Date.now()) * 0.6;
let failed = 0, done = 0;
for (const l of due) {
  if (Date.now() > half) break;
  const p = await pages(`generator=search&gsrlimit=20&gsrsort=incoming_links_desc&gsrsearch=${encodeURIComponent(l.q)}`);
  if (!p) { if (++failed > 5) break; continue; }
  const t = p.map(x => wikiTitle(x, l.country)).filter(x => x?.kind === 'film' && x.year);
  if (t.length || !cache.lists[l.q]) cache.lists[l.q] = { at: today, t };
  else cache.lists[l.q].at = today;
  if (++done % 10 === 0) save(CACHE, cache);
}
const names = new Set(lists.map(l => l.q)), all = new Map(), first = new Map();
for (const [q, l] of Object.entries(cache.lists)) { if (!names.has(q)) { delete cache.lists[q]; continue; } l.t.forEach((t, i) => { all.set(t.id, t); first.set(t.id, Math.min(i, first.get(t.id) ?? 99)); }); }
// Popularité : lectures de l'article sur sept jours. Sans relevé, le rang dans sa liste la remplace, en retrait.
cache.views ??= {};
const ids = [...all.keys()].sort((a, b) => (cache.views[a]?.at ?? '').localeCompare(cache.views[b]?.at ?? '')).filter(i => cache.views[i]?.at !== today);
let missed = 0;
for (let i = 0; i < ids.length && missed < 4 && Date.now() < end; i += 50) {
  const v = await views(ids.slice(i, i + 50).map(x => x.slice(5)));
  if (!v) { missed++; continue; }
  for (const [id, n] of v) cache.views[`wiki-${id}`] = { at: today, n };
  save(CACHE, cache);
}
for (const k of Object.keys(cache.views)) if (!all.has(k)) delete cache.views[k];
for (const [id, t] of all) { const n = cache.views[id]?.n; all.set(id, { ...t, poster: image(t.poster), popularity: +(n === undefined ? Math.max(0, 6 - first.get(id) / 4) : Math.log10(1 + n) * 5).toFixed(1) }); }
save(CACHE, cache);
const titles = [...all.values()].sort((a, b) => b.popularity - a.popularity);
if (titles.length) save(OUT, { generatedAt: new Date().toISOString(), titles });
console.log(`${titles.length} films (${Object.keys(cache.lists).length} listes sur ${lists.length}, ${done} refaites sur ${due.length} prévues, ${failed} échec ; ${Object.keys(cache.views).length} popularités).`);
