#!/usr/bin/env node
/**
 * Relevé du jour : les 100 animés les plus en vue (AniList), les films et séries les plus consultés (Wikipédia en français).
 * Les classements de la semaine et du mois additionnent ces relevés, conservés 31 jours.
 */
import { wikiTitle } from '../src/lib/wikiparse.ts';
import { norm } from '../src/lib/text.ts';
import { frenchTitle, KNOWN } from '../src/lib/known.ts';
import { genres, get, graphql, read, save, today } from './sources/net.mjs';
import { pages } from './sources/wiki.mjs';

const OUT = 'public/data/rankings.json', data = read(OUT, { days: [], titles: {} }), day = { d: today, anime: [], film: [], serie: [] };
const keep = t => { const { overview, aliases, ...x } = t; data.titles[t.id] = x; return t.id; };
const F = 'idMal title{romaji english} coverImage{extraLarge} genres startDate{year} averageScore popularity episodes nextAiringEpisode{episode}';
const sheet = m => ({
  id: `mal-${m.idMal}`, kind: 'anime', title: frenchTitle(m.idMal) ?? m.title.english ?? m.title.romaji, original: m.title.romaji, poster: m.coverImage.extraLarge, genres: genres(m.genres), year: m.startDate.year ?? undefined,
  rating: m.averageScore ? m.averageScore / 10 : undefined, popularity: +(m.popularity / 5000).toFixed(1), episodes: m.episodes ?? undefined, lastEp: m.nextAiringEpisode ? m.nextAiringEpisode.episode - 1 || undefined : undefined,
});
for (const p of [1, 2]) for (const m of (await graphql(`{Page(page:${p},perPage:50){media(type:ANIME,isAdult:false,sort:TRENDING_DESC){${F}}}}`))?.Page.media ?? []) if (m.idMal) day.anime.push(keep(sheet(m)));
// Les animés les plus demandés restent toujours là : leur recherche répond sans attendre, même hors connexion.
const always = KNOWN.map(k => `mal-${k.id}`);
for (const m of (await graphql('query($i:[Int]){Page(perPage:50){media(type:ANIME,idMal_in:$i){' + F + '}}}', { i: KNOWN.map(k => k.id) }))?.Page.media ?? []) keep(sheet(m));
// Les 500 articles les plus lus hier ; on ne garde que les films et les séries.
const top = await get('https://fr.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&list=mostviewed&pvimlimit=500&generator=mostviewed&gpvimlimit=500&prop=description');
// Le rang vient de la liste : les pages, elles, arrivent triées par numéro. « XXX » est lu pour une autre raison que le film.
const views = top.ok ? (await top.json()).query : undefined, rank = new Map(views?.mostviewed?.map((x, i) => [x.title, i]));
const hits = (views?.pages ?? []).filter(p => rank.has(p.title) && !/^x{2,3}\b/i.test(p.title) && wikiTitle({ ...p, extract: '' })).sort((a, b) => rank.get(a.title) - rank.get(b.title));
const shows = new Map(read('public/data/series.json', { titles: [] }).titles.map(t => [norm(t.title), t]));
for (let i = 0; i < hits.length; i += 20) for (const p of await pages(`pageids=${hits.slice(i, i + 20).map(h => h.pageid).join('|')}`) ?? []) {
  const t = wikiTitle(p), at = hits.findIndex(h => h.pageid === p.pageid);
  if (!t) continue;
  // Une série connue de TVmaze garde son affiche et ses épisodes.
  const s = t.kind === 'serie' && (shows.get(norm(t.title)) ?? shows.get(norm(t.original ?? '')));
  day[t.kind].push({ at, id: keep(s && (!t.year || Math.abs((s.year ?? 0) - t.year) < 2) ? { ...s, title: t.title, original: s.title } : t) });
}
for (const k of ['film', 'serie']) day[k] = [...new Set(day[k].sort((a, b) => a.at - b.at).map(x => x.id))];
const old = data.days.find(d => d.d === today);
if (old) for (const k of ['anime', 'film', 'serie']) if (!day[k].length) day[k] = old[k] ?? [];
if (!day.anime.length && !day.film.length) { console.warn('Aucun service ne répond : classement inchangé.'); process.exit(0); }
data.days = [...data.days.filter(d => d.d !== today && Array.isArray(d.film)), day].slice(-31);
const used = new Set([...always, ...data.days.flatMap(d => [...d.anime, ...d.film, ...d.serie])]);
data.titles = Object.fromEntries(Object.entries(data.titles).filter(([k]) => used.has(k)));
save(OUT, data);
console.log(`Classement du ${today} : ${day.anime.length} animés, ${day.film.length} films, ${day.serie.length} séries ; ${data.days.length} jour(s) relevé(s).`);
