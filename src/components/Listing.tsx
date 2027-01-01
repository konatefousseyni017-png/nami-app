import { useEffect, useMemo, useState } from 'react';
import { browse, dedupe, onlyPlayable, type Filters, type Shelf } from '../metadata/catalog';
import type { Sort } from '../metadata/tmdb';
import { GENRES } from '../lib/genres';
import { message } from '../lib/hooks';
import { useStore } from '../lib/store';
import { langLabel } from '../lib/text';
import type { Lang, Title } from '../types';
import { Icon } from './Icon';
import { Chips, Grid, Problem, Skeleton, Switch, useNear } from './ui';

const KINDS: [Shelf | 'tout', string][] = [['tout', 'Tout'], ['anime', 'Animés'], ['film', 'Films'], ['serie', 'Séries'], ['drama', 'Dramas'], ['dessin', 'Dessins animés'], ['doc', 'Documentaires']];
const SORTS: [Sort, string][] = [['populaires', 'Populaires'], ['tendances', 'Tendances'], ['recents', 'Récents'], ['notes', 'Mieux notés']];
const now = new Date().getFullYear();
const YEARS: [string, string][] = [['', 'Toutes'], [`${now - 1}-${now}`, `${now - 1}–${now}`], ['2020-2029', 'Années 2020'], ['2010-2019', '2010'], ['2000-2009', '2000'], ['1990-1999', '1990'], ['1950-1989', '1950–1989'], ['1890-1949', 'Avant 1950']];

export function FilterPanel({ f, set, hide = [] }: { f: Filters; set: (p: Partial<Filters>) => void; hide?: ('kind' | 'genre' | 'sort')[] }) {
  return <div className="filters panel">
    <Switch on={onlyPlayable(f)} set={v => set(v ? { playable: true } : { playable: undefined, lang: undefined, quality: undefined })} title="À regarder dans NAMI seulement" text="Masque les fiches sans vidéo" />
    {!hide.includes('kind') && <><p className="lab">Type</p><Chips label="Type" items={KINDS} value={f.kind ?? 'tout'} onChange={v => set({ kind: v === 'tout' ? undefined : v })} /></>}
    {!hide.includes('sort') && <><p className="lab">Classer par</p><Chips label="Classer par" items={SORTS} value={f.sort} onChange={sort => set({ sort })} /></>}
    {!hide.includes('genre') && <><p className="lab">Genre</p><Chips label="Genre" items={[['', 'Tous'], ...GENRES.map(g => [g.name, g.name] as const)]} value={f.genre ?? ''} onChange={v => set({ genre: v || undefined })} /></>}
    <p className="lab">Année</p><Chips label="Année" items={YEARS} value={f.from ? `${f.from}-${f.to}` : ''} onChange={v => { const [a, b] = v.split('-').map(Number); set({ from: a || undefined, to: b || undefined }); }} />
    <p className="lab">Note minimale</p><Chips label="Note minimale" items={[['', 'Toutes'], ['6', '6'], ['7', '7'], ['8', '8'], ['9', '9']]} value={String(f.min ?? '')} onChange={v => set({ min: +v || undefined })} />
    <p className="lab">Langue de la vidéo</p><Chips<Lang | ''> label="Langue de la vidéo" items={[['', 'Toutes'], ...(['VF', 'VOSTFR', 'VO', 'VA', 'MUET'] as const).map(l => [l, langLabel[l]] as const)]} value={f.lang ?? ''} onChange={v => set({ lang: v || undefined })} />
    <p className="lab">Qualité de la vidéo</p><Chips label="Qualité de la vidéo" items={[['', 'Toutes'], ['480', '480p et plus'], ['720', '720p et plus'], ['1080', '1080p et plus'], ['2160', '4K']]} value={String(f.quality ?? '')} onChange={v => set({ quality: +v || undefined })} />
    <p className="fine">La langue et la qualité ne sont connues que pour les vidéos lisibles dans NAMI. L’ONF règle la qualité dans son lecteur et ne l’annonce pas.</p>
  </div>;
}
/** Liste sans fin, avec filtres. `fixed` fige ce que la page impose déjà. */
export function Listing({ fixed = {}, hide, sort = 'populaires' }: { fixed?: Partial<Filters>; hide?: ('kind' | 'genre' | 'sort')[]; sort?: Sort }) {
  const [own, setOwn] = useState<Partial<Filters>>({}), [open, setOpen] = useState(false), [page, setPage] = useState(1), [turn, setTurn] = useState(0);
  const [s, set] = useState<{ items: Title[]; loading: boolean; error?: string; end?: boolean }>({ items: [], loading: true }), key = useStore(x => x.settings.tmdbKey);
  const id = JSON.stringify({ ...fixed, ...own }), f = useMemo<Filters>(() => ({ sort, ...JSON.parse(id) }), [id, sort]), count = Object.values(own).filter(v => v !== undefined).length;
  useEffect(() => {
    let on = true;
    set(o => ({ items: page === 1 ? [] : o.items, loading: true }));
    browse({ ...f, page }).then(
      l => { if (on) set(o => { const all = page === 1 ? l : dedupe([...o.items, ...l]); return { items: all, loading: false, end: l.length < 8 || all.length === o.items.length }; }); },
      e => { if (on) set(o => ({ items: o.items, loading: false, error: message(e) })); });
    return () => { on = false; };
  }, [f, page, key, turn]);
  const more = !s.loading && !s.error && !s.end, foot = useNear<HTMLDivElement>(() => setPage(p => p + 1), more);
  return <>
    <div className="section first"><button className="btn ghost wideb" aria-expanded={open} onClick={() => setOpen(!open)}><Icon n="filter" size={20} />Filtres{count ? ` (${count})` : ''}</button>
      {open && <FilterPanel f={f} hide={hide} set={p => { setOwn(o => ({ ...o, ...p })); setPage(1); }} />}</div>
    <div className="section">
      {s.items.length > 0 && <Grid items={s.items} />}
      {s.loading && <Skeleton n={s.items.length ? 3 : 12} />}
      {s.error && <Problem text={s.error} retry={() => setTurn(t => t + 1)} />}
      {!s.loading && !s.error && !s.items.length && <Problem text="Aucun titre ne correspond à ces filtres." />}
      {more && <div ref={foot} className="foot" />}
    </div>
  </>;
}
