#!/usr/bin/env node
/**
 * Construit public/data/sources.json : uniquement des vidéos gratuites, autorisées et vérifiées, lisibles dans NAMI.
 * Une source = un module de scripts/sources. Options : --only=config | --only=onf ; ONF_MAX = pages ONF visitées par passage.
 */
import { pool } from './lib.mjs';
import { archive } from './sources/archive.mjs';
import { genres, graphql, read, report, save, today } from './sources/net.mjs';
import { onf } from './sources/onf.mjs';

const OUT = 'public/data/sources.json', only = process.argv.find(a => a.startsWith('--only='))?.slice(7);
const config = read('scripts/sources.config.json'), old = read(OUT, { titles: [] }), before = new Map(old.titles.map(t => [t.id, t]));
const isOnf = t => t.id.startsWith('nami-onf-');

async function anilist(search, year, format) {
  const d = await graphql('query($s:String){Page(perPage:10){media(type:ANIME,search:$s){title{romaji english} format startDate{year} coverImage{extraLarge} bannerImage genres averageScore popularity}}}', { s: search });
  const m = d?.Page.media.find(x => x.startDate.year === year && (!format || x.format === format));
  if (!m) return void console.warn(`AniList : rien pour ${search} (${year})`);
  return { original: m.title.romaji, aliases: [m.title.english].filter(Boolean), poster: m.coverImage.extraLarge, backdrop: m.bannerImage ?? undefined, genres: genres(m.genres), rating: m.averageScore ? m.averageScore / 10 : undefined, popularity: m.popularity / 5000 };
}
async function curated() {
  return (await pool(config.titles, 4, async t => {
    const { anilist: a, episodes, format, ...base } = t, past = before.get(t.id), known = new Map(past?.seasons.flatMap(s => s.episodes.flatMap(e => e.sources.map(s2 => [s2.id, { source: s2, thumb: e.still, duration: e.duration }]))) ?? []);
    const meta = a ? await anilist(a, t.year, format) : undefined;
    const eps = (await pool(episodes, 2, async (e, i) => {
      const found = [];
      for (const [lang, refs] of Object.entries(e.archive)) for (const ref of refs) { const s = await archive(ref, known.get(`ia-${ref}`)); if (s) found.push({ ...s, source: { ...s.source, lang, ...(t.licence ? { licence: t.licence } : {}) } }); }
      // Même durée à la seconde près : même montage, les sous-titres d'une copie valent pour l'autre.
      const subbed = found.find(s => s.source.subs?.some(x => x.label === 'Français'));
      for (const s of found) {
        if (!s.source.subs && subbed && s.duration && Math.abs(s.duration - subbed.duration) <= 1) s.source.subs = subbed.source.subs;
        if (/^V[AO]$/.test(s.source.lang) && s.source.subs?.some(x => x.label === 'Français')) s.source.lang = 'VOSTFR'; }
      return { n: e.n ?? i + 1, title: e.title ?? '', still: found.find(s => s.thumb)?.thumb, cover: found[0]?.cover, duration: found.find(s => s.duration)?.duration, sources: found.map(s => s.source) };
    })).filter(e => e.sources.length);
    if (!eps.length) return;
    const first = Object.values(episodes[0].archive)[0][0].split('#'), cover = eps[0].still && (!eps[0].cover || (first[1] && eps.length > 1)) ? eps[0].still : `https://archive.org/services/img/${first[0]}`;
    const { aliases = [], genres: g = [], ...m } = meta ?? (past && a ? { poster: past.poster, backdrop: past.backdrop, rating: past.rating, popularity: past.popularity, original: past.original } : {});
    return { poster: cover, backdrop: eps[0].still, overviewLang: 'fr', free: 'app', runtime: eps.length === 1 && eps[0].duration ? Math.round(eps[0].duration / 60) : undefined, ...m, ...base, genres: base.genres ?? g, aliases: [...new Set([...(base.aliases ?? []), ...aliases])], seasons: [{ n: 1, name: t.kind === 'film' ? 'Film' : 'Saison 1', episodes: eps.map(({ cover: _, ...e }) => e) }] };
  })).filter(Boolean);
}
const main = only === 'onf' ? old.titles.filter(t => !isOnf(t)) : await curated();
const films = only === 'config' ? old.titles.filter(isOnf) : await onf();
// Date d'arrivée dans NAMI : sert aux « Derniers ajouts ».
const titles = [...main, ...films.sort((a, b) => b.popularity - a.popularity)].map(t => ({ ...t, addedAt: before.has(t.id) ? before.get(t.id).addedAt : today }));
// Garde-fou : une panne générale ne doit jamais vider le catalogue en ligne.
if (titles.length < old.titles.length * 0.6) { console.error(`Arrêt : ${titles.length} titres contre ${old.titles.length} auparavant.`); process.exit(1); }
save(OUT, { generatedAt: new Date().toISOString(), titles });
const count = k => titles.filter(t => t.kind === k).length;
console.log(`${titles.length} titres : ${count('anime')} animés, ${count('serie')} séries, ${count('film')} films ; ${titles.reduce((a, t) => a + t.seasons.reduce((b, s) => b + s.episodes.length, 0), 0)} vidéos.`);
console.log('Retirées :', report.retirées.length, report.retirées.slice(0, 40)); console.log('Conservées faute de réponse :', report.conservées.length);
