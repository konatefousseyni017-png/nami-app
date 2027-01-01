import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { search } from '../api/catalog';
import { Icon } from '../components/Icon';
import { Art, Badge, Grid, Problem, Skeleton } from '../components/ui';
import { GENRES } from '../lib/genres';
import { useAsync, useDebounced } from '../lib/hooks';
import { kindLabel, norm } from '../lib/text';
import { setState, useStore } from '../lib/store';

export function Search() {
  const [p, setP] = useSearchParams(), sent = p.get('q') ?? '', [text, setText] = useState(sent);
  const input = useRef<HTMLInputElement>(null), go = useNavigate(), recent = useStore(s => s.recent);
  const q = useDebounced(text.trim(), 350);
  const r = useAsync(() => q.length < 2 ? Promise.resolve([]) : search(q), [q]);
  useEffect(() => { if (!sent) input.current?.focus(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const submit = (v: string) => {
    const x = v.trim();
    if (!x) return;
    setText(x); setP({ q: x }, { replace: true }); input.current?.blur();
    setState(s => ({ recent: [x, ...s.recent.filter(y => norm(y) !== norm(x))].slice(0, 8) }));
  };
  const full = sent && sent === text.trim();
  const genres = q.length > 1 ? GENRES.filter(g => norm(g.name).startsWith(norm(q))) : [];
  return <><div className="sea low" />
    <form className="top" role="search" onSubmit={e => { e.preventDefault(); submit(text); }}>
      <button type="button" className="round" aria-label="Retour" onClick={() => go(-1)}><Icon n="back" /></button>
      <label className="searchbar"><input ref={input} type="search" enterKeyHint="search" autoComplete="off" autoCorrect="off" value={text} aria-label="Rechercher" placeholder="Titre, réalisateur, genre…" onChange={e => setText(e.target.value)} />
        {text ? <button type="button" aria-label="Effacer" onClick={() => { setText(''); setP({}, { replace: true }); input.current?.focus(); }}><Icon n="close" size={20} /></button> : <Icon n="search" size={22} />}</label>
    </form>
    {q.length < 2 ? <>
      {recent.length > 0 && <section className="section"><header><h2>Recherches récentes</h2><button onClick={() => setState(() => ({ recent: [] }))}>Effacer</button></header>
        <div className="cloud">{recent.map(x => <button key={x} onClick={() => submit(x)}>{x}</button>)}</div></section>}
      <section className="section"><header><h2>Explorer</h2></header><div className="cloud">{GENRES.slice(0, 12).map(g => <Link key={g.name} to={`/categories/${encodeURIComponent(g.name)}`}>{g.name}</Link>)}</div></section>
    </> : <section className="section">
      {genres.map(g => <Link className="suggest" key={g.name} to={`/categories/${encodeURIComponent(g.name)}`}><Icon n="grid" /><span><b>{g.name}</b><small>Catégorie</small></span></Link>)}
      {r.error ? <Problem text={r.error} retry={r.retry} /> : r.loading || q !== text.trim() && !r.data ? <Skeleton /> : !r.data?.length ? !genres.length && <Problem text={`Aucun résultat pour « ${q} ». Essaie le titre original.`} />
        : full ? <Grid items={r.data} />
        : r.data.slice(0, 10).map(t => <Link className="suggest" key={t.id} to={`/titre/${t.id}`} onClick={() => setState(s => ({ recent: [t.title, ...s.recent.filter(y => y !== t.title)].slice(0, 8) }))}>
          <Art src={t.poster} alt="" /><span><b>{t.title}</b><small>{[kindLabel[t.kind], t.year, ...t.genres.slice(0, 2)].filter(Boolean).join(' · ')}</small></span><Badge free={t.free} /></Link>)}
      {!full && !!r.data?.length && <button className="btn ghost more" onClick={() => submit(text)}>Voir tous les résultats</button>}
    </section>}</>;
}
