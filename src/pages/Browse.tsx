import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { browse, dedupe } from '../api/catalog';
import type { Sort } from '../api/tmdb';
import { Chips, Grid, Head, Problem, Skeleton } from '../components/ui';
import { GENRES } from '../lib/genres';
import { message } from '../lib/hooks';
import { useStore } from '../lib/store';
import type { Kind, Title } from '../types';

type K = Kind | 'tout';
const KINDS = [['tout', 'Tout'], ['anime', 'Animés'], ['film', 'Films'], ['serie', 'Séries']] as const;
const SORTS = [['populaires', 'Populaires'], ['notes', 'Mieux notés'], ['recents', 'Récents']] as const;

function Listing({ genre, ranked }: { genre?: string; ranked?: boolean }) {
  const [free, setFree] = useState(false), [kind, setKind] = useState<K>('tout'), [sort, setSort] = useState<Sort>('populaires'), [page, setPage] = useState(1), [turn, setTurn] = useState(0);
  const [s, set] = useState<{ items: Title[]; loading: boolean; error?: string; end?: boolean }>({ items: [], loading: true });
  const key = useStore(x => x.settings.tmdbKey);
  useEffect(() => {
    let on = true;
    set(o => ({ items: page === 1 ? [] : o.items, loading: true }));
    browse({ kind: kind === 'tout' ? undefined : kind, sort, genre, page, free }).then(
      l => { if (on) set(o => ({ items: page === 1 ? l : dedupe([...o.items, ...l]), loading: false, end: l.length < 15 })); },
      e => { if (on) set(o => ({ items: o.items, loading: false, error: message(e) })); });
    return () => { on = false; };
  }, [kind, sort, genre, page, key, turn, free]);
  return <>
    <Chips label="Type" items={KINDS} value={kind} onChange={v => { setKind(v); setPage(1); }} />
    <Chips label="Classer par" items={ranked ? SORTS.slice(0, 2) : SORTS} value={sort} onChange={v => { setSort(v); setPage(1); }} />
    <Chips label="Disponibilité" items={[['tous', 'Tous les titres'], ['gratuit', 'Gratuits seulement']] as const} value={free ? 'gratuit' : 'tous'} onChange={v => { setFree(v === 'gratuit'); setPage(1); }} />
    <div className="section">
      {s.items.length > 0 && <Grid items={s.items} ranked={ranked} />}
      {s.loading && <Skeleton n={s.items.length ? 3 : 12} />}
      {s.error && <Problem text={s.error} retry={() => setTurn(t => t + 1)} />}
      {!s.loading && !s.error && !s.items.length && <Problem text="Aucun titre ne correspond à ces filtres." />}
      {!s.loading && !s.error && !s.end && <button className="btn ghost more" onClick={() => setPage(p => p + 1)}>Afficher plus</button>}
      {!key && kind !== 'anime' && !s.loading && <div className="notice"><p>Sans clé TMDB, seuls les films et séries gratuits de NAMI sont classés ici.</p><Link className="btn ghost" to="/profil">Ajouter ma clé</Link></div>}
    </div>
  </>;
}
export function Categories() {
  const { genre } = useParams();
  if (genre) return <><div className="sea low" /><Head title={genre} /><Listing key={genre} genre={genre} /></>;
  return <><div className="sea low" /><h1 className="big">Catégories</h1>
    <div className="genres">{GENRES.map(g => <Link key={g.name} to={`/categories/${encodeURIComponent(g.name)}`} style={{ '--h': g.hue } as React.CSSProperties}>{g.name}</Link>)}</div></>;
}
export const Ranking = () => <><div className="sea low" /><h1 className="big">Classement</h1><Listing ranked /></>;
