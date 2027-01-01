import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Hero } from '../components/Hero';
import { Icon } from '../components/Icon';
import { Listing } from '../components/Listing';
import { Art, Grid, Poster, Problem, Rail, Section, Skeleton, useNear } from '../components/ui';
import { airing } from '../metadata/anime';
import { interleave, rows, type Filters, type Shelf } from '../metadata/catalog';
import { useAsync } from '../lib/hooks';
import { inspiration, knownIds, recommend } from '../lib/recommend';
import { active, latestByTitle, useStore } from '../lib/store';
import type { Title } from '../types';

type Tab = 'accueil' | Shelf | 'nouveautes' | 'tendances';
const TABS: [Tab, string][] = [['accueil', 'Recommandations'], ['anime', 'Animés'], ['film', 'Films'], ['serie', 'Séries'], ['drama', 'Dramas'], ['nouveautes', 'Nouveautés'], ['tendances', 'Tendances'], ['dessin', 'Dessins animés'], ['doc', 'Documentaires']];

export function Home() {
  const [q, setQ] = useSearchParams(), tab = (TABS.find(t => t[0] === q.get('onglet')) ?? TABS[0])[0], bar = useRef<HTMLDivElement>(null);
  useEffect(() => { bar.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ inline: 'center', block: 'nearest' }); }, [tab]);
  return <>
    <div className="sea" />
    <header className="top">
      <Link to="/recherche" className="searchbar"><span>Rechercher</span><Icon n="search" /></Link>
      <Link to="/historique" className="round" aria-label="Historique"><Icon n="clock" size={28} /></Link>
      <Link to="/telechargements" className="round" aria-label="Téléchargements"><Icon n="down" size={28} /></Link>
    </header>
    <div className="tabs" role="tablist" ref={bar}>{TABS.map(([v, n]) => <button key={v} role="tab" aria-selected={v === tab} onClick={() => setQ(v === 'accueil' ? {} : { onglet: v }, { replace: true })}>{n}</button>)}</div>
    {tab === 'accueil' ? <ForYou /> : <Shelfs key={tab} tab={tab} />}
  </>;
}
const wide = (l: Title[], n = 7) => l.filter(t => t.backdrop || (t.poster && !t.logo)).slice(0, n);
function Banner({ load }: { load: () => Promise<Title[]> }) {
  const r = useAsync(load, []), items = useMemo(() => wide(r.data ?? []), [r.data]);
  return r.loading ? <div className="hero skel" /> : items.length ? <Hero items={items} /> : null;
}
/** Une rangée ne se charge qu'à l'approche de l'écran ; vide, elle disparaît. */
function Row({ title, load, deps = [], grid, ranked, action, corner }: { title: string; load: () => Promise<Title[]>; deps?: unknown[]; grid?: number; ranked?: boolean; action?: React.ReactNode; corner?: (t: Title) => string | undefined }) {
  const [go, set] = useState(false), ref = useNear<HTMLDivElement>(() => set(true), !go), r = useAsync(() => go ? load() : Promise.resolve(undefined), [go, ...deps]), l = r.data;
  if (l && !l.length) return null;
  return <div ref={ref}><Section title={title} action={action}>{r.error ? <Problem text="Cette rangée n’a pas pu être chargée." retry={r.retry} /> : !l ? <Skeleton n={grid ?? 4} rail={!grid} />
    : grid ? <Grid items={l.slice(0, grid)} /> : <Rail>{l.slice(0, 18).map((t, i) => <Poster key={t.id} t={t} rank={ranked ? i + 1 : undefined} corner={corner?.(t)} />)}</Rail>}</Section></div>;
}
function ForYou() {
  const fav = useStore(s => s.fav), list = useStore(s => s.list), later = useStore(s => s.later), progress = useStore(s => s.progress), tastes = useStore(s => s.settings.tastes), key = useStore(s => s.settings.tmdbKey);
  const mine = { fav, list, later, progress }, like = inspiration(mine), resume = latestByTitle(progress).filter(p => !p.done).slice(0, 12), my = active(list).map(x => x.t);
  return <>
    <Banner load={async () => { const [a, b] = await Promise.all([rows.trends().catch(() => []), rows.playable()]); return interleave([wide(b.filter(t => t.backdrop), 4), wide(a.filter(t => t.backdrop), 4)]); }} />
    {resume.length > 0 && <Section title="Reprendre" action={<Link to="/historique">Tout voir</Link>}>
      <div className="resume">{resume.map(p => <Link key={p.t.id} to={`/lecture/${p.t.id}/${p.s}/${p.e}`}>
        <span className="wide"><Art src={p.t.backdrop ?? p.t.poster} alt={p.t.title} /><b><Icon n="play" size={22} fill /></b><i style={{ width: `${Math.min(100, p.pos / (p.dur || 1) * 100)}%` }} /></span>
        <span className="name">{p.t.title}</span><span className="sub">{p.ep}</span></Link>)}</div>
    </Section>}
    <Row title="Tendances du moment" grid={6} deps={[key]} load={rows.trends} action={<Link to="/?onglet=tendances">Tout voir</Link>} />
    <Row title="À regarder maintenant" grid={6} load={() => rows.playable()} action={<Link to="/regarder">Tout voir</Link>} />
    <Row title="Recommandé pour toi" grid={6} deps={[fav, list, later, progress, tastes]} load={async () => {
      const known = knownIds(mine), ids = [...new Set([...active(fav).map(x => x.t.id).filter(i => i.startsWith('mal-')).map(i => +i.slice(4)), ...tastes])];
      const [a, b] = await Promise.all([rows.taste(ids).catch(() => []), Promise.all([rows.playable(), rows.popular('film'), rows.popular('serie')]).then(l => recommend(mine, l.flat()), () => [])]);
      return interleave([a.filter(t => !known.has(t.id)), b]).slice(0, 12);
    }} />
    <NewEpisodes />
    <Row title="Top 10 de la semaine" ranked load={rows.week} action={<Link to="/classement">Classement</Link>} />
    <Row title="Animés populaires" load={() => rows.anime('popular')} action={<Link to="/?onglet=anime">Tout voir</Link>} />
    <Row title="Films populaires" deps={[key]} load={() => rows.popular('film')} action={<Link to="/?onglet=film">Tout voir</Link>} />
    <Row title="Séries populaires" deps={[key]} load={() => rows.popular('serie')} action={<Link to="/?onglet=serie">Tout voir</Link>} />
    {like && <Row key={like.id} title={`Parce que tu as regardé ${like.title}`} load={() => rows.because(like)} />}
    <Row title="Disponibles en VF" load={() => rows.lang('VF')} action={<Link to="/regarder?langue=VF">Tout voir</Link>} />
    <Row title="Disponibles en VOSTFR" load={() => rows.lang('VOSTFR')} />
    <Row title="Derniers ajouts" load={rows.added} />
    <Row title="Meilleures notes" load={() => rows.anime('top')} />
    <Row title="Prochaines sorties" deps={[key]} load={rows.soon} action={<Link to="/calendrier">Calendrier</Link>} corner={t => t.lastEp ? undefined : ''} />
    {my.length > 0 && <Section title="Ma liste" action={<Link to="/bibliotheque?vue=list">Tout voir</Link>}><Rail>{my.slice(0, 18).map(t => <Poster key={t.id} t={t} />)}</Rail></Section>}
  </>;
}
function NewEpisodes() {
  const at = Math.floor(Date.now() / 1000), eps = useRef(new Map<string, number>());
  return <Row title="Nouveaux épisodes" action={<Link to="/calendrier">Calendrier</Link>} corner={t => `Ép. ${eps.current.get(t.id)}`} load={async () => {
    const l = await airing(Math.floor(at / 3600) * 3600 - 3 * 86400, Math.floor(at / 3600) * 3600 + 3600, true);
    for (const x of l) if (x.at <= Date.now() && !((eps.current.get(x.t.id) ?? 0) >= x.ep)) eps.current.set(x.t.id, x.ep);
    return [...new Map(l.filter(x => x.at <= Date.now()).map(x => [x.t.id, x.t])).values()].sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0)).slice(0, 18);
  }} />;
}
function Shelfs({ tab }: { tab: Exclude<Tab, 'accueil'> }) {
  const shelf = tab === 'nouveautes' || tab === 'tendances' ? undefined : tab, year = new Date().getFullYear();
  const fixed: Partial<Filters> = tab === 'nouveautes' ? { sort: 'recents', from: year - 1, to: year } : tab === 'tendances' ? { sort: 'tendances' } : { kind: shelf };
  return <>
    <Banner load={async () => {
      if (!shelf) return rows.trends();
      const [a, b] = await Promise.all([rows.playable(shelf), shelf === 'anime' ? rows.anime('trend').catch(() => []) : Promise.resolve([])]);
      return interleave([a.filter(t => t.backdrop), b.filter(t => t.backdrop)]);
    }} />
    {shelf && <Row title="À regarder maintenant" load={() => rows.playable(shelf)} action={<Link to={`/regarder?type=${shelf}`}>Tout voir</Link>} />}
    {shelf === 'anime' && <><Row title="De la saison" load={() => rows.anime('season')} /><Row title="Films d’animation japonais" load={() => rows.anime('movies')} /></>}
    <div className="section flat"><header><h2>{tab === 'nouveautes' ? 'Sorties récentes' : tab === 'tendances' ? 'Les plus suivis du moment' : 'Tout le catalogue'}</h2></header></div>
    <Listing fixed={fixed} hide={shelf ? ['kind'] : []} />
  </>;
}
