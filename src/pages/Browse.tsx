import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { Listing } from '../components/Listing';
import { Chips, Grid, Head, Problem, Skeleton } from '../components/ui';
import { browse, type Shelf } from '../metadata/catalog';
import { home } from '../metadata/anime';
import { ranked, rankings, type RankKind } from '../metadata/local';
import * as tmdb from '../metadata/tmdb';
import { GENRES, THEMES } from '../lib/genres';
import { useAsync } from '../lib/hooks';
import { freeTitles, markFree } from '../streaming/free';
import type { Lang, Title } from '../types';

const SHELVES: [Shelf, string, number][] = [['anime', 'Animés', 185], ['film', 'Films', 215], ['serie', 'Séries', 265], ['drama', 'Dramas', 330], ['dessin', 'Dessins animés', 45], ['doc', 'Documentaires', 95]];
const tile = (h: number) => ({ '--h': h } as React.CSSProperties);
export function Categories() {
  const { genre } = useParams();
  if (genre) { const th = THEMES.find(t => t.slug === genre), sh = SHELVES.find(s => s[0] === genre); return <><div className="sea low" /><Head title={th?.name ?? sh?.[1] ?? genre} /><Listing key={genre} fixed={th ? { theme: th.slug } : sh ? { kind: sh[0] } : { genre }} hide={th ? ['kind', 'genre'] : sh ? ['kind'] : ['genre']} /></>; }
  return <><div className="sea low" /><h1 className="big">Catégories</h1>
    <div className="genres big-tiles">{SHELVES.map(([v, n, h]) => <Link key={v} to={`/categories/${v}`} style={tile(h)}>{n}</Link>)}</div>
    <div className="section flat row2"><Link className="btn ghost" to="/regarder"><Icon n="play" size={19} />À regarder</Link><Link className="btn ghost" to="/filtres"><Icon n="filter" size={19} />Filtres avancés</Link></div>
    <div className="section flat"><header><h2>Genres</h2><Link to="/calendrier">Calendrier</Link></header></div>
    <div className="genres">{[...GENRES.map(g => ({ to: g.name, ...g })), ...THEMES.map(t => ({ to: t.slug, ...t }))].map(g => <Link key={g.to} to={`/categories/${encodeURIComponent(g.to)}`} style={tile(g.hue)}>{g.name}</Link>)}</div></>;
}
export const Everything = () => <><div className="sea low" /><Head title="Filtres avancés" /><Listing /></>;
export function Playable() {
  const [q] = useSearchParams(), lang = q.get('langue') as Lang | null, type = q.get('type') as Shelf | null;
  return <><div className="sea low" /><Head title={lang ? `À regarder en ${lang}` : 'À regarder dans NAMI'} /><Listing fixed={{ playable: true, lang: lang ?? undefined, kind: type ?? undefined }} /></>;
}
type Period = 'jour' | 'semaine' | 'mois' | 'notes';
const DAYS = { jour: 1, semaine: 7, mois: 30 } as const;
export function Ranking() {
  const [kind, setKind] = useState<RankKind>('anime'), [period, setPeriod] = useState<Period>('jour'), [n, setN] = useState('10');
  const r = useAsync(async (): Promise<{ l: Title[]; days: number }> => {
    const free = await freeTitles(), mark = (l: Title[]) => markFree(free, l);
    if (period === 'notes') {
      if (kind !== 'anime' && !tmdb.hasTmdb()) return { l: kind === 'serie' ? await browse({ kind, sort: 'notes' }).then(async a => [...a, ...await browse({ kind, sort: 'notes', page: 2 }), ...await browse({ kind, sort: 'notes', page: 3 }), ...await browse({ kind, sort: 'notes', page: 4 }), ...await browse({ kind, sort: 'notes', page: 5 })]) : [], days: 0 };
      const pages = await Promise.all([1, 2, 3, 4, 5].map(page => browse({ kind, sort: 'notes', page })));
      return { l: [...new Map(pages.flat().filter(t => t.rating).map(t => [t.id, t])).values()].sort((a, b) => b.rating! - a.rating!), days: 0 };
    }
    if (tmdb.hasTmdb() && kind !== 'anime' && period !== 'mois') return { l: mark((await tmdb.trending(kind, period === 'jour' ? 'day' : 'week')).filter(t => t.kind === kind)), days: 0 };
    const x = ranked(await rankings(), kind, DAYS[period]);
    if (!x.titles.length && kind === 'anime') return { l: await home().then(h => mark(h.trend)), days: 1 };
    return { l: mark(x.titles), days: x.days };
  }, [kind, period]);
  const max = r.data?.l.length ?? 0;
  return <><div className="sea low" /><h1 className="big">Classement</h1>
    <Chips label="Type" items={[['anime', 'Animés'], ['film', 'Films'], ['serie', 'Séries']] as const} value={kind} onChange={setKind} />
    <Chips label="Période" items={[['jour', 'Aujourd’hui'], ['semaine', 'Semaine'], ['mois', 'Mois'], ['notes', 'Meilleures notes']] as const} value={period} onChange={setPeriod} />
    <Chips label="Nombre de titres" items={[['10', 'Top 10'], ['50', 'Top 50'], ['100', 'Top 100']] as const} value={n as '10'} onChange={setN} />
    <div className="section">
      {r.error ? <Problem text={r.error} retry={r.retry} /> : !r.data ? <Skeleton n={9} /> : max ? <Grid items={r.data.l.slice(0, +n)} ranked /> : <Problem text="Les notes des films viennent de TMDB : ajoute ta clé gratuite dans Profil pour les voir." />}
      {r.data && max > 0 && <p className="fine">{[+n > max && `Seulement ${max} titres sont classés ici.`, r.data.days > 0 && (period === 'semaine' || period === 'mois') && r.data.days < DAYS[period] && `Basé sur ${r.data.days} jour${r.data.days > 1 ? 's' : ''} de relevés ; il se précise chaque jour.`,
        period !== 'notes' && (kind === 'anime' ? 'D’après l’activité sur AniList.' : tmdb.hasTmdb() && period !== 'mois' ? 'D’après TMDB.' : 'D’après les pages les plus consultées de Wikipédia en français.')].filter(Boolean).join(' ')}</p>}
    </div></>;
}
