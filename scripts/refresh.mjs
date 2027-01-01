#!/usr/bin/env node
/**
 * Construit public/data/sources.json : uniquement des vidéos gratuites, autorisées et vérifiées.
 *   archive  fichiers ouverts (Internet Archive), contrôlés par une lecture partielle réelle
 *   youtube  vidéos des chaînes officielles listées, contrôlées par oEmbed (existence, intégration, chaîne)
 *   onf      films gratuits de l'Office national du film, par son lecteur intégrable
 * Variables facultatives : YT_API_KEY (nouveaux épisodes des chaînes), ONF_MAX (pages visitées par passage).
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { epInfo, decode, pool } from './lib.mjs';

const at = p => fileURLToPath(new URL(p, import.meta.url));
const read = (p, d) => existsSync(at(p)) ? JSON.parse(readFileSync(at(p), 'utf8')) : d;
const save = (p, d, pretty) => { const f = at(p); writeFileSync(f + '.tmp', JSON.stringify(d, null, pretty ? 1 : 0)); renameSync(f + '.tmp', f); };
const UA = { 'User-Agent': 'nami-catalog/1.0', 'Accept-Language': 'fr-CA,fr;q=0.9' };
const now = new Date().toISOString(), today = now.slice(0, 10);
const only = process.argv.find(a => a.startsWith('--only='))?.slice(7);
mkdirSync(at('./cache'), { recursive: true });

/** status 0 = panne réseau : on ne conclut rien sur la source. */
async function get(url, init = {}) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { ...init, headers: { ...UA, ...init.headers }, signal: AbortSignal.timeout(25000) });
      if (r.status !== 429 && r.status < 500) return r;
    } catch { /* nouvel essai */ }
    await new Promise(r => setTimeout(r, 1500 * (i + 1)));
  }
  return { ok: false, status: 0 };
}
const config = read('./sources.config.json'), old = read('../public/data/sources.json', { titles: [] });
const oldSources = new Map(old.titles.flatMap(t => t.seasons.flatMap(s => s.episodes.flatMap(e => e.sources.map(x => [x.id, x])))));
const report = { retirées: [], conservées: [] };

/* ---------- Internet Archive ---------- */
/** Un film en format large (1920 × 804) reste du 1080p. */
const quality = f => { const h = Math.max(+f.height || 240, (+f.width || 0) * 9 / 16); return [1080, 720, 480, 360].find(x => h >= x * 0.93) ?? 240; };
async function archive(ref) {
  const [id, pick] = ref.split('#');
  const keep = [...oldSources.values()].find(s => s.id === `ia-${ref}`);
  const r = await get(`https://archive.org/metadata/${encodeURIComponent(id)}`);
  if (!r.ok) { if (r.status === 0 && keep) { report.conservées.push(ref); return keep; } report.retirées.push(`${ref} (${r.status})`); return; }
  const d = await r.json(), m = d.metadata;
  if (!m || d.is_dark || m['access-restricted-item']) { report.retirées.push(`${ref} (retiré)`); return; }
  let files = d.files.filter(f => /\.(mp4|m4v)$/i.test(f.name) && /264|mpeg4/i.test(f.format) && +f.size > 5e5 && +f.size < 3.9e9);
  if (pick) files = files.filter(f => f.name.includes(pick));
  const byH = new Map();
  for (const f of files.sort((a, b) => a.size - b.size)) { const h = quality(f); if (!byH.has(h)) byH.set(h, f); }
  const variants = [];
  for (const [h, f] of byH) {
    const url = `https://archive.org/download/${id}/${f.name.split('/').map(encodeURIComponent).join('/')}`;
    const t = await get(url, { headers: { Range: 'bytes=0-1023' }, redirect: process.env.NAMI_NO_NODES ? 'manual' : 'follow' });
    // Dans un réseau restreint, la redirection vers le serveur de stockage suffit comme preuve.
    if (t.status === 206 || (process.env.NAMI_NO_NODES && t.status === 302)) variants.push({ label: `${h}p`, height: h, url, size: +f.size });
    await t.body?.cancel?.();
  }
  if (!variants.length) { report.retirées.push(`${ref} (aucun fichier lisible)`); return; }
  const lic = m.licenseurl ?? '';
  return {
    id: `ia-${ref}`, provider: 'archive', name: 'Internet Archive', type: 'file', page: `https://archive.org/details/${id}`, variants: variants.sort((a, b) => a.height - b.height),
    licence: /by-/.test(lic) || /\/by\//.test(lic) ? `Creative Commons ${lic.match(/licenses\/([\w-]+)/)[1].toUpperCase()}` : 'Domaine public', downloadable: true, checkedAt: today,
    duration: Math.round(Math.max(...files.map(f => +f.length || 0))) || undefined,
  };
}

/* ---------- YouTube ---------- */
async function playlist(list) {
  const out = [];
  let page = '';
  do {
    const r = await get(`https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&maxResults=50&playlistId=${list}&pageToken=${page}&key=${process.env.YT_API_KEY}`);
    if (!r.ok) { console.warn(`API YouTube : réponse ${r.status} pour ${list}`); return out; }
    const d = await r.json();
    out.push(...d.items.map(i => i.snippet.resourceId.videoId));
    page = d.nextPageToken ?? '';
  } while (page);
  return out;
}
const ytCache = read('./cache/youtube.json', {});
async function youtube(id, channel, author) {
  const c = ytCache[id];
  if (c?.at === today) return c;
  const r = await get(`https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=${id}`);
  if (r.ok) {
    const d = await r.json();
    return ytCache[id] = { ok: d.author_url ? d.author_url.toLowerCase().endsWith(channel.toLowerCase()) : !!author && d.author_name === author, title: d.title, author: d.author_name, at: today };
  }
  if (r.status === 0 && c) { report.conservées.push(id); return c; }
  report.retirées.push(`youtube ${id} (${r.status})`);
  return ytCache[id] = { ok: false, title: c?.title ?? '', at: today };
}
async function youtubeSeries(s) {
  const ids = [...new Set([...s.ids, ...(process.env.YT_API_KEY && s.playlists ? (await Promise.all(s.playlists.map(playlist))).flat() : [])])];
  const found = await pool(ids, 6, async id => ({ id, ...await youtube(id, s.channel, s.author) }));
  const seasons = new Map();
  for (const v of found) {
    if (!v.ok) { if (v.author && v.author !== s.author) report.retirées.push(`youtube ${v.id} (chaîne ${v.author})`); continue; }
    if (s.match && !new RegExp(s.match, 'i').test(v.title)) continue;
    const e = epInfo(v.title, s);
    if (!e) continue;
    const season = s.oneSeason ? 1 : e.s, map = seasons.get(season) ?? seasons.set(season, new Map()).get(season);
    const lang = /vostfr|sous-titré/i.test(v.title) ? 'VOSTFR' : /\bVF\b/.test(v.title) ? 'VF' : s.lang;
    const src = { id: `yt-${v.id}`, provider: 'youtube', name: v.author, type: 'youtube', lang, youtubeId: v.id, page: `https://www.youtube.com/watch?v=${v.id}`, licence: 'Chaîne officielle', checkedAt: today };
    const ep = map.get(e.n) ?? map.set(e.n, { n: e.n, title: e.title, sources: [] }).get(e.n);
    if (!ep.sources.some(x => x.lang === lang)) ep.sources.push(src);
  }
  return [...seasons].sort((a, b) => a[0] - b[0]).map(([n, m]) => ({ n, name: `Saison ${n}`, episodes: [...m.values()].sort((a, b) => a.n - b.n) }));
}

/* ---------- AniList : affiches et notes des animés ---------- */
const GENRE = { Action: 'Action', Adventure: 'Aventure', Romance: 'Romance', Horror: 'Horreur', Comedy: 'Comédie', Fantasy: 'Fantastique', 'Sci-Fi': 'Science-fiction', Drama: 'Drame', Mystery: 'Mystère', Thriller: 'Thriller', Sports: 'Sport', Supernatural: 'Surnaturel', 'Slice of Life': 'Tranche de vie' };
async function anilist(search, year, format) {
  const r = await get('https://graphql.anilist.co', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: 'query($s:String){Page(perPage:10){media(type:ANIME,search:$s){title{romaji english} format startDate{year} coverImage{extraLarge} bannerImage genres averageScore popularity}}}', variables: { s: search } }) });
  if (!r.ok) return;
  const m = (await r.json()).data.Page.media.find(x => x.startDate.year === year && (!format || x.format === format));
  if (!m) { console.warn(`AniList : rien pour ${search} (${year})`); return; }
  return { original: m.title.romaji, aliases: [m.title.english].filter(Boolean), poster: m.coverImage.extraLarge, backdrop: m.bannerImage ?? undefined, genres: m.genres.map(g => GENRE[g]).filter(Boolean), rating: m.averageScore ? m.averageScore / 10 : undefined, popularity: m.popularity / 5000 };
}

/* ---------- ONF ---------- */
/** Court extrait ; la description complète reste sur onf.ca. */
const excerpt = (d, n = 200) => !d ? undefined : d.length <= n ? d : `${d.slice(0, n).replace(/\s+\S*$/, '')}…`;
const onfCache = read('./cache/onf.json', {});
const SUBJECTS = [[/histoire/i, 'Histoire'], [/guerre/i, 'Guerre'], [/musique/i, 'Musique'], [/\bsports?\b|hockey/i, 'Sport'], [/enfan|famille/i, 'Famille']];
async function onfPage(slug) {
  const r = await get(`https://www.onf.ca/film/${slug}/`);
  if (!r.ok) return r.status === 0 ? onfCache[slug] : { free: false, at: today };
  const h = await r.text(), g = k => { const x = h.match(new RegExp(`'nfb_version_${k}': '((?:[^'\\\\]|\\\\.)*)'`)); return x ? decode(x[1].replace(/\\(.)/g, '$1')) : ''; };
  let ld;
  try { ld = JSON.parse(h.match(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/)[1].replace(/[\n\r\t]+/g, ' ')); } catch { return { free: false, at: today }; }
  const open = /'nfb_work_publishing_status': 'Public'/.test(h);
  let free = false;
  if (open) { // Un film payant n'a pas de source vidéo dans le lecteur intégré.
    const e = await get(`https://www.onf.ca/film/${slug}/embed/player/`);
    if (e.status === 0) return onfCache[slug];
    free = e.ok && /"source": "https:/.test(await e.text());
  }
  if (!free) return { free, at: today };
  const subjects = h.match(/'nfb_version_subject': "([^"]*)"/)?.[1] ?? '';
  return {
    free, at: today, t: decode(ld.name), d: decode(ld.description ?? '').replace(/<[^>]+>/g, '').slice(0, 210), y: +g('year') || undefined, s: +g('duration') || undefined, by: g('creator'),
    l: h.match(/'nfb_version_lang': '(\w+)'/)?.[1] ?? '', c: h.match(/'fr': \['([^']+)'/)?.[1] ?? '', g: SUBJECTS.filter(([x]) => x.test(decode(subjects))).map(x => x[1]),
    p: ld.image && decode(ld.image).split('?')[0], b: ld.thumbnailUrl && decode(ld.thumbnailUrl).split('?')[0],
  };
}
async function onf() {
  const r = await get('https://www.onf.ca/sitemap-films.xml');
  if (r.ok) {
    const slugs = [...(await r.text()).matchAll(/\/film\/([^/<]+)\/<\/loc>/g)].map(m => m[1]), live = new Set(slugs), max = +(process.env.ONF_MAX ?? 500);
    for (const k of Object.keys(onfCache)) if (!live.has(k)) delete onfCache[k];
    // Nouveaux films d'abord, puis les fiches vérifiées il y a le plus longtemps.
    const todo = slugs.filter(s => onfCache[s]?.at !== today).sort((a, b) => (onfCache[a]?.at ?? '').localeCompare(onfCache[b]?.at ?? '')).slice(0, max);
    let n = 0;
    await pool(todo, 4, async s => { const x = await onfPage(s); if (x) onfCache[s] = x; if (++n % 100 === 0) { save('./cache/onf.json', onfCache); console.log(`ONF ${n}/${todo.length}`); } });
    save('./cache/onf.json', onfCache);
  } else console.warn('ONF injoignable : dernière liste conservée.');
  const size = (u, w) => u && `${u}?w=${w}`;
  return Object.entries(onfCache).filter(([, x]) => x.free && x.t && x.s >= 120).map(([slug, x]) => ({
    id: `nami-onf-${slug}`, kind: 'film', title: x.t, year: x.y, overview: excerpt(x.d), overviewLang: x.l === 'en' ? 'en' : 'fr', credit: [x.by, 'ONF'].filter(Boolean).join(' · '),
    poster: size(x.p ?? x.b, 400), backdrop: size(x.b, 900), runtime: Math.round(x.s / 60),
    genres: [...new Set([x.c === 'Fiction' ? 'Drame' : x.c === 'Animation' ? 'Animation' : x.c === 'Documentaire' ? 'Documentaire' : '', ...x.g])].filter(Boolean),
    popularity: (x.p ? 3 : 0) + (x.c === 'Fiction' ? 3 : x.c === 'Animation' ? 2.5 : 0) + Math.min(2, x.s / 3000) + (x.y > 1990 ? 1 : 0), free: 'app',
    seasons: [{ n: 1, name: 'Film', episodes: [{ n: 1, title: '', duration: x.s, sources: [{ id: `onf-${slug}`, provider: 'onf', name: 'ONF', type: 'iframe', lang: x.l === 'fr' ? 'VF' : x.l === 'en' ? 'VA' : x.l === 'null' ? 'MUET' : 'VO', embed: `https://www.onf.ca/film/${slug}/embed/player/`, page: `https://www.onf.ca/film/${slug}/`, licence: 'Lecteur officiel de l’ONF', checkedAt: x.at }] }] }],
  }));
}

/* ---------- Assemblage ---------- */
const skip = p => only && only !== p, oldOf = f => old.titles.filter(f);
const isOnf = t => t.id.startsWith('nami-onf-');
async function curated() {
  return (await pool(config.titles, 4, async t => {
    const { anilist: a, youtube: y, episodes, ...base } = t, meta = a ? await anilist(a, t.year, t.format) : undefined, before = old.titles.find(x => x.id === t.id);
    let seasons = [];
    if (y) seasons = await youtubeSeries(y);
    if (episodes) {
      const eps = await pool(episodes, 3, async (e, i) => {
        const sources = [];
        for (const [lang, refs] of Object.entries(e.archive ?? {})) for (const ref of refs) { const s = await archive(ref); if (s) sources.push({ ...s, lang }); }
        for (const [lang, v] of Object.entries(e.youtube ?? {})) { const x = await youtube(v.id, v.channel, v.author); if (x.ok) sources.push({ id: `yt-${v.id}`, provider: 'youtube', name: x.author, type: 'youtube', lang, youtubeId: v.id, page: `https://www.youtube.com/watch?v=${v.id}`, licence: 'Chaîne officielle', checkedAt: today }); }
        return { n: i + 1, title: e.title ?? '', duration: sources.find(s => s.duration)?.duration, sources: sources.map(({ duration: _, ...s }) => s) };
      });
      const ok = eps.filter(e => e.sources.length);
      if (ok.length) seasons.push({ n: 1, name: 'Saison 1', episodes: ok });
    }
    if (!seasons.length) return;
    const first = seasons[0].episodes[0].sources[0], still = first.youtubeId ? `https://i.ytimg.com/vi/${first.youtubeId}/hqdefault.jpg` : first.provider === 'archive' ? `https://archive.org/services/img/${first.page.split('/').pop()}` : undefined;
    const { aliases, genres, ...m } = meta ?? { aliases: [], genres: [] };
    const fallback = before && a && !meta ? { poster: before.poster, backdrop: before.backdrop, rating: before.rating, popularity: before.popularity, original: before.original } : {};
    return { poster: still, overviewLang: 'fr', free: 'app', ...fallback, ...m, ...base, format: undefined, genres: base.genres ?? genres, aliases: [...new Set([...(base.aliases ?? []), ...aliases])], seasons };
  })).filter(Boolean);
}
const main = skip('config') ? oldOf(t => !isOnf(t)) : await curated();
save('./cache/youtube.json', ytCache);
const films = skip('onf') ? oldOf(isOnf) : await onf();
const titles = [...main, ...films.sort((a, b) => b.popularity - a.popularity)];
// Garde-fou : une panne générale ne doit jamais vider le catalogue en ligne.
if (titles.length < old.titles.length * 0.6) { console.error(`Arrêt : ${titles.length} titres contre ${old.titles.length} auparavant.`); process.exit(1); }
save('../public/data/sources.json', { generatedAt: now, titles });
const count = f => titles.filter(f).length;
console.log(`${titles.length} titres : ${count(t => t.kind === 'anime')} animés, ${count(t => t.kind === 'serie')} séries, ${count(t => t.kind === 'film')} films ; ${titles.reduce((a, t) => a + t.seasons.reduce((b, s) => b + s.episodes.length, 0), 0)} vidéos.`);
console.log('Retirées :', report.retirées.length, report.retirées.slice(0, 40)); console.log('Conservées faute de réponse :', report.conservées.length);
