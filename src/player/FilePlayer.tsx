import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon, Skip10 } from '../components/Icon';
import { toast } from '../components/ui';
import { setSettings, useStore } from '../lib/store';
import { clock, toVtt } from '../lib/text';
import { copyUrl } from '../lib/downloads';
import type { Variant } from '../types';
import type { PlayerProps } from './Watch';
import { autoHeight, lower, pickAuto, pickVariant, RETRY, skipNow, SPEEDS } from './logic';

type Track = { label?: string; language?: string; enabled: boolean };
type AppleVideo = HTMLVideoElement & { webkitShowPlaybackTargetPicker?: () => void; webkitSupportsPresentationMode?: (m: string) => boolean; webkitSetPresentationMode?: (m: string) => void; webkitPresentationMode?: string; audioTracks?: ArrayLike<Track> };
type Panel = '' | 'menu' | 'quality' | 'speed' | 'subs' | 'audio' | 'player';
const net = () => (navigator as { connection?: { downlink?: number; saveData?: boolean; effectiveType?: string } }).connection;

/** Lecteur NAMI. Chaque commande n'apparaît que si la vidéo et l'appareil la permettent vraiment. */
export function FilePlayer(p: PlayerProps) {
  const list = p.source.variants!, v = useRef<AppleVideo>(null), box = useRef<HTMLDivElement>(null), cb = useRef(p), set = useStore(s => s.settings);
  cb.current = p;
  const [q, setQ] = useState(set.quality), best = (x: number) => x ? pickVariant(list, x) : pickAuto(list, autoHeight(net())), [cur, setCur] = useState<Variant>(() => best(set.quality));
  const [on, setOn] = useState(false), [t, setT] = useState(p.start), [d, setD] = useState(0), [ahead, setAhead] = useState(0), [buf, setBuf] = useState(true), [ui, setUi] = useState(true), [panel, setPanel] = useState<Panel>(''), [trouble, setTrouble] = useState('');
  const [full, setFull] = useState(false), [turned, setTurned] = useState(false), [locked, setLocked] = useState(false), [flash, setFlash] = useState<{ n: number; id: number }>(), [can, setCan] = useState({ pip: false, air: false, vol: false }), [subs, setSubs] = useState<{ label: string; url: string }[]>([]), [audio, setAudio] = useState<Track[]>([]), [texts, setTexts] = useState<string[]>([]);
  const at = useRef(p.start), stalls = useRef<number[]>([]), hide = useRef(0), ready = useRef(false), wants = useRef(true), tries = useRef(0), wait = useRef(0), tap = useRef({ at: 0, side: 0, timer: 0 }), panelRef = useRef(panel);
  panelRef.current = panel;

  const show = useCallback(() => { setUi(true); clearTimeout(hide.current); hide.current = window.setTimeout(() => { if (!v.current?.paused && !panelRef.current) setUi(false); }, 3200); }, []);
  const seek = useCallback((x: number) => { const e = v.current; if (e?.duration) { e.currentTime = Math.min(e.duration - 0.5, Math.max(0, x)); setT(e.currentTime); } }, []);
  const jump = useCallback((n: number) => { const e = v.current; if (e?.duration) { seek(e.currentTime + n); setFlash({ n, id: Date.now() }); } }, [seek]);
  const toggle = useCallback(() => { const e = v.current!; if (e.paused) { wants.current = true; e.play().catch(() => {}); } else { wants.current = false; e.pause(); } show(); }, [show]);
  const load = useCallback(() => { const e = v.current; if (!e) return; ready.current = false; setBuf(true); e.load(); }, []);
  /** Coupure réseau : trois nouveaux essais au même endroit, puis le lecteur suivant. */
  const recover = useCallback((why: string) => {
    clearTimeout(wait.current);
    if (!navigator.onLine && p.source.provider !== 'local') { setTrouble('Connexion perdue. La lecture reprendra dès son retour.'); setBuf(false); addEventListener('online', () => { setTrouble(''); load(); }, { once: true }); return; }
    const pause = RETRY[tries.current++];
    if (pause === undefined || p.source.provider === 'local') { cb.current.onFail(); return; }
    setTrouble(`${why} Nouvel essai ${tries.current} sur ${RETRY.length}…`); setBuf(true);
    wait.current = window.setTimeout(load, pause);
  }, [load, p.source.provider]);

  useEffect(() => {
    const e = v.current!, ms = navigator.mediaSession, old = e.volume, free = () => { e.pause(); e.removeAttribute('src'); e.load(); };
    // Sur iPhone, le volume appartient aux boutons de l'appareil : la valeur ne change pas, donc pas de curseur.
    e.volume = 0.5; const vol = e.volume === 0.5; e.volume = vol ? set.volume : old;
    setCan({ pip: !!document.pictureInPictureEnabled && 'requestPictureInPicture' in e || !!e.webkitSupportsPresentationMode?.('picture-in-picture'), air: false, vol });
    const air = (x: Event) => setCan(c => ({ ...c, air: (x as Event & { availability?: string }).availability === 'available' }));
    e.addEventListener('webkitplaybacktargetavailabilitychanged', air);
    const acts: [MediaSessionAction, (() => void) | null][] = [['seekbackward', () => jump(-10)], ['seekforward', () => jump(10)], ['previoustrack', p.prev ?? null], ['nexttrack', p.next ?? null]];
    if (ms && 'MediaMetadata' in window) { ms.metadata = new MediaMetadata({ title: p.title, artist: p.sub, artwork: p.poster ? [{ src: p.poster }] : [] }); for (const [a, f] of acts) try { ms.setActionHandler(a, f); } catch { /* commande absente */ } }
    return () => { e.removeEventListener('webkitplaybacktargetavailabilitychanged', air); if (ms) { ms.metadata = null; for (const [a] of acts) try { ms.setActionHandler(a, null); } catch { /* idem */ } } clearTimeout(hide.current); clearTimeout(wait.current); clearTimeout(tap.current.timer); free(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement && e.target.type !== 'range' || locked) return;
      if (e.key === 'ArrowLeft') jump(-10); else if (e.key === 'ArrowRight') jump(10); else if (e.key === 'f') setFull(x => !x); else if (e.key === 'Escape') setFull(false); else if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); toggle(); } else return;
      show();
    };
    addEventListener('keydown', keys);
    return () => removeEventListener('keydown', keys);
  }, [jump, toggle, show, locked]);
  // Une source muette pendant 20 s est relancée, puis remplacée.
  useEffect(() => { ready.current = false; setBuf(true); const x = setTimeout(() => { if (!ready.current && navigator.onLine) recover('La source ne répond pas.'); }, 20000); return () => clearTimeout(x); }, [cur.url, recover]);
  // Les sous-titres sont copiés puis convertis : Safari ne lit que le format WebVTT, du même site.
  useEffect(() => {
    let dead = false; const made: string[] = [];
    Promise.all((p.source.subs ?? []).map(async s => { const r = await fetch(copyUrl(s.url)); if (!r.ok) throw new Error(); const url = URL.createObjectURL(new Blob([toVtt(await r.text())], { type: 'text/vtt' })); made.push(url); return { label: s.label, url }; }).map(x => x.catch(() => undefined))).then(l => { if (!dead) setSubs(l.filter(x => !!x)); });
    return () => { dead = true; made.forEach(u => URL.revokeObjectURL(u)); };
  }, [p.source]);
  const tracks = useCallback(() => { const e = v.current; if (!e) return; const l = [...e.textTracks].filter(x => x.kind === 'subtitles' || x.kind === 'captions'); setTexts(l.map(x => x.label || x.language || 'Sous-titres')); const wanted = p.source.lang === 'VF' ? set.subs : set.subs || 'Français'; l.forEach(x => { x.mode = (x.label || x.language) === wanted ? 'showing' : 'disabled'; }); setAudio([...Array.from(e.audioTracks ?? [])]); }, [set.subs, p.source.lang]);
  useEffect(() => { tracks(); }, [subs, tracks]);
  useEffect(() => { if (v.current) v.current.playbackRate = set.speed; }, [set.speed]);
  useEffect(() => { if (v.current && can.vol) v.current.volume = set.volume; }, [set.volume, can.vol]);
  // Plein écran : l'iPhone ne l'offre pas aux pages web, NAMI occupe donc elle-même tout l'écran.
  useEffect(() => {
    document.documentElement.classList.toggle('cinema', full);
    // La page entière passe en plein écran, pas le lecteur : le navigateur interdirait sinon de le tourner.
    if (full && document.documentElement.requestFullscreen && !document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
    if (!full) { setTurned(false); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }
    return () => document.documentElement.classList.remove('cinema');
  }, [full]);
  useEffect(() => { const f = () => { if (!document.fullscreenElement) setFull(false); }; if ('requestFullscreen' in document.documentElement) document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f); }, []);

  const change = (x: Variant) => { if (x.url !== cur.url) { at.current = v.current?.currentTime || at.current; tries.current = 0; setCur(x); } };
  const waiting = () => {
    setBuf(true);
    if (!ready.current || q || v.current?.seeking) return;
    const n = Date.now(), less = lower(list, cur); stalls.current = [...stalls.current.filter(x => n - x < 60000), n];
    if (stalls.current.length >= 3 && less) { stalls.current = []; change(less); toast(`Connexion lente : passage en ${less.label}.`); }
  };
  /** Un toucher affiche les commandes ; deux, à gauche ou à droite, reculent ou avancent. */
  const touch = (side: number) => {
    const x = tap.current, now = Date.now();
    if (side && x.side === side && now - x.at < 320) { clearTimeout(x.timer); x.at = now; jump(side * 10); return; }
    x.at = now; x.side = side; clearTimeout(x.timer);
    x.timer = window.setTimeout(() => { if (panelRef.current) setPanel(''); else if (ui && on) setUi(false); else show(); }, side ? 260 : 0);
  };
  const pip = () => { const e = v.current!; if (document.pictureInPictureElement) document.exitPictureInPicture(); else if (e.requestPictureInPicture) e.requestPictureInPicture().catch(() => toast('Image dans l’image refusée par l’appareil.')); else e.webkitSetPresentationMode?.(e.webkitPresentationMode === 'picture-in-picture' ? 'inline' : 'picture-in-picture'); };
  const skip = skipNow(p.skips ?? [], t), sorted = [...list].sort((a, b) => b.height - a.height), name = (x: Variant) => x.height === 2160 ? '4K' : x.label, showing = set.subs || (p.source.lang === 'VF' ? '' : 'Français');
  const back = <button className="back" onClick={() => setPanel('menu')}><Icon n="back" size={18} />Réglages</button>, opt = (label: string, sel: boolean, f: () => void, key = label) => <button key={key} aria-pressed={sel} onClick={() => { f(); show(); }}>{label}{sel && <Icon n="check" size={18} />}</button>;
  const line = (to: Panel, label: string, value: string) => <button onClick={() => setPanel(to)}>{label}<em>{value}</em></button>;
  return <div className={`stage player ${(ui || !on) && !locked ? 'ui' : ''} ${full ? 'full' : ''} ${turned ? 'turned' : ''}`} ref={box} onPointerMove={e => { if (e.pointerType === 'mouse') show(); }}>
    <video ref={v} src={cur.url} poster={p.poster} playsInline autoPlay preload="metadata" x-webkit-airplay="allow"
      onLoadedMetadata={e => { ready.current = true; setTrouble(''); const x = e.currentTarget; setD(x.duration); if (at.current > 0 && at.current < x.duration - 5) x.currentTime = at.current; x.playbackRate = set.speed; tracks(); if (wants.current) x.play().catch(() => setBuf(false)); }}
      onPlaying={() => { setOn(true); setBuf(false); setTrouble(''); show(); }} onCanPlay={() => setBuf(false)} onWaiting={waiting} onProgress={e => { const b = e.currentTarget.buffered; if (b.length) setAhead(b.end(b.length - 1)); }}
      onPause={e => { setOn(false); cb.current.onTime(e.currentTarget.currentTime, e.currentTarget.duration || 0, true); }}
      onTimeUpdate={e => { const x = e.currentTarget; if (!ready.current || x.seeking) return; if (x.currentTime - at.current > 5) tries.current = 0; at.current = x.currentTime; setT(x.currentTime); cb.current.onTime(x.currentTime, x.duration || 0); }}
      onEnded={e => { cb.current.onTime(e.currentTarget.duration, e.currentTarget.duration, true); if (!p.next) setFull(false); cb.current.onEnd(); }}
      onError={e => { if (!v.current?.getAttribute('src')) return; if (e.currentTarget.error?.code === 2 || ready.current) recover('La connexion a été coupée.'); else cb.current.onFail(); }}>
      {subs.map(s => <track key={s.url} kind="subtitles" label={s.label} srcLang={s.label === 'Français' ? 'fr' : 'en'} src={s.url} />)}</video>
    {set.brightness < 1 && <div className="shade" style={{ opacity: 1 - set.brightness }} />}
    {!locked && <div className="zones" aria-hidden="true"><i onClick={() => touch(-1)} /><i onClick={() => touch(0)} /><i onClick={() => touch(1)} /></div>}
    {flash && <span key={flash.id} className={`flash ${flash.n < 0 ? 'left' : 'right'}`}>{flash.n < 0 ? '−10 s' : '+10 s'}</span>}
    {buf && !trouble && <span className="spin" role="status" aria-label="Chargement de la vidéo" />}
    {trouble && <p className="trouble" role="status">{trouble}</p>}
    {skip && <button className="skip" onClick={() => skip.type === 'ed' && skip.to > d - 20 && p.next ? p.next() : seek(skip.to)}>{skip.type === 'op' ? 'Passer le générique' : skip.to > d - 20 && p.next ? 'Épisode suivant' : 'Passer le générique de fin'}</button>}
    {locked ? <button className="unlock" onClick={() => { setLocked(false); show(); }}><Icon n="lock" size={22} />Déverrouiller</button> : <div className="ctl">
      <div className="over"><span>{full && <b>{p.title}</b>}{full && p.sub !== 'Film' && <small>{p.sub}</small>}</span>
        {can.air && <button aria-label="AirPlay" onClick={() => v.current?.webkitShowPlaybackTargetPicker?.()}><Icon n="airplay" /></button>}
        {can.pip && <button aria-label="Image dans l’image" onClick={pip}><Icon n="pip" /></button>}
        <button aria-label="Verrouiller les commandes" onClick={() => { setLocked(true); setPanel(''); }}><Icon n="unlock" /></button>
        <button aria-label="Réglages de lecture" aria-expanded={!!panel} onClick={() => { setPanel(panel ? '' : 'menu'); show(); }}><Icon n="gear" /></button></div>
      <div className="mid">{p.prev && <button className="sm" aria-label="Épisode précédent" onClick={p.prev}><Icon n="prev" size={28} fill /></button>}<button aria-label="Reculer de 10 secondes" onClick={() => { jump(-10); show(); }}><Skip10 back /></button>
        <button className="pp" aria-label={on ? 'Pause' : 'Lecture'} onClick={toggle}><Icon n={on ? 'pause' : 'play'} size={40} fill={!on} /></button>
        <button aria-label="Avancer de 10 secondes" onClick={() => { jump(10); show(); }}><Skip10 /></button>{p.next && <button className="sm" aria-label="Épisode suivant" onClick={p.next}><Icon n="next" size={28} fill /></button>}</div>
      <div className="bar"><span>{clock(t)}</span><input type="range" aria-label="Position" aria-valuetext={clock(t)} min={0} max={d || 1} step={1} value={t} style={{ '--p': `${d ? t / d * 100 : 0}%`, '--b': `${d ? Math.min(100, ahead / d * 100) : 0}%` } as React.CSSProperties} onChange={e => { seek(+e.target.value); show(); }} /><span aria-label="Temps restant">−{clock((d - t) / (set.speed || 1))}</span>
        {full && <button aria-label={turned ? 'Affichage vertical' : 'Affichage horizontal'} className="turn" onClick={() => setTurned(!turned)}><Icon n="rotate" /></button>}
        <button aria-label={full ? 'Quitter le plein écran' : 'Plein écran'} onClick={() => { setFull(!full); if (!full && innerHeight > innerWidth && !document.fullscreenEnabled) setTurned(true); show(); }}><Icon n={full ? 'small' : 'full'} /></button></div>
      {panel && <div className="menu" role="group" aria-label="Réglages de lecture">
        {panel === 'menu' && <>{list.length > 0 && !!list[0].height && line('quality', 'Qualité', q && cur.height === q ? name(cur) : `${q ? '' : 'Auto · '}${name(cur)}`)}{line('speed', 'Vitesse', `${String(set.speed).replace('.', ',')}x`)}{texts.length > 0 && line('subs', 'Sous-titres', texts.includes(showing) ? showing : 'Désactivés')}{audio.length > 1 && line('audio', 'Piste audio', audio.find(a => a.enabled)?.label || 'Audio')}{(p.players?.length ?? 0) > 1 && line('player', 'Lecteur', p.players!.find(x => x.on)?.name ?? '')}
          <label>Luminosité<input type="range" min={0.3} max={1} step={0.05} value={set.brightness} style={{ '--p': `${(set.brightness - 0.3) / 0.7 * 100}%` } as React.CSSProperties} onChange={e => setSettings({ brightness: +e.target.value })} /></label>
          {can.vol ? <label>Volume<input type="range" min={0} max={1} step={0.05} value={set.volume} style={{ '--p': `${set.volume * 100}%` } as React.CSSProperties} onChange={e => setSettings({ volume: +e.target.value })} /></label> : <p>Volume : boutons de l’iPhone.</p>}</>}
        {panel === 'quality' && <>{back}{opt(`Auto (${name(best(0))})`, !q, () => { setQ(0); setSettings({ quality: 0 }); change(best(0)); }, 'auto')}{sorted.map(x => opt(name(x), q === x.height, () => { setQ(x.height); setSettings({ quality: x.height }); change(x); }, x.url))}</>}
        {panel === 'speed' && <>{back}{SPEEDS.map(x => opt(`${String(x).replace('.', ',')}x`, set.speed === x, () => setSettings({ speed: x })))}</>}
        {panel === 'subs' && <>{back}{opt('Désactivés', !texts.includes(showing), () => setSettings({ subs: '-' }))}{texts.map(x => opt(x, showing === x, () => setSettings({ subs: x })))}</>}
        {panel === 'audio' && <>{back}{audio.map((a, i) => opt(a.label || a.language || `Piste ${i + 1}`, a.enabled, () => { audio.forEach(y => { y.enabled = y === a; }); setAudio([...audio]); }, String(i)))}</>}
        {panel === 'player' && <>{back}{p.players!.map(x => opt(x.name, x.on, x.pick, x.name))}</>}</div>}
    </div>}
  </div>;
}
