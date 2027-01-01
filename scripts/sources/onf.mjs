/** Office national du film : films gratuits, lus par son lecteur intégrable officiel. */
import { decode, pool } from '../lib.mjs';
import { get, read, save, today } from './net.mjs';

/** Court extrait ; la description complète appartient à l'ONF. */
const excerpt = (d, n = 200) => !d ? undefined : d.length <= n ? d : `${d.slice(0, n).replace(/\s+\S*$/, '')}…`;
const CACHE = 'scripts/cache/onf.json', cache = read(CACHE, {});
const SUBJECTS = [[/histoire/i, 'Historique'], [/guerre/i, 'Guerre'], [/musique/i, 'Musique'], [/\bsports?\b|hockey/i, 'Sport'], [/enfan|famille/i, 'Famille']];
const OLD = { Histoire: 'Historique' };
async function page(slug) {
  const r = await get(`https://www.onf.ca/film/${slug}/`);
  if (!r.ok) return r.status === 0 ? cache[slug] : { free: false, at: today };
  const h = await r.text(), g = k => { const x = h.match(new RegExp(`'nfb_version_${k}': '((?:[^'\\\\]|\\\\.)*)'`)); return x ? decode(x[1].replace(/\\(.)/g, '$1')) : ''; };
  let ld;
  try { ld = JSON.parse(h.match(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/)[1].replace(/[\n\r\t]+/g, ' ')); } catch { return { free: false, at: today }; }
  let free = false;
  if (/'nfb_work_publishing_status': 'Public'/.test(h)) { // Un film payant n'a pas de source vidéo dans le lecteur intégré.
    const e = await get(`https://www.onf.ca/film/${slug}/embed/player/`);
    if (e.status === 0) return cache[slug];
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
export async function onf() {
  const r = await get('https://www.onf.ca/sitemap-films.xml');
  if (r.ok) {
    const slugs = [...(await r.text()).matchAll(/\/film\/([^/<]+)\/<\/loc>/g)].map(m => m[1]), live = new Set(slugs), max = +(process.env.ONF_MAX ?? 500);
    if (slugs.length) for (const k of Object.keys(cache)) if (!live.has(k)) delete cache[k];
    // Nouveaux films d'abord, puis les fiches vérifiées il y a le plus longtemps.
    const todo = slugs.filter(s => cache[s]?.at !== today).sort((a, b) => (cache[a]?.at ?? '').localeCompare(cache[b]?.at ?? '')).slice(0, max);
    await pool(todo, 4, async s => { const x = await page(s); if (x) cache[s] = x; });
    save(CACHE, cache);
  } else console.warn('ONF injoignable : dernière liste conservée.');
  const size = (u, w) => u && `${u}?w=${w}`;
  return Object.entries(cache).filter(([, x]) => x.free && x.t && x.s >= 120).map(([slug, x]) => ({
    id: `nami-onf-${slug}`, kind: 'film', title: x.t, year: x.y, country: 'CA', overview: excerpt(x.d), overviewLang: x.l === 'en' ? 'en' : 'fr', director: x.by || undefined, credit: 'ONF',
    poster: size(x.p ?? x.b, 400), backdrop: size(x.b, 900), runtime: Math.round(x.s / 60),
    genres: [...new Set([x.c === 'Fiction' ? 'Drame' : x.c === 'Animation' ? 'Animation' : x.c === 'Documentaire' ? 'Documentaire' : '', ...x.g.map(g => OLD[g] ?? g)])].filter(Boolean),
    popularity: (x.p ? 3 : 0) + (x.c === 'Fiction' ? 3 : x.c === 'Animation' ? 2.5 : 0) + Math.min(2, x.s / 3000) + (x.y > 1990 ? 1 : 0), free: 'app',
    seasons: [{ n: 1, name: 'Film', episodes: [{ n: 1, title: '', duration: x.s, sources: [{ id: `onf-${slug}`, provider: 'onf', type: 'iframe', lang: x.l === 'fr' ? 'VF' : x.l === 'en' ? 'VA' : x.l === 'null' ? 'MUET' : 'VO', embed: `https://www.onf.ca/film/${slug}/embed/player/`, licence: 'Lecteur officiel de l’ONF', checkedAt: x.at }] }] }],
  }));
}
