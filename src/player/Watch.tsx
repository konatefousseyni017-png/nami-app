import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { Chips, Head, Problem, toast } from '../components/ui';
import { db, type LocalVideo } from '../lib/db';
import { listVideos, videoBlob, withLocal } from '../lib/downloads';
import { useAsync } from '../lib/hooks';
import { active, choose, epKey, getState, saveProgress, setSettings, toggleSeen, useStore } from '../lib/store';
import { langLabel } from '../lib/text';
import { freeById, langsOf, nextEpisode, orderSources, prevEpisode } from '../streaming/free';
import { PROVIDERS } from '../streaming/providers';
import type { FreeTitle, Lang, Source, Title } from '../types';
import { FilePlayer } from './FilePlayer';
import { FramePlayer } from './FramePlayer';
import { resumeAt, type Skip } from './logic';
import { skips } from './skips';

export interface PlayerProps {
  source: Source; start: number; title: string; sub: string; poster?: string; skips?: Skip[]; players?: { name: string; on: boolean; pick: () => void }[];
  onTime: (t: number, d: number, force?: boolean) => void; onEnd: () => void; onFail: () => void; next?: () => void; prev?: () => void;
}
export default function Watch() {
  const { id = '', s = '', e = '' } = useParams(), auto = s === 'auto';
  const r = useAsync(async (): Promise<FreeTitle> => {
    const videos = await listVideos().catch(() => [] as LocalVideo[]), one = videos.find(v => v.id === id);
    // Une vidéo importée sans fiche forme un titre à elle seule.
    if (one) return { id, kind: 'film', title: one.title, genres: [], poster: one.poster, free: 'app', seasons: [{ n: 1, name: '', episodes: [{ n: 1, title: '', sources: [local(one)] }] }] };
    const t = withLocal(await freeById(id), id, videos);
    if (!t) throw new Error('Ce titre n’est pas disponible en streaming dans NAMI.');
    return t;
  }, [id]);
  if (r.error) return <><Head title="" /><Problem text={r.error} retry={r.retry} /></>;
  if (!r.data) return <><Head title="" /><div className="stage skel" /></>;
  if (auto) { const to = startEpisode(r.data); return <Navigate replace to={`/lecture/${id}/${to.s}/${to.e}`} />; }
  return <Episode key={`${id}/${s}/${e}`} t={r.data} s={+s} e={+e} />;
}
/** Reprend le dernier épisode, ou passe au suivant s'il est terminé. */
function startEpisode(t: FreeTitle) {
  const last = active(getState().progress).find(p => p.t.id === t.id), first = { s: t.seasons[0].n, e: t.seasons[0].episodes[0].n };
  if (!last || !t.seasons.some(x => x.n === last.s && x.episodes.some(y => y.n === last.e))) return first;
  return last.done ? nextEpisode(t, last.s, last.e) ?? first : { s: last.s, e: last.e };
}
const local = (v: LocalVideo): Source => ({ id: v.id, provider: 'local', type: 'file', lang: v.lang ?? 'VO', licence: 'Ma vidéo', variants: [{ label: 'Original', height: 0, url: '' }] });
/** Ouvre le fichier gardé sur l'appareil ; les autres sources passent telles quelles. */
function useReady(src?: Source) {
  const [x, set] = useState<{ id: string; source?: Source }>();
  useEffect(() => {
    if (!src) return;
    if (src.provider !== 'local') { set({ id: src.id, source: src }); return; }
    let url = '', dead = false;
    db.get<LocalVideo>('videos', src.id).then(async v => { if (!v) throw new Error(); url = URL.createObjectURL(await videoBlob(v)); if (dead) URL.revokeObjectURL(url); else set({ id: src.id, source: { ...src, variants: [{ ...src.variants![0], url }] } }); }).catch(() => { if (!dead) set({ id: src.id }); });
    return () => { dead = true; if (url) URL.revokeObjectURL(url); };
  }, [src]);
  return x && x.id === src?.id ? x : undefined;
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

function Episode({ t, s, e }: { t: FreeTitle; s: number; e: number }) {
  const go = useNavigate(), choice = useStore(x => x.choice[t.id]), mainLang = useStore(x => x.settings.lang), autoNext = useStore(x => x.settings.autoNext), lang = choice?.lang ?? mainLang;
  const ep = t.seasons.find(x => x.n === s)?.episodes.find(x => x.n === e), many = t.seasons.flatMap(x => x.episodes).length > 1;
  const [failed, setFailed] = useState<string[]>([]), [chosen, pick] = useState<string>(), [count, setCount] = useState<number>();
  const name = t.kind === 'film' && !many ? 'Film' : `${t.seasons.length > 1 ? `S${s} · ` : ''}Épisode ${e}${ep?.title ? ` – ${ep.title}` : ''}`;
  const save = useSaver(t, s, e, name), pos = useRef(startOf(t.id, s, e)), next = nextEpisode(t, s, e), prev = prevEpisode(t, s, e), cuts = useAsync(() => skips(t.id, e), [t.id, e]);
  const sources = useMemo(() => orderSources(ep?.sources ?? [], lang), [ep, lang]);
  // Nom affiché : l'éditeur, puis un numéro quand il propose plusieurs copies.
  const names = useMemo(() => new Map(sources.map(x => { const same = sources.filter(y => y.provider === x.provider); return [x.id, `${PROVIDERS[x.provider].name}${same.length > 1 ? ` ${same.indexOf(x) + 1}` : ''}`]; })), [sources]);
  const live = sources.filter(x => !failed.includes(x.id)), now = live.find(x => x.id === chosen) ?? live.find(x => x.id.startsWith('dl-')) ?? live.find(x => names.get(x.id) === choice?.player && x.lang === live[0].lang) ?? live[0], ready = useReady(now);
  const onTime = useCallback((p: number, d: number, f?: boolean) => { pos.current = p; save(p, d, f); }, [save]);
  const fail = useCallback(() => {
    if (!now) return;
    const rest = live.find(x => x.id !== now.id);
    setFailed(x => [...x, now.id]); pick(undefined);
    if (rest) toast(`Lecteur indisponible. Passage à ${names.get(rest.id)} (${langLabel[rest.lang]}).`);
  }, [now, live, names]);
  useEffect(() => { if (ready && !ready.source) fail(); }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const to = (x?: { s: number; e: number }) => x && (() => go(`/lecture/${t.id}/${x.s}/${x.e}`, { replace: true }));
  const use = (x: Source) => { setFailed(f => f.filter(y => y !== x.id)); pick(x.id); choose(t.id, { player: names.get(x.id) }); };
  useEffect(() => {
    if (count === undefined) return;
    if (count <= 0) { to(next)?.(); return; }
    const x = setTimeout(() => setCount(count - 1), 1000);
    return () => clearTimeout(x);
  }, [count]); // eslint-disable-line react-hooks/exhaustive-deps
  const seen = useStore(x => !!x.progress[epKey(t.id, s, e)]?.done && !x.progress[epKey(t.id, s, e)].off);
  if (!ep) return <><Head title={t.title} /><Problem text="Cet épisode n’est pas disponible." /></>;
  const langs = langsOf(t).filter(l => ep.sources.some(x => x.lang === l)), heights = now?.provider === 'archive' ? now.variants!.map(v => v.height === 2160 ? '4K' : v.label).reverse().join(', ') : '';
  const props: PlayerProps | undefined = ready?.source && { source: ready.source, start: pos.current, title: t.title, sub: name, poster: ep.still ?? t.backdrop ?? t.poster, skips: cuts.data, onTime, onEnd: () => { if (next && autoNext) setCount(5); }, onFail: fail, next: to(next), prev: to(prev), players: sources.map(x => ({ name: `${names.get(x.id)} · ${langLabel[x.lang]}`, on: x.id === now?.id, pick: () => use(x) })) };
  return <div className="watch"><Head title={t.title}>{!t.id.startsWith('local-') && <Link className="round" aria-label="Ouvrir la fiche" to={`/titre/${t.id}`} replace><Icon n="film" /></Link>}</Head>
    <div className="holder">{!now ? <Problem text="Aucun lecteur ne répond pour cet épisode. Il est indisponible pour le moment." retry={() => setFailed([])} /> : !props ? <div className="stage skel" />
      : now.type === 'file' ? <FilePlayer key={now.id} {...props} /> : <FramePlayer key={now.id} {...props} />}
      {count !== undefined && next && <div className="upnext"><p>Épisode suivant dans {count} s</p><div className="two"><button className="btn ghost" onClick={() => setCount(undefined)}>Annuler</button><button className="btn main" onClick={to(next)}>Lancer</button></div></div>}</div>
    <div className="under"><h2>{name === 'Film' ? t.title : name}</h2>
      {now && <p className="fine">{[names.get(now.id), now.licence, langLabel[now.lang], heights].filter(Boolean).join(' · ')}</p>}
      {(prev || next || now?.type === 'iframe') && <div className="actions">
        {prev && <button onClick={to(prev)}><Icon n="prev" />Précédent</button>}
        {now?.type === 'iframe' && <button aria-pressed={seen} onClick={() => toggleSeen(t, s, e, name)}><Icon n="check" />{seen ? 'Terminé' : 'Marquer terminé'}</button>}
        {next && <button onClick={to(next)}><Icon n="next" />Suivant</button>}</div>}
      {now?.type === 'iframe' && <p className="fine">Le lecteur de l’ONF règle lui-même la qualité, la vitesse et les sous-titres. Il ne transmet pas la position : NAMI ne peut pas la reprendre à la seconde près.</p>}
      {langs.length > 1 && <><p className="lab">Langue</p><Chips<Lang> label="Langue" items={langs.map(l => [l, langLabel[l]] as const)} value={now && langs.includes(now.lang) ? now.lang : langs[0]} onChange={l => { setSettings({ lang: l }); choose(t.id, { lang: l }); pick(ep.sources.find(x => x.lang === l && !failed.includes(x.id))?.id); }} /></>}
      {sources.length > 1 && <><p className="lab">Lecteurs</p><ul className="srcs">{sources.map(x => <li key={x.id}><button aria-pressed={x.id === now?.id} onClick={() => use(x)}><span>{names.get(x.id)}</span><small>{failed.includes(x.id) ? 'Indisponible' : [langLabel[x.lang], x.provider === 'archive' ? `jusqu’à ${Math.max(...x.variants!.map(v => v.height))}p` : ''].filter(Boolean).join(' · ')}</small></button></li>)}</ul></>}
      {many && <><p className="lab">Épisodes</p><div className="nums">{t.seasons.map(x => x.episodes.map(y => <Link key={`${x.n}-${y.n}`} replace aria-current={x.n === s && y.n === e ? 'true' : undefined} to={`/lecture/${t.id}/${x.n}/${y.n}`} aria-label={`Saison ${x.n}, épisode ${y.n}`}>{t.seasons.length > 1 ? `${x.n}×` : ''}{y.n}</Link>))}</div></>}
    </div></div>;
}
