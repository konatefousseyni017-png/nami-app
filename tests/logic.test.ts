import { describe, expect, it } from 'vitest';
import { dedupe } from '../src/api/catalog';
import { findFree, nextEpisode, orderSources, searchFree } from '../src/api/free';
import { withBackup } from '../src/api/anime';
import { seasonOf } from '../src/api/anilist';
import { clock, match } from '../src/lib/text';
import { empty, exportable, mergeShared, type Shared } from '../src/lib/store';
import { recommend } from '../src/lib/recommend';
import { lower, pickVariant, resumeAt } from '../src/player/logic';
import type { FreeTitle, Lang, Source, Title } from '../src/types';
// @ts-expect-error module du robot, sans types
import { epInfo, decode } from '../scripts/lib.mjs';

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
  });
  it('rapproche une fiche seulement si nom, année et format concordent', () => {
    const all = [free({ kind: 'anime', title: 'Lady Oscar', aliases: ['Versailles no Bara'], year: 1979 })];
    expect(findFree(all, t({ original: 'Versailles no Bara', year: 1979 }))).toBeTruthy();
    expect(findFree(all, t({ original: 'Versailles no Bara', year: 2025 }))).toBeUndefined();
    expect(findFree(all, t({ original: 'Versailles no Bara', year: 1979, kind: 'film' }))).toBeUndefined();
    expect(findFree(all, t({ original: 'Versailles no Bara' }))).toBeUndefined();
  });
  it('le relais répond quand Jikan tombe', async () => {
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
    const r = recommend({ fav: { 1: { t: seen, at: Date.now() } }, later: {}, progress: {} }, [seen, t({ id: '2', kind: 'film', genres: ['Comédie'] }), t({ id: '3', genres: ['Horreur'] })]);
    expect(r.map(x => x.id)).toEqual(['3']);
  });
  it('le gratuit gagne sur son doublon', () => { expect(dedupe([t({ id: 'mal-1', year: 2000 }), t({ id: 'nami-1', year: 2000, free: 'app' })]).map(x => x.id)).toEqual(['nami-1']); });
  it('saison de diffusion', () => { expect(seasonOf(new Date(2027, 0, 5))).toEqual({ year: 2027, season: 'WINTER' }); expect(seasonOf(new Date(2026, 11, 5), 1)).toEqual({ year: 2027, season: 'WINTER' }); });
});
describe('robot : titres d’épisodes', () => {
  it.each([
    ['CODE LYOKO - EP01 - Teddy Gozilla', 1, 1, 'Teddy Gozilla'],
    ['Foot 2 Rue - S1 EP 2 : But surprise', 1, 2, 'But surprise'],
    ['Mobile Suit Gundam SEED - Episode12 (w/subtitles)', 1, 12, ''],
    ['Mobile Suit Gundam the Witch from Mercury #23 (w/subtitles)', 1, 23, ''],
    ["Umamusume S1:E2 • Let Me Race | MULTI-SUB [#ItsAnime]", 1, 2, 'Let Me Race'],
    ["Tomorrow's Joe | EP01 | English Sub", 1, 1, ''],
  ])('%s', (x, s, n, name) => expect(epInfo(x)).toEqual({ s, n, title: name }));
  it('ignore les compilations', () => expect(epInfo('Triple FOOT 2 RUE [S2 EP5-7] Triple Épisode')).toBeUndefined());
  it('entités HTML', () => expect(decode('L&#x27;&eacute; &amp; &#39;')).toBe("L'&eacute; & '"));
});
