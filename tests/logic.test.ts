import { describe, expect, it } from 'vitest';
import { accepts, dedupe, parse } from '../src/metadata/catalog';
import { findFree, markFree, nextEpisode, orderSources, prevEpisode, searchFree } from '../src/streaming/free';
import { withBackup } from '../src/metadata/anime';
import { seasonOf } from '../src/metadata/anilist';
import { ranked, type Rankings } from '../src/metadata/local';
import { changes } from '../src/lib/news';
import { withLocal } from '../src/lib/downloads';
import { split } from '../src/pages/Library';
import { frenchText, wikiTitle } from '../src/lib/wikiparse';
import { trusted } from '../src/streaming/providers';
import { clock, dayKey, guessFile, hour, match, norm, toVtt } from '../src/lib/text';
import { empty, exportable, mergeShared, type Shared } from '../src/lib/store';
import { recommend } from '../src/lib/recommend';
import { autoHeight, lower, pickAuto, pickVariant, resumeAt, skipNow } from '../src/player/logic';
import type { FreeTitle, Lang, Source, Title } from '../src/types';
// @ts-expect-error module du robot, sans types
import { decode } from '../scripts/lib.mjs';

const src = (id: string, lang: Lang) => ({ id, lang } as Source);
const free = (o: Partial<FreeTitle>): FreeTitle => ({ id: 'nami-x', kind: 'serie', title: 'X', genres: [], seasons: [], ...o });
const t = (o: Partial<Title>): Title => ({ id: 'a', kind: 'anime', title: 'A', genres: [], ...o });
const V = [{ label: '480p', height: 480, url: 'a' }, { label: '1080p', height: 1080, url: 'c' }, { label: '720p', height: 720, url: 'b' }];

describe('recherche', () => {
  it('ignore accents et fautes, accepte une saisie partielle', () => {
    expect(match('detective', 'Détective Conan')).toBeGreaterThan(0.9);
    expect(match('nosfertau', 'Nosferatu')).toBeGreaterThan(0.5);
    expect(match('nosferato', 'Nosferatu le vampire')).toBeGreaterThan(0.5);
    expect(match('code ly', 'Code Lyoko')).toBeGreaterThan(0.9);
    expect(match('naruto', 'Code Lyoko')).toBe(0);
  });
  it('classe le meilleur titre en premier', () => {
    expect(searchFree([free({ id: '1', title: 'Les Gundam' }), free({ id: '2', title: 'Gundam' })], 'gundam')[0].id).toBe('2');
  });
});
describe('sources', () => {
  it('langue préférée, puis VF, VOSTFR, VO', () => {
    const l = [src('vo', 'VO'), src('st', 'VOSTFR'), src('vf', 'VF')];
    expect(orderSources(l, 'VO').map(x => x.id)).toEqual(['vo', 'vf', 'st']);
    expect(orderSources(l, 'VF').map(x => x.id)).toEqual(['vf', 'st', 'vo']);
  });
  it('épisode suivant, changement de saison et fin', () => {
    const ep = (n: number) => ({ n, title: '', sources: [] });
    const f = free({ seasons: [{ n: 1, name: '', episodes: [ep(1), ep(2)] }, { n: 2, name: '', episodes: [ep(1)] }] });
    expect(nextEpisode(f, 1, 1)).toEqual({ s: 1, e: 2 });
    expect(nextEpisode(f, 1, 2)).toEqual({ s: 2, e: 1 });
    expect(nextEpisode(f, 2, 1)).toBeUndefined();
    expect(prevEpisode(f, 2, 1)).toEqual({ s: 1, e: 2 }); expect(prevEpisode(f, 1, 1)).toBeUndefined();
  });
  it('rapproche une fiche seulement si nom, année et format concordent', () => {
    const all = [free({ kind: 'anime', title: 'Lady Oscar', aliases: ['Versailles no Bara'], year: 1979 })];
    expect(findFree(all, t({ original: 'Versailles no Bara', year: 1979 }))).toBeTruthy();
    expect(findFree(all, t({ original: 'Versailles no Bara', year: 2025 }))).toBeUndefined();
    expect(findFree(all, t({ original: 'Versailles no Bara', year: 1979, kind: 'film' }))).toBeUndefined();
    expect(findFree(all, t({ original: 'Versailles no Bara' }))).toBeUndefined();
  });
  it('le relais répond quand AniList tombe', async () => {
    Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });
    expect(await withBackup(() => Promise.reject(new Error()), () => Promise.resolve('ok'))).toBe('ok');
  });
});
describe('lecture', () => {
  it('qualité', () => { expect(pickVariant(V, 720).label).toBe('720p'); expect(pickVariant(V, 240).label).toBe('480p'); expect(lower(V, V[1])!.label).toBe('720p'); expect(lower(V, V[0])).toBeUndefined(); });
  it('reprise', () => { expect(resumeAt(120, 1000)).toBe(117); expect(resumeAt(5, 1000)).toBe(0); expect(resumeAt(990, 1000)).toBe(0); });
  it('horloge', () => { expect(clock(65)).toBe('1:05'); expect(clock(3725)).toBe('1:02:05'); expect(clock(NaN)).toBe('0:00'); });
});
describe('données', () => {
  const e = (at: number, off?: boolean) => ({ t: t({}), at, off });
  const s = (fav: Shared['fav']): Shared => ({ ...exportable(empty()), fav });
  it('fusionne par date, suppressions comprises', () => {
    const m = mergeShared(s({ a: e(1), b: e(5) }), s({ a: e(2, true), b: e(3), c: e(1) }));
    expect(m.fav.a.off).toBe(true); expect(m.fav.b.at).toBe(5); expect(m.fav.c).toBeTruthy();
  });
  it('refuse un fichier étranger et n’exporte aucune clé', () => {
    expect(() => mergeShared(s({}), {} as Shared)).toThrow();
    const st = empty(); st.settings.tmdbKey = 'SECRET'; st.settings.gistToken = 'SECRET';
    expect(JSON.stringify(exportable(st))).not.toContain('SECRET');
  });
  it('recommande selon les goûts, sans répéter le déjà-vu', () => {
    const seen = t({ id: '1', genres: ['Horreur'] });
    const r = recommend({ fav: { 1: { t: seen, at: Date.now() } }, list: {}, later: {}, progress: {} }, [seen, t({ id: '2', kind: 'film', genres: ['Comédie'] }), t({ id: '3', genres: ['Horreur'] })]);
    expect(r.map(x => x.id)).toEqual(['3']);
  });
  it('le gratuit gagne sur son doublon', () => { expect(dedupe([t({ id: 'mal-1', year: 2000 }), t({ id: 'nami-1', year: 2000, free: 'app' })]).map(x => x.id)).toEqual(['nami-1']); });
  it('saison de diffusion', () => { expect(seasonOf(new Date(2027, 0, 5))).toEqual({ year: 2027, season: 'WINTER' }); expect(seasonOf(new Date(2026, 11, 5), 1)).toEqual({ year: 2027, season: 'WINTER' }); });
});
describe('recherche intelligente', () => {
  it.each([['SNK', 16498], ['kny', 38000], ['Jujutsu Kaisen', 40748], ['attaque des titan', 16498], ['demon slayr', 38000], ['HxH', 11061], ['naruto shippuden', 1735]])('%s', (q, id) => expect(parse(q).known[0]).toBe(id));
  it('reconnaît année, genre et thème', () => { expect(parse('spider-man 2002')).toMatchObject({ year: 2002, text: 'spider man' }); expect(parse('horreur').genre).toBe('Horreur'); expect(parse('films africains').theme).toBe('films-africains'); });
  it('filtres : langue, qualité, note, année, rayon', () => {
    const x = t({ kind: 'film', free: 'app', langs: ['VF'], quality: 720, year: 1995, rating: 7, country: 'KR' }), ok = (o: object) => accepts({ sort: 'notes', ...o }, x);
    expect([ok({ lang: 'VF' }), ok({ lang: 'VOSTFR' }), ok({ quality: 1080 }), ok({ min: 7 }), ok({ min: 8 }), ok({ from: 1990, to: 1999 }), ok({ from: 2000 }), ok({ kind: 'drama' })]).toEqual([true, false, false, true, false, true, false, false]);
  });
});
describe('Wikipédia', () => {
  const p = (title: string, description: string, extract = '') => wikiTitle({ pageid: 1, title, description, extract });
  it('lit un film', () => expect(p('Avengers (film)', 'film de Joss Whedon, sorti en 2012', "Avengers (Marvel's The Avengers), ou Les Avengers : Le film au Québec, est un film de super-héros américain coécrit et réalisé par Joss Whedon, sorti en 2012.")).toMatchObject({ kind: 'film', title: 'Avengers', original: "Marvel's The Avengers", year: 2012, country: 'US', director: 'Joss Whedon', genres: ['Super-héros'] }));
  it('lit une série et un film futur', () => { expect(p('Emily in Paris', 'série télévisée américaine')?.kind).toBe('serie'); expect(p('Dune, troisième partie', 'film américain de 2026')?.year).toBe(2026); });
  it('résumé français : titre exact, puis série entière, jamais une suite', () => {
    const w = (title: string, description = 'série manga') => ({ pageid: 1, title, description, extract: `${title} est un manga. `.repeat(8) }), ask = (l: string[], ...n: string[]) => frenchText(l.map(x => w(x)), n, undefined, norm)?.overview.slice(0, 22);
    expect(ask(['Bleach: Thousand-Year Blood War', 'Bleach (manga)'], 'Bleach')).toMatch(/^Bleach \(manga\)/); expect(ask(['Bleach: Thousand-Year Blood War'], 'Bleach')).toBeUndefined();
    expect(ask(['Code Geass'], 'Code Geass : Lelouch of the Rebellion')).toMatch(/^Code Geass/); expect(ask(['Naruto'], 'One Piece')).toBeUndefined();
  });
  it.each([['Liste de films sénégalais', 'page de liste de Wikimédia'], ['Harry Potter', 'série littéraire de fantasy'], ['Fast and Furious', 'série de films'], ['Filmographie de Clint Eastwood', 'filmographie'], ['Film de super-héros', 'genre cinématographique'], ['Tom Cruise', 'acteur américain']])('écarte %s', (a, b) => expect(p(a, b)).toBeUndefined());
});
describe('calendrier et classement', () => {
  it('heure de Montréal', () => { const x = Date.UTC(2027, 0, 5, 3, 30); expect(dayKey(x)).toBe('2027-01-04'); expect(hour(x)).toMatch(/22.*30/); });
  it('additionne les relevés', () => {
    const r = { days: [{ d: '1', anime: ['a', 'b'], film: [], serie: [] }, { d: '2', anime: ['b', 'c'], film: [], serie: [] }], titles: { a: t({ id: 'a' }), b: t({ id: 'b' }), c: t({ id: 'c' }) } } as Rankings;
    expect(ranked(r, 'anime', 7)).toMatchObject({ days: 2, titles: [{ id: 'b' }, { id: 'a' }, { id: 'c' }] }); expect(ranked(r, 'anime', 1).titles.map(x => x.id)).toEqual(['b', 'c']);
  });
});
describe('mes vidéos', () => {
  it.each([['Demon Slayer S02E05 VOSTFR.mp4', 2, 5, 'VOSTFR'], ['Blue.Lock.-.15.VF.1080p.mp4', 1, 15, 'VF'], ['[Team] One Piece - 1071 [720p].mkv', 1, 1071, 'VO'], ['Kingdom saison 3 episode 12.mp4', 3, 12, 'VO'], ['Bleach ep07.mp4', 1, 7, 'VO']])('%s', (n, s, e, lang) => expect(guessFile(n)).toEqual({ s, e, lang }));
  it('rend un épisode lisible', () => {
    const f = withLocal(undefined, 'mal-1', [{ id: 'local-1', kind: 'import', title: 'x', size: 1, mime: '', addedAt: 0, titleId: 'mal-1', s: 1, e: 3, lang: 'VF', t: t({ id: 'mal-1' }) }])!;
    expect(f.seasons[0].episodes[0]).toMatchObject({ n: 3, sources: [{ provider: 'local', lang: 'VF' }] }); expect(withLocal(undefined, 'mal-2', [])).toBeUndefined();
  });
  it('SRT vers WebVTT', () => expect(toVtt('1\r\n00:00:01,500 --> 00:00:02,000\r\nOui, oui')).toBe('WEBVTT\n\n1\n00:00:01.500 --> 00:00:02.000\nOui, oui'));
});
describe('sécurité, alertes, générique', () => {
  const s = (o: object) => trusted({ id: '', lang: 'VF', licence: '', type: 'iframe', provider: 'onf', ...o } as Source);
  it('refuse tout lecteur hors de son éditeur', () => { expect(s({ embed: 'https://www.onf.ca/film/x/embed/player/' })).toBe(true); expect(s({ embed: 'https://www.youtube.com/embed/x' })).toBe(false); expect(s({ embed: 'https://www.onf.ca.pirate.tv/x' })).toBe(false); expect(s({ provider: 'youtube', embed: 'https://www.onf.ca/' })).toBe(false); });
  it('alertes', () => { expect(changes(undefined, { n: 4 }, false)).toEqual([]); expect(changes({ n: 3 }, { n: 4 }, false)).toEqual([['episode', 'Épisode 4 diffusé']]); expect(changes({ langs: ['VO'] }, { langs: ['VO', 'VF'] }, true)[0][0]).toBe('vf'); expect(changes({ season: 1, n: 12 }, { season: 2, n: 13 }, false)[0][0]).toBe('season'); expect(changes({ film: false }, { film: true }, true)[0][0]).toBe('film'); });
  it('générique et qualité automatique', () => { const l = [{ type: 'op' as const, from: 60, to: 150 }]; expect(skipNow(l, 70)).toBeTruthy(); expect(skipNow(l, 149)).toBeUndefined(); expect(autoHeight()).toBe(720); expect(autoHeight({ effectiveType: '3g' })).toBe(360); expect(autoHeight({ downlink: 10 })).toBe(1080); });
  it('automatique : évite 240p quand une bonne qualité existe', () => { const v = (...h: number[]) => h.map(height => ({ height, label: `${height}p`, url: '' })); expect([pickAuto(v(240, 1080), 720), pickAuto(v(480, 1080), 720), pickAuto(v(240, 2160), 720), pickAuto(v(240, 1080), 360), pickAuto(v(240), 720)].map(x => x.height)).toEqual([1080, 480, 240, 240, 240]); });
  it('bibliothèque : terminé ou en cours', () => { const e = (id: string, o: object) => ({ t: t({ id, episodes: 2 }), s: 1, e: 1, ep: '', pos: 9, dur: 10, at: 1, ...o }); const r = split({ a: e('a', { done: true }), b: e('b', { done: true }), c: e('b', { e: 2, done: true }) }); expect(r.going.map(x => x.id)).toEqual(['a']); expect(r.done.map(x => x.id)).toEqual(['b']); });
  it('une fiche reliée garde son identifiant et pointe vers la vidéo', () => expect(markFree([free({ id: 'nami-1', kind: 'film', title: 'Nosferatu', year: 1922 })], [t({ id: 'wiki-9', kind: 'film', title: 'Nosferatu', year: 1922 })])[0]).toMatchObject({ id: 'wiki-9', free: 'app', freeId: 'nami-1' }));
  it('robot : entités HTML', () => expect(decode('L&#x27;&eacute; &amp; &#39;')).toBe("L'&eacute; & '"));
});
