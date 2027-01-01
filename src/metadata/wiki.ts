import { getJSON } from '../lib/http';
import { norm } from '../lib/text';
import { wikiTitle, type WikiPage } from '../lib/wikiparse';
import type { Details, Title } from '../types';

/** Fiches de films en français, sans clé (Wikipédia, CC BY-SA). */
const API = 'https://fr.wikipedia.org/w/api.php?format=json&formatversion=2&origin=*&redirects=1';
const BITS = 'prop=description|extracts|pageimages&exintro=1&explaintext=1&exlimit=12&piprop=thumbnail&pilicense=any';
const pages = async (q: string, o = 'exchars=500&pithumbsize=400'): Promise<WikiPage[]> =>
  ((await getJSON<{ query?: { pages: WikiPage[] } }>(`${API}&action=query&${BITS}&${o}&${q}`, { ttl: 2880 })).query?.pages ?? []).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
export const search = async (q: string): Promise<Title[]> =>
  (await pages(`generator=search&gsrlimit=12&gsrsearch=${encodeURIComponent(`${q} film`)}`)).map(p => wikiTitle(p)).filter(t => !!t);

const text = (e?: Element | null) => e ? [...(e.querySelectorAll('li').length ? e.querySelectorAll('li') : [e])].map(x => { const c = x.cloneNode(true) as Element; c.querySelectorAll('sup,style,img,.mw-editsection').forEach(y => y.remove()); c.querySelectorAll('br').forEach(b => b.replaceWith('\n')); return c.textContent ?? ''; }).join('\n').split('\n').map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean) : [];
/** L'encadré de l'article donne durée, réalisation et distribution. */
export function infobox(html: string) {
  const d = new DOMParser().parseFromString(html, 'text/html'), rows = [...d.querySelectorAll('.infobox_v3 tr, .infobox tr')];
  const get = (r: RegExp) => text(rows.find(x => r.test(x.querySelector('th')?.textContent?.trim() ?? ''))?.querySelector('td'));
  const time = get(/^Durée/).join(' '), h = /(\d+)\s*h(?:eures?)?\s*(\d+)?/.exec(time);
  return { director: get(/^Réalisa/).join(', ') || undefined, cast: get(/^Acteurs|^Distribution/).slice(0, 10), runtime: h ? +h[1] * 60 + +(h[2] ?? 0) : +(/\d+/.exec(time)?.[0] ?? 0) || undefined, original: get(/^Titre original/)[0], quebec: get(/^Titre québécois/)[0] };
}
export async function details(id: string): Promise<Details> {
  const n = id.slice(5), [p, html] = await Promise.all([pages(`pageids=${n}`, 'pithumbsize=900'), getJSON<{ parse?: { text: string } }>(`${API.replace('&redirects=1', '')}&action=parse&prop=text&section=0&disabletoc=1&pageid=${n}`, { ttl: 2880 }).catch(() => undefined)]);
  const t = p[0] && wikiTitle(p[0]);
  if (!t) throw new Error('Cette fiche n’existe plus.');
  const i = html?.parse ? infobox(html.parse.text) : undefined;
  return { ...t, director: i?.director ?? t.director, cast: i?.cast, runtime: i?.runtime, original: i?.original ?? t.original, aliases: i?.quebec ? [i.quebec] : undefined };
}
/** Résumé français d'un titre connu ailleurs ; rien si l'article ne correspond pas clairement. */
export async function french(names: string[], year: number | undefined, hint: string): Promise<{ overview: string; title?: string } | undefined> {
  const known = names.filter(Boolean).map(norm);
  for (const p of await pages(`generator=search&gsrlimit=6&gsrsearch=${encodeURIComponent(`${names[0]} ${hint}`)}`, 'exchars=900&pithumbsize=100').catch(() => [])) {
    const d = p.description ?? '', x = (p.extract ?? '').replace(/\s+/g, ' ').trim(), name = norm(p.title.replace(/\s*\([^)]*\)$/, ''));
    if (!/manga|anim|série|light novel|film|feuilleton|drama/i.test(d) || /^(liste|personnage|épisode|saison)/i.test(d) || /^(Liste|Saison|Personnages)/.test(p.title)) continue;
    if (!known.includes(name) && !known.some(k => k.length > 3 && norm(x.slice(0, 260)).includes(k))) continue;
    const w = wikiTitle(p);
    if (w && year && w.year && Math.abs(w.year - year) > 1) continue;
    if (x.length > 80) return { overview: x, title: w?.kind === 'serie' ? w.title : undefined };
  }
}
