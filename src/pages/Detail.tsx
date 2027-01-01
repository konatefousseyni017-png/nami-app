import { useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { Art, Badge, Chips, Grid, Head, Problem, Rail, Section, toast } from '../components/ui';
import { family } from '../metadata/anime';
import { details, episodes, inFrench, similar } from '../metadata/catalog';
import { download, downloadable, downloadId, importVideo, useJobs, useVideos, withLocal } from '../lib/downloads';
import { useAsync } from '../lib/hooks';
import { active, choose, epKey, removeHistory, setSettings, toggle, toggleSeen, useStore, type ListName } from '../lib/store';
import { cap, dayName, frDate, guessFile, hour, kindLabel, langLabel, mb, note } from '../lib/text';
import { langsOf } from '../streaming/free';
import type { Details, Episode, EpisodeInfo, FreeTitle, Lang, Related, Title } from '../types';

export function Detail() {
  const { id = '' } = useParams(), key = useStore(s => s.settings.tmdbKey), r = useAsync(() => details(id), [id, key]);
  if (r.error) return <><Head title="" /><Problem text={r.error} retry={r.retry} /></>;
  if (!r.data) return <><div className="cover skel" /><Head title="" /></>;
  return <Sheet key={r.data.id} d={r.data} />;
}
function Sheet({ d: first }: { d: Details }) {
  const fr = useAsync(() => inFrench(first), [first]), d = fr.data ?? first, wait = fr.loading && first.overviewLang === 'en';
  const [all, setAll] = useState(false), videos = useVideos(), id = d.freeTitle?.id ?? d.id, f = useMemo(() => withLocal(d.freeTitle, id, videos ?? []), [d, id, videos]);
  const more = useAsync(() => similar(d), [d.id]), kin = useAsync(() => d.id.startsWith('mal-') ? family(d.id) : Promise.resolve([]), [d.id]);
  const started = useStore(s => active(s.progress).some(p => p.t.id === id)), q = f?.seasons.flatMap(s => s.episodes.flatMap(e => e.sources.flatMap(x => x.provider === 'local' ? [] : x.variants?.map(v => v.height) ?? []))) ?? [];
  const info: [string, React.ReactNode][] = [['Statut', d.status], ['Prochain épisode', d.next && `Épisode ${d.next.ep}, ${dayName(d.next.at)} à ${hour(d.next.at)}`], ['Sortie', frDate(d.date) || d.year], [d.kind === 'serie' ? 'Création' : 'Réalisation', d.director], ['Distribution', d.cast?.join(', ')], ['Épisodes', d.kind !== 'film' && d.episodes],
    ['Langues', f && langsOf(f).map(l => langLabel[l]).join(', ')], ['Qualités', q.length > 0 && [...new Set(q)].sort((a, b) => b - a).map(h => h === 2160 ? '4K' : `${h}p`).join(', ')], ['Crédit', d.freeTitle?.credit]];
  return <article className="detail">
    <div className={`cover ${d.backdrop ? '' : 'soft'}`}><Art src={d.backdrop ?? d.poster} alt="" /></div>
    <Head title="" />
    <div className="intro">
      <Art src={d.poster} alt={d.title} logo={d.logo} className="tall" />
      <div><Badge t={{ free: f?.free, langs: f ? langsOf(f) : undefined }} /><h1>{d.title}</h1>{d.original && d.original !== d.title && <p className="sub">{d.original}</p>}
        <p className="facts">{[kindLabel[d.kind], d.year, d.runtime ? `${d.runtime} min` : '', d.episodes && d.kind !== 'film' ? `${d.episodes} épisode${d.episodes > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ')}</p>
        {d.rating ? <p className="star"><Icon n="star" size={18} fill /> {note(d.rating)} / 10</p> : null}</div>
    </div>
    {f ? <PlayButton f={f} /> : <div className="off" role="note"><b>Indisponible en streaming</b><p>Aucune source autorisée ne permet de lire ce titre dans NAMI. Ajoute-le à tes alertes, ou regarde ici ton propre fichier vidéo.</p></div>}
    <Actions d={d} />
    <div className="text">
      {wait ? <div className="lines" role="status" aria-label="Chargement du résumé"><span className="skel line" /><span className="skel line" /><span className="skel line" /></div> : d.overview ? <><p className={all ? '' : 'clamp'} lang={d.overviewLang}>{d.overview}</p>{d.overview.length > 230 && <button className="link" onClick={() => setAll(!all)}>{all ? 'Réduire' : 'Lire la suite'}</button>}
        {d.overviewLang === 'en' && <p className="fine">Aucun résumé français trouvé : voici la version anglaise.</p>}</> : <p className="fine">Aucun résumé disponible.</p>}
      <div className="cloud">{d.genres.map(g => <Link key={g} to={`/categories/${encodeURIComponent(g)}`}>{g}</Link>)}</div>
      <dl>{info.filter(x => x[1]).map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>
    </div>
    <Episodes d={d} f={f} kin={kin.data ?? []} videos={videos} />
    {started && <div className="section flat"><button className="btn ghost" onClick={() => { if (confirm(`Remettre à zéro la progression de « ${d.title} » ?`)) { removeHistory(id); toast('Progression remise à zéro.'); } }}><Icon n="redo" size={20} />Réinitialiser la progression</button></div>}
    {!!kin.data?.length && <Section title="Ordre de visionnement"><p className="fine lead">Saisons, films et épisodes spéciaux par date de sortie. « Bonus » : facultatif.</p><Rail>{kin.data.map((k, i) => <Link key={k.id} to={`/titre/${k.id}`} replace className="poster" aria-current={k.id === d.id ? 'true' : undefined}>
      <span className="frame"><Art src={k.poster} alt={k.title} /><span className="order">{i + 1}</span>{!k.main && <span className="new dim">Bonus</span>}</span><span className="name">{k.title}</span><span className="sub">{[k.format, k.year ?? 'À venir'].join(' · ')}</span></Link>)}</Rail></Section>}
    {!!more.data?.length && <Section title="Suggestions similaires"><Grid items={more.data} /></Section>}
    <p className="fine credits">{d.id.startsWith('wiki-') || (d.overviewLang === 'fr' && /^(mal|tvm)-/.test(d.id)) ? 'Résumé : Wikipédia, CC BY-SA. ' : ''}{d.id.startsWith('tvm-') ? 'Fiche : TVmaze, CC BY-SA.' : d.id.startsWith('mal-') ? 'Fiche : AniList.' : d.id.startsWith('tmdb-') ? 'Fiche : TMDB.' : ''}</p>
  </article>;
}
const ACTIONS: [ListName, string, string, string, string][] = [['fav', 'heart', 'Favori', 'Ajouté aux favoris.', 'Retiré des favoris.'], ['list', 'plus', 'Ma liste', 'Ajouté à ta liste.', 'Retiré de ta liste.'], ['later', 'later', 'Plus tard', 'Gardé pour plus tard.', 'Retiré de « Plus tard ».'], ['follow', 'bell', 'Alertes', 'Tu seras prévenu à l’ouverture de NAMI.', 'Alertes coupées.']];
function Actions({ d }: { d: Details }) {
  const fav = useStore(s => s.fav), list = useStore(s => s.list), later = useStore(s => s.later), follow = useStore(s => s.follow), all = { fav, list, later, follow };
  return <div className="actions">{ACTIONS.map(([k, icon, name, yes, no]) => { const on = !!all[k][d.id] && !all[k][d.id].off; return <button key={k} aria-pressed={on} onClick={() => { toggle(k, { ...d, freeId: d.freeTitle?.id }); toast(on ? no : k === 'follow' ? 'Alertes activées pour ce titre.' : yes); }}><Icon n={k === 'list' && on ? 'check' : icon} fill={on && k !== 'list' && k !== 'later'} />{name}</button>; })}</div>;
}
function PlayButton({ f }: { f: FreeTitle }) {
  const last = useStore(s => s.progress), p = active(last).find(x => x.t.id === f.id && !x.hand);
  return <Link className="btn main" to={`/lecture/${f.id}/auto/auto`}><Icon n="play" fill />{p && !p.done ? `Reprendre${f.kind === 'film' ? '' : ` l’épisode ${p.e}`}` : 'Regarder'}</Link>;
}
const RANGE = 50;
/** Saisons, langues et épisodes : ceux qui se lisent ici, et le guide des autres. */
function Episodes({ d, f: own, kin, videos }: { d: Details; f?: FreeTitle; kin: Related[]; videos?: ReturnType<typeof useVideos> }) {
  // Chaque saison d'un animé a sa propre fiche : le sélecteur passe de l'une à l'autre sans quitter la page.
  const series = kin.filter(k => k.main && /^Série/.test(k.format) && (k.date ?? '9') <= new Date().toISOString().slice(0, 10)), byFile = series.length > 1;
  const [pick, setPick] = useState(d.id), other = byFile && pick !== d.id ? series.find(k => k.id === pick) : undefined;
  const t: Title = other ? { id: other.id, kind: 'anime', title: other.title, poster: other.poster, genres: d.genres, year: other.year } : d, f = useMemo(() => other ? withLocal(undefined, other.id, videos ?? []) : own, [other, own, videos]);
  const numbers = [...new Set([...(other ? [1] : d.seasonsInfo?.map(s => s.n) ?? []), ...(f?.seasons.map(s => s.n) ?? [])])].sort((a, b) => a - b), names = new Map([...(d.seasonsInfo ?? []).map(s => [s.n, s.name] as const), ...(f?.seasons ?? []).map(s => [s.n, s.name] as const)]);
  const [sn, setSn] = useState<number>(), s = sn !== undefined && numbers.includes(sn) ? sn : numbers[0] ?? 1, guide = d.kind !== 'film' && !d.id.startsWith('nami-') && !d.id.startsWith('wiki-') && (other || !!d.seasonsInfo?.length);
  const r = useAsync(() => guide ? episodes(t.id, s) : Promise.resolve([]), [t.id, s, guide]), langs = f ? langsOf(f) : [], lang = useStore(x => x.choice[f?.id ?? '']?.lang ?? x.settings.lang), progress = useStore(x => x.progress), [from, setFrom] = useState('0');
  const rows = useMemo(() => { const m = new Map<number, { n: number; i?: EpisodeInfo; e?: Episode }>(r.data?.map(i => [i.n, { n: i.n, i }])); for (const e of f?.seasons.find(x => x.n === s)?.episodes ?? []) m.set(e.n, { ...m.get(e.n), n: e.n, e }); return [...m.values()].sort((a, b) => a.n - b.n); }, [r.data, f, s]);
  const key = f?.id ?? t.id, seen = rows.filter(x => { const p = progress[epKey(key, s, x.n)]; return p?.done && !p.off; }).length, part = rows.slice(+from, +from + RANGE);
  const film = d.kind === 'film', single = film && rows.length === 1;
  return <Section title={single ? 'Versions' : 'Épisodes'} action={!single && rows.length > 0 ? <span className="count">{seen} sur {rows.length} vus</span> : undefined}>
    {byFile && <Chips label="Saison" items={series.map((k, i) => [k.id, k.title.length > 26 ? `Saison ${i + 1}` : k.title] as const)} value={pick} onChange={v => { setPick(v); setFrom('0'); }} />}
    {!byFile && numbers.length > 1 && <Chips label="Saison" items={numbers.map(n => [String(n), names.get(n) ?? `Saison ${n}`] as const)} value={String(s)} onChange={v => { setSn(+v); setFrom('0'); }} />}
    {langs.length > 1 && <Chips<Lang> label="Langue" items={langs.map(l => [l, langLabel[l]] as const)} value={langs.includes(lang) ? lang : langs[0]} onChange={l => { setSettings({ lang: l }); choose(f!.id, { lang: l }); }} />}
    {rows.length > RANGE && <Chips label="Épisodes" items={Array.from({ length: Math.ceil(rows.length / RANGE) }, (_, i) => [String(i * RANGE), `${rows[i * RANGE].n}–${rows[Math.min(rows.length, (i + 1) * RANGE) - 1].n}`] as const)} value={from} onChange={setFrom} />}
    {r.error ? <Problem text={r.error} retry={r.retry} /> : rows.length ? <ol className="eps">{part.map(x => <Row key={x.n} t={t} f={f} s={s} x={x} film={single} />)}</ol> : !r.loading && !film && <p className="fine">{d.status === 'À venir' ? 'Aucun épisode n’est encore sorti.' : 'La liste des épisodes n’est pas publiée.'}</p>}
    <Attach t={t} id={key} s={s} />
  </Section>;
}
function Row({ t, f, s, x: { n, i, e }, film }: { t: Title; f?: FreeTitle; s: number; x: { n: number; i?: EpisodeInfo; e?: Episode }; film: boolean }) {
  const key = f?.id ?? t.id, p = useStore(x => x.progress[epKey(key, s, n)]), done = !!p?.done && !p.off, job = useJobs().find(j => j.id === downloadId(key, s, n)), [ask, setAsk] = useState(false);
  const src = e && downloadable(e), kept = e?.sources.some(x => x.id.startsWith('dl-')), still = e?.still ?? i?.still, title = e?.title || i?.title || (film ? t.title : `Épisode ${n}`);
  const text = [e?.duration ? `${Math.max(1, Math.round(e.duration / 60))} min` : '', i?.date && frDate(i.date), e ? [...new Set(e.sources.map(x => langLabel[x.lang]))].join(', ') : 'Indisponible', e && e.sources.length > 1 ? `${e.sources.length} lecteurs` : '', kept ? 'Sur cet appareil' : ''].filter(Boolean).join(' · ');
  const inner = <><span className={`still ${still ? '' : 'none'}`}>{still ? <Art src={still} alt="" /> : <span>{film ? <Icon n="film" /> : n}</span>}{e && <b><Icon n="play" size={18} fill /></b>}{p && !p.off && !p.done && p.dur > 0 && <i style={{ width: `${p.pos / p.dur * 100}%` }} />}</span>
    <span className="t"><b>{film || /^Épisode \d+$/.test(title) ? title : `${n}. ${title}`}</b><small>{text}</small></span></>;
  return <li className={e ? '' : 'noplay'}>{e ? <Link to={`/lecture/${f!.id}/${s}/${n}`}>{inner}</Link> : <span className="row">{inner}</span>}
    {src && !kept && <button className="round" disabled={!!job} aria-label={`Télécharger ${title}`} onClick={() => setAsk(true)}><Icon n={job ? 'later' : 'down'} /></button>}
    <button className={`round seen ${done ? 'on' : ''}`} aria-pressed={done} aria-label={`${title} : vu`} onClick={() => toggleSeen({ ...t, id: key }, s, n, film ? 'Film' : `Épisode ${n}`)}><Icon n="check" size={20} /></button>
    {ask && src && <Modal title="Télécharger" close={() => setAsk(false)}><p className="fine">{title}. Garde NAMI ouverte pendant le téléchargement : iOS le met en pause en arrière-plan.</p><div className="choices">{[...src.variants!].sort((a, b) => b.height - a.height).map(v => <button key={v.url} onClick={() => { download(f!, s, e!, src, v); setAsk(false); toast('Téléchargement lancé.'); }}><b>{v.height === 2160 ? '4K' : v.label}</b><span>{v.size ? mb(v.size) : ''}</span></button>)}</div></Modal>}
  </li>;
}
/** Rattache les fichiers de l'utilisateur à ce titre ; le numéro d'épisode est lu dans le nom du fichier. */
function Attach({ t, id, s }: { t: Title; id: string; s: number }) {
  const input = useRef<HTMLInputElement>(null), [files, setFiles] = useState<{ f: File; s: number; e: number; lang: Lang }[]>([]), [busy, setBusy] = useState(false), film = t.kind === 'film';
  const save = async () => {
    setBusy(true);
    try { for (const x of files) await importVideo(x.f, { t: { ...t, id }, s: x.s, e: x.e, lang: x.lang }); toast(files.length > 1 ? `${files.length} vidéos ajoutées.` : 'Vidéo ajoutée.'); setFiles([]); } catch { toast('Import impossible : espace insuffisant sur l’appareil.'); }
    setBusy(false);
  };
  const edit = (i: number, p: Partial<(typeof files)[number]>) => setFiles(l => l.map((x, n) => n === i ? { ...x, ...p } : x));
  return <><button className="btn ghost attach" onClick={() => input.current?.click()}><Icon n="plus" size={20} />Ajouter ma vidéo</button>
    <input ref={input} hidden type="file" accept="video/*" multiple onChange={e => { const l = [...e.target.files ?? []]; e.target.value = ''; setFiles(l.map((f, i) => { const g = guessFile(f.name); return { f, s: /s\d|saison/i.test(f.name) ? g.s : s, e: g.e ?? i + 1, lang: g.lang }; })); }} />
    {files.length > 0 && <Modal title={cap(t.title)} close={() => setFiles([])}><p className="fine">Ces fichiers restent sur cet appareil.</p>
      <ul className="files">{files.map((x, i) => <li key={i}><b>{x.f.name}</b><div>{!film && <><label>Saison<input type="number" inputMode="numeric" min={1} value={x.s} onChange={e => edit(i, { s: Math.max(1, +e.target.value || 1) })} /></label><label>Épisode<input type="number" inputMode="numeric" min={1} value={x.e} onChange={e => edit(i, { e: Math.max(1, +e.target.value || 1) })} /></label></>}
        <label>Langue<select value={x.lang} onChange={e => edit(i, { lang: e.target.value as Lang })}>{(['VF', 'VOSTFR', 'VO'] as const).map(l => <option key={l}>{l}</option>)}</select></label></div></li>)}</ul>
      <button className="btn main" disabled={busy} onClick={save}>{busy ? 'Copie en cours…' : 'Ajouter'}</button></Modal>}</>;
}
