import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { freeById, langsOf, nextEpisode, orderSources } from '../api/free';
import { Icon } from '../components/Icon';
import { Chips, Head, Problem, toast } from '../components/ui';
import { db, type LocalVideo } from '../lib/db';
import { useAsync } from '../lib/hooks';
import { epKey, getState, saveProgress, setSettings, useStore } from '../lib/store';
import { langLabel } from '../lib/text';
import { downloadId } from '../lib/downloads';
import type { FreeTitle, Lang, Source, Title } from '../types';
import { FilePlayer } from './FilePlayer';
import { FramePlayer, YouTubePlayer } from './EmbedPlayers';
import { resumeAt } from './logic';

export interface PlayerProps { source: Source; start: number; title: string; sub: string; poster?: string; onTime: (t: number, d: number, force?: boolean) => void; onEnd: () => void; onFail: () => void; control: React.RefObject<Control | null> }
export interface Control { skip: (s: number) => void }

export default function Watch() {
  const { id = '', s = '1', e = '1' } = useParams(), local = id.startsWith('local-') || id.startsWith('dl-');
  const r = useAsync(async () => {
    if (local) {
      const v = await db.get<LocalVideo>('videos', id);
      if (!v) throw new Error("Cette vidéo n'est plus sur cet appareil.");
      return { video: v };
    }
    // Une copie téléchargée passe avant le réseau.
    const copy = await db.get<LocalVideo>('videos', downloadId(id, +s, +e)).catch(() => undefined);
    const free = await freeById(id);
    if (!free && copy) return { video: copy };
    if (!free) throw new Error("Ce titre n'est plus disponible dans le catalogue gratuit.");
    return { free, copy };
  }, [id, s, e]);
  if (r.error) return <><Head title="" /><Problem text={r.error} retry={r.retry} /></>;
  if (!r.data) return <><Head title="" /><div className="stage skel" /></>;
  return 'free' in r.data && r.data.free ? <FreeWatch key={`${id}/${s}/${e}`} t={r.data.free} copy={r.data.copy} s={+s} e={+e} /> : <LocalWatch v={r.data.video!} />;
}
const fileSource = (v: LocalVideo, url: string): Source => ({ id: v.id, provider: 'archive', name: 'Cet appareil', type: 'file', lang: 'VO', page: '', licence: '', variants: [{ label: 'Original', height: 0, url }] });
function useBlobUrl(v?: LocalVideo) {
  const [url, set] = useState<string>();
  useEffect(() => { if (!v) return; const u = URL.createObjectURL(v.blob); set(u); return () => URL.revokeObjectURL(u); }, [v]);
  return url;
}
/** Enregistre la position toutes les 5 s, et immédiatement à la pause ou à la sortie. */
function useSaver(t: Title, s: number, e: number, ep: string) {
  const last = useRef({ at: 0, pos: 0, dur: 0, saved: -1 });
  const write = useCallback(() => { const l = last.current; if (l.pos > 1 && l.pos !== l.saved) { l.saved = l.pos; saveProgress(t, s, e, ep, l.pos, l.dur); } }, [t, s, e, ep]);
  useEffect(() => {
    const hide = () => { if (document.hidden) write(); };
    document.addEventListener('visibilitychange', hide); addEventListener('pagehide', write);
    return () => { write(); document.removeEventListener('visibilitychange', hide); removeEventListener('pagehide', write); };
  }, [write]);
  return useCallback((pos: number, dur: number, force = false) => {
    last.current.pos = pos; last.current.dur = dur;
    if (force || Date.now() - last.current.at > 5000) { last.current.at = Date.now(); write(); }
  }, [write]);
}
const startOf = (id: string, s: number, e: number) => { const p = getState().progress[epKey(id, s, e)]; return p && !p.off ? resumeAt(p.pos, p.dur) : 0; };

function LocalWatch({ v }: { v: LocalVideo }) {
  const url = useBlobUrl(v), go = useNavigate(), ctl = useRef<Control>(null), [bad, setBad] = useState(false);
  const free = v.kind === 'download' && v.titleId;
  const t = useMemo<Title>(() => ({ id: free ? v.titleId! : v.id, kind: 'film', title: v.title, genres: [], poster: v.poster }), [v, free]);
  const s = v.s ?? 1, e = v.e ?? 1, save = useSaver(t, s, e, v.kind === 'import' ? 'Ma vidéo' : 'Téléchargé');
  const src = useMemo(() => url ? fileSource(v, url) : undefined, [v, url]);
  return <div className="watch"><Head title={v.title} />
    {bad ? <Problem text="Ce format vidéo n’est pas lisible par cet appareil. Le MP4 (H.264) convient à l’iPhone." /> : src ? <FilePlayer source={src} start={startOf(t.id, s, e)} title={v.title} sub="NAMI" poster={v.poster} onTime={save} onEnd={() => go(-1)} onFail={() => setBad(true)} control={ctl} /> : <div className="stage skel" />}
  </div>;
}

function FreeWatch({ t, copy, s, e }: { t: FreeTitle; copy?: LocalVideo; s: number; e: number }) {
  const go = useNavigate(), lang = useStore(x => x.settings.lang), autoNext = useStore(x => x.settings.autoNext);
  const ep = t.seasons.find(x => x.n === s)?.episodes.find(x => x.n === e), blob = useBlobUrl(copy);
  const [failed, setFailed] = useState<string[]>([]), [chosen, choose] = useState<string>(), [count, setCount] = useState<number>();
  const name = t.kind === 'film' && !ep?.title ? 'Film' : `${t.seasons.length > 1 ? `S${s} · ` : ''}Épisode ${e}${ep?.title ? ` – ${ep.title}` : ''}`;
  const save = useSaver(t, s, e, name), ctl = useRef<Control>(null), pos = useRef(startOf(t.id, s, e));
  const next = nextEpisode(t, s, e);
  const sources = useMemo(() => [...(copy && blob ? [fileSource(copy, blob)] : []), ...orderSources(ep?.sources ?? [], lang)], [copy, blob, ep, lang]);
  const now = sources.find(x => x.id === chosen && !failed.includes(x.id)) ?? sources.find(x => !failed.includes(x.id));
  const onTime = useCallback((p: number, d: number, f?: boolean) => { pos.current = p; save(p, d, f); }, [save]);
  const fail = useCallback(() => {
    if (!now) return;
    const rest = sources.filter(x => x.id !== now.id && !failed.includes(x.id));
    setFailed(x => [...x, now.id]); choose(undefined);
    if (rest[0]) toast(`Source indisponible. Passage à ${rest[0].name} (${langLabel[rest[0].lang]}).`);
  }, [now, sources, failed]);
  const goNext = useCallback(() => { if (next) go(`/lecture/${t.id}/${next.s}/${next.e}`, { replace: true }); }, [next, go, t.id]);
  useEffect(() => {
    if (count === undefined) return;
    if (count <= 0) { goNext(); return; }
    const x = setTimeout(() => setCount(count - 1), 1000);
    return () => clearTimeout(x);
  }, [count, goNext]);
  const onEnd = useCallback(() => { if (next && autoNext) setCount(5); }, [next, autoNext]);
  if (!ep) return <><Head title={t.title} /><Problem text="Cet épisode n’est pas disponible." /></>;
  if (copy && !blob) return <div className="stage skel" />;
  const langs = langsOf(t).filter(l => ep.sources.some(x => x.lang === l));
  const props = now && { source: now, start: pos.current, title: t.title, sub: name, poster: t.backdrop ?? t.poster, onTime, onEnd, onFail: fail, control: ctl };
  return <div className="watch"><Head title={t.title} />
    <div className="holder">{!props ? <Problem text="Aucune source ne répond pour cet épisode." retry={() => setFailed([])} />
      : now.type === 'file' ? <FilePlayer key={now.id} {...props} /> : now.type === 'youtube' ? <YouTubePlayer key={now.id} {...props} /> : <FramePlayer key={now.id} {...props} />}
      {count !== undefined && next && <div className="upnext"><p>Épisode suivant dans {count} s</p><div className="two"><button className="btn ghost" onClick={() => setCount(undefined)}>Annuler</button><button className="btn main" onClick={goNext}>Lancer</button></div></div>}</div>
    <div className="under"><h2>{name}</h2>
      {now && <p className="fine">{now.id === copy?.id ? 'Lecture hors connexion' : <>Source : <a href={now.page} target="_blank" rel="noreferrer">{now.name}</a> · {now.licence}</>}</p>}
      <div className="actions">
        {now?.type === 'youtube' && <><button onClick={() => ctl.current?.skip(-10)}><b>−10</b>Reculer</button><button onClick={() => ctl.current?.skip(10)}><b>+10</b>Avancer</button></>}
        {next && <button onClick={goNext}><Icon n="next" />Suivant</button>}
        {sources.length - failed.length > 1 && <button onClick={fail}><Icon n="swap" />Autre source</button>}
      </div>
      {now?.type === 'iframe' && <p className="fine">Ce lecteur gère lui-même la position et la qualité : NAMI ne peut pas les enregistrer.</p>}
      {langs.length > 1 && <><p className="lab">Langue</p><Chips<Lang> label="Langue" items={langs.map(l => [l, langLabel[l]] as const)} value={now && langs.includes(now.lang) ? now.lang : langs[0]} onChange={l => { setSettings({ lang: l }); choose(ep.sources.find(x => x.lang === l && !failed.includes(x.id))?.id); }} /></>}
      {sources.length > 1 && <><p className="lab">Sources</p><ul className="srcs">{sources.map(x => <li key={x.id}><button aria-pressed={x.id === now?.id} onClick={() => { setFailed(f => f.filter(y => y !== x.id)); choose(x.id); }}><span>{x.name}</span><small>{failed.includes(x.id) ? 'En panne' : x.id === copy?.id ? 'Hors connexion' : langLabel[x.lang]}</small></button></li>)}</ul></>}
      {t.seasons.flatMap(x => x.episodes).length > 1 && <><p className="lab">Épisodes</p><div className="nums">{t.seasons.map(x => x.episodes.map(y => <Link key={`${x.n}-${y.n}`} replace aria-current={x.n === s && y.n === e ? 'true' : undefined} to={`/lecture/${t.id}/${x.n}/${y.n}`} aria-label={`Saison ${x.n}, épisode ${y.n}`}>{t.seasons.length > 1 ? `${x.n}×` : ''}{y.n}</Link>))}</div></>}
    </div></div>;
}
