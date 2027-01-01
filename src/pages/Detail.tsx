import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { details, episodes, similar } from '../api/catalog';
import { langsOf } from '../api/free';
import { Icon } from '../components/Icon';
import { Art, Badge, Chips, Grid, Head, Problem, Section, toast } from '../components/ui';
import { download, downloadId, useJobs } from '../lib/downloads';
import { useAsync } from '../lib/hooks';
import { active, epKey, getState, setSettings, toggle, useStore } from '../lib/store';
import { frDate, kindLabel, langLabel, mb } from '../lib/text';
import { pickVariant } from '../player/logic';
import type { Details, Episode, FreeTitle, Lang, Provider } from '../types';

export function Detail() {
  const { id = '' } = useParams(), key = useStore(s => s.settings.tmdbKey), r = useAsync(() => details(id), [id, key]);
  if (r.error) return <><Head title="" /><Problem text={r.error} retry={r.retry} /></>;
  if (!r.data) return <><div className="cover skel" /><Head title="" /></>;
  return <Sheet key={r.data.id} d={r.data} />;
}
function Sheet({ d }: { d: Details }) {
  const fav = useStore(s => !!s.fav[d.id] && !s.fav[d.id].off), later = useStore(s => !!s.later[d.id] && !s.later[d.id].off);
  const [trailer, setTrailer] = useState(false), [all, setAll] = useState(false);
  const more = useAsync(() => similar(d), [d.id]), f = d.freeTitle;
  return <article className="detail">
    <div className={`cover ${d.backdrop ? '' : 'soft'}`}><Art src={d.backdrop ?? d.poster} alt="" /></div>
    <Head title="" />
    <div className="intro">
      <Art src={d.poster} alt={`Affiche de ${d.title}`} className="tall" />
      <div><Badge free={d.free} /><h1>{d.title}</h1>{d.original && d.original !== d.title && <p className="sub">{d.original}</p>}
        <p className="facts">{[kindLabel[d.kind], d.year, d.runtime ? `${d.runtime} min` : '', d.episodes && d.kind !== 'film' ? `${d.episodes} épisodes` : ''].filter(Boolean).join(' · ')}</p>
        {d.rating ? <p className="star"><Icon n="star" size={18} fill /> {d.rating.toFixed(1).replace('.', ',')} / 10</p> : null}</div>
    </div>
    {f ? <PlayButton f={f} /> : <Where d={d} />}
    <div className="actions">
      <button aria-pressed={fav} onClick={() => toggle('fav', d)}><Icon n="heart" fill={fav} />Favori</button>
      <button aria-pressed={later} onClick={() => toggle('later', d)}><Icon n={later ? 'check' : 'plus'} />Plus tard</button>
      {d.trailer && <button aria-pressed={trailer} onClick={() => setTrailer(!trailer)}><Icon n="play" />Bande-annonce</button>}
    </div>
    {trailer && d.trailer && <div className="stage"><iframe title={`Bande-annonce de ${d.title}`} src={`https://www.youtube-nocookie.com/embed/${d.trailer}?playsinline=1&hl=fr&cc_lang_pref=fr`} allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /></div>}
    <div className="text">
      {d.overview ? <><p className={all ? '' : 'clamp'} lang={d.overviewLang}>{d.overview}</p>{d.overview.length > 230 && <button className="link" onClick={() => setAll(!all)}>{all ? 'Réduire' : 'Lire la suite'}</button>}
        {d.overviewLang === 'en' && <p className="fine">Résumé disponible en anglais seulement.{!getState().settings.tmdbKey && ' Avec une clé TMDB, NAMI affiche la version française quand elle existe.'}</p>}</> : <p className="fine">Aucun résumé disponible.</p>}
      <div className="cloud">{d.genres.map(g => <Link key={g} to={`/categories/${encodeURIComponent(g)}`}>{g}</Link>)}</div>
      <dl>{d.date && <><dt>Sortie</dt><dd>{frDate(d.date)}</dd></>}{f?.credit && <><dt>Crédit</dt><dd>{f.credit}</dd></>}{f && <><dt>Langues</dt><dd>{langsOf(f).map(l => langLabel[l]).join(', ')}</dd></>}{d.cast?.length ? <><dt>Avec</dt><dd>{d.cast.join(', ')}</dd></> : null}</dl>
    </div>
    {f ? <FreeEpisodes f={f} /> : d.kind !== 'film' && !!d.seasonsInfo?.length && <CatalogEpisodes d={d} />}
    {f && d.providers && (d.providers.free.length > 0 || d.providers.paid.length > 0) && <Where d={d} />}
    {!!more.data?.length && <Section title="Dans le même esprit"><Grid items={more.data} /></Section>}
  </article>;
}
function PlayButton({ f }: { f: FreeTitle }) {
  const progress = useStore(s => s.progress), last = active(progress).find(p => p.t.id === f.id), first = f.seasons[0].episodes[0];
  const to = last ?? { s: f.seasons[0].n, e: first.n };
  return <Link className="btn main" to={`/lecture/${f.id}/${to.s}/${to.e}`}><Icon n="play" fill />{last && !last.done ? `Reprendre${f.kind === 'film' ? '' : ` l’épisode ${last.e}`}` : 'Regarder gratuitement'}</Link>;
}
function Where({ d }: { d: Details }) {
  const p = d.providers, row = (x: Provider[], free: boolean) => <ul className="provs">{x.map(v => {
    const url = v.url ?? p?.link, inner = <>{v.logo ? <img src={v.logo} alt="" loading="lazy" /> : null}<span>{v.name}</span>{url && <Icon n="ext" size={18} />}</>;
    return <li key={v.name} className={free ? 'free' : ''}>{url ? <a href={url} target="_blank" rel="noreferrer">{inner}</a> : <span>{inner}</span>}</li>;
  })}</ul>;
  return <div className="where">
    {!d.freeTitle && !p?.free.length && <p className="onlysheet"><b>Fiche seulement.</b> Aucune version gratuite et autorisée n’est connue{p?.verifiedCanada ? ' au Canada' : ''} pour ce titre.</p>}
    {!!p?.free.length && <><h2>Gratuit au Canada, chez le diffuseur</h2>{row(p.free, true)}</>}
    {!!p?.paid.length && <><h2>{p.verifiedCanada ? 'Abonnement, location ou achat au Canada' : 'Plateformes officielles'}</h2>{row(p.paid, false)}{!p.verifiedCanada && <p className="fine">La disponibilité au Canada n’est pas précisée par la source.</p>}</>}
    {p?.link && <p className="fine">Disponibilités : JustWatch, par TMDB.</p>}
  </div>;
}
function FreeEpisodes({ f }: { f: FreeTitle }) {
  const [s, setS] = useState(String(f.seasons[0].n)), season = f.seasons.find(x => String(x.n) === s)!, lang = useStore(x => x.settings.lang), langs = langsOf(f);
  return <Section title={f.kind === 'film' && season.episodes.length === 1 ? 'Versions' : 'Épisodes'}>
    {f.seasons.length > 1 && <Chips label="Saison" items={f.seasons.map(x => [String(x.n), x.name] as const)} value={s} onChange={setS} />}
    {langs.length > 1 && <Chips<Lang> label="Langue préférée" items={langs.map(l => [l, langLabel[l]] as const)} value={lang} onChange={l => setSettings({ lang: l })} />}
    <ol className="eps">{season.episodes.map(e => <Row key={e.n} f={f} s={season.n} e={e} />)}</ol>
  </Section>;
}
function Row({ f, s, e }: { f: FreeTitle; s: number; e: Episode }) {
  const p = useStore(x => x.progress[epKey(f.id, s, e.n)]), id = downloadId(f.id, s, e.n), busy = useJobs().some(j => j.id === id && !j.error);
  const src = e.sources.find(x => x.downloadable && x.variants?.length), v = src && pickVariant(src.variants!, 480);
  const langs = [...new Set(e.sources.map(x => langLabel[x.lang]))];
  return <li><Link to={`/lecture/${f.id}/${s}/${e.n}`}>
    <span className="n">{p?.done && !p.off ? <Icon n="check" size={18} /> : f.kind === 'film' && !e.title ? <Icon n="play" size={18} /> : e.n}</span>
    <span className="t"><b>{e.title || f.title}</b><small>{[e.duration ? `${Math.max(1, Math.round(e.duration / 60))} min` : '', langs.join(', '), `${e.sources.length} source${e.sources.length > 1 ? 's' : ''}`].filter(Boolean).join(' · ')}</small>{p && !p.done && p.dur > 0 && <i style={{ width: `${p.pos / p.dur * 100}%` }} />}</span></Link>
    {v && <button className="round" disabled={busy} aria-label={`Télécharger ${e.title || f.title}`} onClick={() => {
      download(v.url, { id, title: f.kind === 'film' && f.seasons[0].episodes.length === 1 ? f.title : `${f.title} – ${e.title || `Épisode ${e.n}`}`, poster: f.poster, titleId: f.id, s, e: e.n });
      toast(`Téléchargement lancé${v.size ? ` (${mb(v.size)})` : ''}. Garde NAMI ouverte.`);
    }}><Icon n={busy ? 'clock' : 'down'} /></button>}
  </li>;
}
function CatalogEpisodes({ d }: { d: Details }) {
  const info = d.seasonsInfo!, [s, setS] = useState(String(info[0].n)), r = useAsync(() => episodes(d.id, +s), [d.id, s]);
  return <Section title="Guide des épisodes">
    {info.length > 1 && <Chips label="Saison" items={info.map(x => [String(x.n), x.name] as const)} value={s} onChange={setS} />}
    {r.error ? <Problem text={r.error} retry={r.retry} /> : r.data && !r.data.length ? <p className="fine">Liste des épisodes non publiée.</p>
      : <ol className="eps guide">{r.data?.map(e => <li key={e.n}><span className="n">{e.n}</span><span className="t"><b>{e.title}</b><small>{frDate(e.date)}</small></span></li>)}</ol>}
  </Section>;
}
