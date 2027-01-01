/** Wikipédia en français (CC BY-SA) : une requête à la fois, en respectant le délai demandé. */
import { get } from './net.mjs';
const API = 'https://fr.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1&prop=description|extracts|pageimages&exintro=1&explaintext=1&exchars=420&exlimit=20&piprop=thumbnail&pithumbsize=400&pilicense=any';
const wait = ms => new Promise(r => setTimeout(r, ms));
export async function pages(query, chars = 420) {
  const r = await get(`${API.replace('exchars=420', `exchars=${chars}`)}&${query}`);
  await wait(+(process.env.WIKI_WAIT ?? 1100));
  if (!r.ok) return;
  return ((await r.json()).query?.pages ?? []).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
}
/** Nombre de lectures de chaque article sur sept jours. */
export async function views(ids) {
  const out = new Map(ids.map(i => [+i, 0]));
  for (let next = '', n = 0; n < 8; n++) {
    const r = await get(`https://fr.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&prop=pageviews&pvipdays=7&pageids=${ids.join('|')}${next}`);
    await wait(+(process.env.WIKI_WAIT ?? 1100));
    if (!r.ok) return;
    const d = await r.json();
    for (const p of d.query?.pages ?? []) for (const v of Object.values(p.pageviews ?? {})) out.set(p.pageid, (out.get(p.pageid) ?? 0) + (v ?? 0));
    if (!d.continue) break;
    next = '&' + new URLSearchParams(d.continue);
  }
  return out;
}
