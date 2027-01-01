import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon, Skip10 } from '../components/Icon';
import { toast } from '../components/ui';
import { clock } from '../lib/text';
import type { Variant } from '../types';
import type { PlayerProps } from './Watch';
import { lower, pickVariant } from './logic';

type AppleVideo = HTMLVideoElement & { webkitEnterFullscreen?: () => void };
/** Lecteur NAMI pour les fichiers vidéo ouverts. */
export function FilePlayer(p: PlayerProps) {
  const list = p.source.variants!, v = useRef<AppleVideo>(null), box = useRef<HTMLDivElement>(null), cb = useRef(p);
  cb.current = p;
  const [q, setQ] = useState<'auto' | number>('auto'), [cur, setCur] = useState<Variant>(() => pickVariant(list, 720));
  const [on, setOn] = useState(false), [t, setT] = useState(p.start), [d, setD] = useState(0), [buf, setBuf] = useState(true), [ui, setUi] = useState(true), [menu, setMenu] = useState(false);
  const at = useRef(p.start), stalls = useRef<number[]>([]), hide = useRef(0), ready = useRef(false), wants = useRef(true);
  const show = useCallback(() => { setUi(true); clearTimeout(hide.current); hide.current = window.setTimeout(() => { if (!v.current?.paused) setUi(false); }, 3200); }, []);
  const skip = useCallback((n: number) => { const x = v.current; if (x && x.duration) { x.currentTime = Math.min(x.duration - 0.5, Math.max(0, x.currentTime + n)); show(); } }, [show]);
  const toggle = () => { const x = v.current!; if (x.paused) { wants.current = true; x.play().catch(() => {}); } else { wants.current = false; x.pause(); } show(); };
  useEffect(() => {
    p.control.current = { skip };
    const ms = navigator.mediaSession;
    if (ms && 'MediaMetadata' in window) {
      ms.metadata = new MediaMetadata({ title: p.title, artist: p.sub, artwork: p.poster ? [{ src: p.poster }] : [] });
      ms.setActionHandler('seekbackward', () => skip(-10)); ms.setActionHandler('seekforward', () => skip(10));
    }
    const keys = (e: KeyboardEvent) => { if (e.target instanceof HTMLInputElement) return; if (e.key === 'ArrowLeft') skip(-10); else if (e.key === 'ArrowRight') skip(10); else if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); toggle(); } };
    addEventListener('keydown', keys);
    return () => { removeEventListener('keydown', keys); clearTimeout(hide.current); p.control.current = null; if (ms) { ms.metadata = null; ms.setActionHandler('seekbackward', null); ms.setActionHandler('seekforward', null); } };
  }, [skip]); // eslint-disable-line react-hooks/exhaustive-deps
  // Une source muette pendant 20 s est considérée comme en panne.
  useEffect(() => {
    ready.current = false; setBuf(true);
    const x = setTimeout(() => { if (!ready.current) cb.current.onFail(); }, 20000);
    return () => clearTimeout(x);
  }, [cur.url]);
  useEffect(() => { const x = v.current!; return () => { x.pause(); x.removeAttribute('src'); x.load(); }; }, []);
  const change = (x: Variant) => { if (x.url !== cur.url) { at.current = v.current?.currentTime || at.current; setCur(x); } };
  const waiting = () => {
    setBuf(true);
    if (!ready.current || q !== 'auto' || v.current?.seeking) return;
    const n = Date.now(); stalls.current = [...stalls.current.filter(x => n - x < 60000), n];
    const less = lower(list, cur);
    if (stalls.current.length >= 3 && less) { stalls.current = []; change(less); toast(`Connexion lente : passage en ${less.label}.`); }
  };
  const full = () => {
    const el = box.current!, x = v.current!;
    if (document.fullscreenElement) document.exitFullscreen();
    else if (el.requestFullscreen) el.requestFullscreen().catch(() => x.webkitEnterFullscreen?.());
    else x.webkitEnterFullscreen?.(); // iPhone : lecteur plein écran d'iOS
  };
  return <div className={`stage player ${ui || !on ? 'ui' : ''}`} ref={box} onPointerMove={e => { if (e.pointerType === 'mouse') show(); }}>
    <video ref={v} src={cur.url} poster={p.poster} playsInline autoPlay preload="metadata"
      onClick={() => ui && on ? setUi(false) : show()}
      onLoadedMetadata={e => { ready.current = true; const x = e.currentTarget; setD(x.duration); if (at.current > 0 && at.current < x.duration - 5) x.currentTime = at.current; if (wants.current) x.play().catch(() => setBuf(false)); }}
      onPlaying={() => { setOn(true); setBuf(false); show(); }} onCanPlay={() => setBuf(false)} onWaiting={waiting}
      onPause={e => { setOn(false); cb.current.onTime(e.currentTarget.currentTime, e.currentTarget.duration || 0, true); }}
      onTimeUpdate={e => { const x = e.currentTarget; if (!ready.current || x.seeking) return; at.current = x.currentTime; setT(x.currentTime); cb.current.onTime(x.currentTime, x.duration || 0); }}
      onEnded={e => { cb.current.onTime(e.currentTarget.duration, e.currentTarget.duration, true); if (document.fullscreenElement) document.exitFullscreen(); cb.current.onEnd(); }}
      onError={() => { if (v.current?.getAttribute('src')) cb.current.onFail(); }} />
    {buf && <span className="spin" role="status" aria-label="Chargement de la vidéo" />}
    <div className="ctl">
      <div className="mid"><button aria-label="Reculer de 10 secondes" onClick={() => skip(-10)}><Skip10 back /></button>
        <button className="pp" aria-label={on ? 'Pause' : 'Lecture'} onClick={toggle}><Icon n={on ? 'pause' : 'play'} size={40} fill={!on} /></button>
        <button aria-label="Avancer de 10 secondes" onClick={() => skip(10)}><Skip10 /></button></div>
      <div className="bar"><span>{clock(t)}</span><input type="range" aria-label="Position" aria-valuetext={clock(t)} min={0} max={d || 1} step={1} value={t} style={{ '--p': `${d ? t / d * 100 : 0}%` } as React.CSSProperties} onChange={e => { const x = +e.target.value; setT(x); if (v.current) v.current.currentTime = x; show(); }} /><span>{clock(d)}</span>
        {list.length > 1 && <button aria-expanded={menu} aria-label="Qualité" onClick={() => { setMenu(!menu); show(); }}>{q === 'auto' ? 'Auto' : cur.label}</button>}
        <button aria-label="Plein écran" onClick={full}><Icon n="full" /></button></div>
      {menu && <div className="menu" role="group" aria-label="Qualité"><button aria-pressed={q === 'auto'} onClick={() => { setQ('auto'); change(pickVariant(list, 720)); setMenu(false); }}>Auto ({cur.label})</button>
        {[...list].sort((a, b) => b.height - a.height).map(x => <button key={x.url} aria-pressed={q === x.height} onClick={() => { setQ(x.height); change(x); setMenu(false); }}>{x.label}</button>)}</div>}
    </div>
  </div>;
}
