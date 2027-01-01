import type { Title } from '../types';

/** Lecture des articles de Wikipédia en français. Partagé par l'application et par le robot (Node lit ce fichier tel quel). */
export interface WikiPage { pageid: number; title: string; index?: number; description?: string; extract?: string; thumbnail?: { source: string; width: number; height: number } }

const GENRE: [RegExp, string][] = [
  [/super-?h[ée]ros/i, 'Super-héros'], [/science-fiction|d'anticipation|post-apocalyptique/i, 'Science-fiction'], [/fantastique|fantasy|merveilleux/i, 'Fantastique'], [/horreur|[ée]pouvante|slasher|zombies/i, 'Horreur'],
  [/thriller|suspense|espionnage/i, 'Thriller'], [/com[ée]die|comique|parodique/i, 'Comédie'], [/romantique|romance|d'amour/i, 'Romance'], [/dramatique|\bdrame\b/i, 'Drame'], [/polici[eè]re?|gangsters?|film noir|\bcrime|braquage/i, 'Policier'],
  [/\bde guerre\b/i, 'Guerre'], [/sporti[fv]|de boxe|\bsport\b/i, 'Sport'], [/d'animation|dessin animé|\banime\b/i, 'Animation'], [/myst[eè]re/i, 'Mystère'], [/historique|biographique|biopic|p[ée]plum/i, 'Historique'],
  [/documentaire/i, 'Documentaire'], [/western/i, 'Western'], [/musical/i, 'Musique'], [/aventures?\b/i, 'Aventure'], [/d'action|arts martiaux|cape et d'[ée]p[ée]e/i, 'Action'], [/pour enfants|familial/i, 'Famille'],
];
const COUNTRY: [RegExp, string][] = [
  [/am[ée]ricain|am[ée]ricano/i, 'US'], [/fran[çc]ais|franco-/i, 'FR'], [/britanni(?:que|co)|anglais/i, 'GB'], [/japonais/i, 'JP'], [/qu[ée]b[ée]cois|canadien/i, 'CA'], [/sud-cor[ée]en/i, 'KR'], [/italien/i, 'IT'], [/allemand/i, 'DE'], [/espagnol/i, 'ES'], [/indien/i, 'IN'],
  [/s[ée]n[ée]galais/i, 'SN'], [/nig[ée]rian/i, 'NG'], [/ivoirien/i, 'CI'], [/malien/i, 'ML'], [/burkinab/i, 'BF'], [/marocain/i, 'MA'], [/alg[ée]rien/i, 'DZ'], [/tunisien/i, 'TN'], [/[ée]gyptien/i, 'EG'], [/sud-africain/i, 'ZA'], [/camerounais/i, 'CM'], [/congolais/i, 'CD'], [/chinois|hongkongais/i, 'CN'], [/belge/i, 'BE'],
];
export const AFRICA = ['SN', 'NG', 'CI', 'ML', 'BF', 'MA', 'DZ', 'TN', 'EG', 'ZA', 'CM', 'CD'];
/** Retire « (film, 2019) » du nom de la page. */
const clean = (s: string) => s.replace(/\s*\((?:film|série|mini-série|feuilleton|téléfilm)[^)]*\)$/i, '').replace(/\u00a0/g, ' ');
/** Adresse durable de l'image, sans les marqueurs de provenance. */
export const image = (u?: string) => u?.replace('//thumb.wikimedia.org/', '//upload.wikimedia.org/').replace(/\?utm_.*$/, '');
const lead = (p: WikiPage) => (p.extract ?? '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();

/** Une page de film ou de série devient une fiche ; toute autre page (liste, personne, livre, saga) est écartée. */
export function wikiTitle(p: WikiPage, country?: string): Title | undefined {
  const d = (p.description ?? '').replace(/\u00a0/g, ' ');
  const kind = /^(court |moyen |long |télé)?(-?métrage|film)\b(?!ographie)/i.test(d) && !/^films?\s+(de genre)|^s[ée]rie de films|personnage|^films\b/i.test(d) ? 'film' as const : /^(mini-)?s[ée]rie (télévisée|d'animation|animée|de télévision|télé)|^(feuilleton|drama) /i.test(d) ? 'serie' as const : undefined;
  if (!kind || /^(Liste|Filmographie|Personnages|Production|Univers|Musique|Bande originale|Distribution)\b/.test(p.title)) return;
  const x = lead(p), head = `${d}. ${x.slice(0, 420)}`;
  const year = +(/(?:sortie?s?|diffusée?s?|prévue?|de|depuis|en|\(|,)\s*(?:le \d+ \S+ |en |depuis |le |de )?((?:18|19|20)\d\d)/i.exec(d)?.[1] ?? /(?:sortie?|diffusée?|présentée?|entre|depuis)[^.]{0,60}?((?:18|19|20)\d\d)/i.exec(x)?.[1] ?? /\((?:film|série[^,]*), ((?:19|20)\d\d)/.exec(p.title)?.[1] ?? 0) || undefined;
  const original = /^[^(.]{0,120}\(([^()]{2,90})\)/.exec(x)?.[1]?.split(/,| en | ou |;/)[0].replace(/^(?:titre original|en anglais|stylisé)\s*:?\s*/i, '').trim();
  const t = p.thumbnail, flat = !!t && (t.width > t.height * 0.95 || /\.svg/i.test(t.source));
  return {
    id: `wiki-${p.pageid}`, kind, title: clean(p.title), original: original && !/^\d|^né|prononc/i.test(original) ? original : undefined, year,
    poster: image(t?.source), logo: flat || undefined, overview: x || undefined, overviewLang: 'fr',
    genres: [...new Set(GENRE.filter(([r]) => r.test(head)).map(g => g[1]))],
    country: COUNTRY.map(([r, c]) => ({ c, i: head.slice(0, 260).search(r) })).filter(o => o.i >= 0).sort((a, b) => a.i - b.i)[0]?.c ?? country,
    director: /r[ée]alisée?s? par ((?:[A-ZÉÈÀÔÎ][\p{L}.'’-]*)(?: (?:et |de |von |del |di |du |la |le )?[A-ZÉÈÀÔÎ][\p{L}.'’-]*){0,5})/u.exec(x)?.[1] ?? /^film (?:de |d['’])((?:[A-ZÉ][\p{L}.'’-]*)(?: (?:et |de |von |del )?[A-ZÉ][\p{L}.'’-]*){0,5})/u.exec(d)?.[1],
  };
}
/** Résumé français d'un titre connu ailleurs, pris dans une page de résultats ; rien si aucun article ne correspond clairement. */
export function frenchText(pages: WikiPage[], names: string[], year: number | undefined, norm: (s: string) => string): { overview: string; title?: string } | undefined {
  const known = names.filter(Boolean).map(norm), named = (p: WikiPage) => norm(p.title.replace(/\s*\([^)]*\)$/, ''));
  // Le titre exact d'abord, puis l'article de la série entière ; jamais celui d'une suite.
  for (const p of [...pages].sort((a, b) => +known.includes(named(b)) - +known.includes(named(a)))) {
    const x = lead(p), d = p.description ?? x.slice(0, 200), name = named(p);
    if (!/manga|anim|série|light novel|film|feuilleton|drama/i.test(d) || /^(liste|personnage|épisode|saison)/i.test(d) || /^(Liste|Saison|Personnages)/.test(p.title)) continue;
    const whole = known.some(k => name.length > 4 && k.startsWith(`${name} `)), sequel = known.some(k => name.startsWith(`${k} `));
    if (!known.includes(name) && (sequel || !(whole || known.some(k => k.length > 3 && norm(x.slice(0, 260)).includes(k))))) continue;
    const w = wikiTitle(p);
    if (w && year && w.year && Math.abs(w.year - year) > 1) continue;
    if (x.length > 80) return { overview: x, title: w?.kind === 'serie' ? w.title : undefined };
  }
}
