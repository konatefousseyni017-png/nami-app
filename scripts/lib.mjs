/** Lit « S1 EP 2 », « Episode12 », « EP03 », « #4 » dans un titre et isole le nom de l'épisode. */
export function epInfo(title, o = {}) {
  const m = title.match(/S(\d+)\s*:?\s*EP?\s*(\d+)(?![\d-]|\s*[-&])/i) ?? title.match(/(?:é|e)p(?:isode|\.)?\s*(\d+)(?![\d-])/i)?.toSpliced(1, 0, '1') ?? title.match(/#\s*(\d+)/)?.toSpliced(1, 0, '1');
  if (!m) return;
  let name = o.nameFirst ? title.split(/\s*\|| - HIGH CARD/)[0] : '';
  const after = title.slice(title.indexOf(m[0]) + m[0].length).replace(/^\s*[:•\-–|]\s*/, '');
  if (!name && after && !/^\s*[([|]/.test(after)) name = after.split(/\s*[|[]/)[0];
  if (/^english (sub|dub)/i.test(name)) name = '';
  name = name.replace(/\((?:w\/|season).*?\)/i, '').replace(/^["“]|["”]$/g, '').trim();
  return { s: +m[1], n: +m[2], title: name };
}
const ENT = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };
export const decode = s => s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (a, e) => e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? a);
/** Traite une liste avec n tâches simultanées, en gardant l'ordre. */
export async function pool(list, n, f) {
  const out = Array(list.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (i < list.length) { const k = i++; out[k] = await f(list[k], k); } }));
  return out;
}
