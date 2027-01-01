import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { FilterPanel } from '../components/Listing';
import { Art, Badge, Grid, Problem, Skeleton } from '../components/ui';
import { accepts, instant, parse, search, type Filters } from '../metadata/catalog';
import { ranked, rankings } from '../metadata/local';
import { GENRES, THEMES } from '../lib/genres';
import { useAsync, useDebounced } from '../lib/hooks';
import { kindLabel, norm } from '../lib/text';
import { setState, useStore } from '../lib/store';

const remember = (x: string) => setState(s => ({ recent: [x, ...s.recent.filter(y => norm(y) !== norm(x))].slice(0, 10) }));
export function Search() {
  const [p, setP] = useSearchParams(), sent = p.get('q') ?? '', [text, setText] = useState(sent), [open, setOpen] = useState(false), [f, setF] = useState<Filters>({ sort: 'populaires' });
  const input = useRef<HTMLInputElement>(null), go = useNavigate(), recent = useStore(s => s.recent), now = text.trim(), q = useDebounced(now, 380), ok = now.length > 1;
  // Les catalogues de l'appareil répondent tout de suite ; les services en ligne complètent.
  const fast = useAsync(() => ok ? instant(now) : Promise.resolve([]), [now]), full = useAsync(async () => q.length < 2 ? undefined : { q, l: await search(q) }, [q]);
  const popular = useAsync(async () => { const r = await rankings(); return (['anime', 'film', 'serie'] as const).flatMap(k => ranked(r, k, 7).titles.filter(t => t.title.length < 30).slice(0, 4)); }, []);
  useEffect(() => { if (!sent) input.current?.focus(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (sent) setText(sent); }, [sent]);
  const submit = (v: string) => { const x = v.trim(); if (!x) return; setText(x); setP({ q: x }, { replace: true }); input.current?.blur(); remember(x); };
  const ready = full.data?.q === now, raw = (ready ? full.data!.l : fast.data) ?? [], count = Object.entries(f).filter(([k, v]) => k !== 'sort' && v !== undefined).length, list = useMemo(() => count ? raw.filter(x => accepts({ ...f, quality: f.quality }, x.t) && (!f.playable || x.t.free)) : raw, [raw, f, count]);
  const whole = !!sent && sent === now, hint = ok ? parse(now) : undefined, genres = ok ? [...GENRES.filter(g => norm(g.name).startsWith(norm(now))).map(g => ({ to: g.name, name: g.name })), ...THEMES.filter(t => norm(t.name).includes(norm(now))).map(t => ({ to: t.slug, name: t.name }))] : [], why = new Map(list.map(x => [x.t.id, x.why]));
  return <><div className="sea low" />
    <form className="top" role="search" onSubmit={e => { e.preventDefault(); submit(text); }}>
      <button type="button" className="round" aria-label="Retour" onClick={() => go(-1)}><Icon n="back" /></button>
      <label className="searchbar"><input ref={input} type="search" enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false} value={text} aria-label="Rechercher" placeholder="Titre, personnage, acteur, année…" onChange={e => setText(e.target.value)} />
        {text ? <button type="button" aria-label="Effacer" onClick={() => { setText(''); setP({}, { replace: true }); input.current?.focus(); }}><Icon n="close" size={20} /></button> : <Icon n="search" />}</label>
      <button type="button" className={`round ${count ? 'lit' : ''}`} aria-label="Filtres" aria-expanded={open} onClick={() => setOpen(!open)}><Icon n="filter" /></button>
    </form>
    {open && <div className="section flat"><FilterPanel f={f} hide={['sort']} set={x => setF(o => ({ ...o, ...x }))} /></div>}
    {!ok ? <>
      {recent.length > 0 && <section className="section"><header><h2>Recherches récentes</h2><button onClick={() => setState(() => ({ recent: [] }))}>Effacer</button></header>
        <div className="cloud">{recent.map(x => <button key={x} onClick={() => submit(x)}>{x}</button>)}</div></section>}
      {!!popular.data?.length && <section className="section"><header><h2>Populaires en ce moment</h2></header><div className="cloud">{popular.data.map(t => <button key={t.id} onClick={() => submit(t.title)}>{t.title}</button>)}</div></section>}
      <section className="section"><header><h2>Explorer</h2></header><div className="cloud">{GENRES.slice(0, 12).map(g => <Link key={g.name} to={`/categories/${encodeURIComponent(g.name)}`}>{g.name}</Link>)}</div></section>
    </> : <section className="section flat">
      {genres.slice(0, 3).map(g => <Link className="suggest" key={g.to} to={`/categories/${encodeURIComponent(g.to)}`}><Icon n="grid" /><span><b>{g.name}</b><small>Catégorie</small></span></Link>)}
      {list.length > 0 ? whole ? <Grid items={list.map(x => x.t)} subs={t => why.get(t.id)} />
        : list.slice(0, 12).map(({ t, why }) => <Link className="suggest" key={t.id} to={`/titre/${t.id}`} onClick={() => remember(t.title)}>
          <Art src={t.poster} alt={t.title} logo={t.logo} /><span><b>{t.title}</b><small>{why ?? [kindLabel[t.kind], t.year, ...t.genres.slice(0, 2)].filter(Boolean).join(' · ')}</small></span><Badge t={t} /></Link>)
        : !ready && !full.error ? <Skeleton /> : full.error ? <Problem text={full.error} retry={full.retry} /> : !genres.length && <Problem text={count ? 'Aucun résultat avec ces filtres.' : `Aucun résultat pour « ${now} ». Essaie le titre original${hint?.year ? ' ou retire l’année' : ''}.`} />}
      {!ready && list.length > 0 && !full.error && <p className="fine wait" role="status">Recherche dans tous les catalogues…</p>}
      {!whole && list.length > 0 && <button className="btn ghost more" onClick={() => submit(text)}>Voir tous les résultats</button>}
    </section>}</>;
}
