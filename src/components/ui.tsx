import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Lang, Title } from '../types';
import { kindLabel, note } from '../lib/text';
import { Icon } from './Icon';

const SHORT: Record<Lang, string> = { VF: 'VF', VOSTFR: 'VOSTFR', VO: 'VO', VA: 'VA', MUET: 'Muet' };
/** Présent seulement quand la vidéo se lit dans NAMI, avec sa vraie langue. */
export const Badge = ({ t }: { t: Pick<Title, 'free' | 'langs'> }) =>
  t.free ? <span className="badge"><svg width="9" height="10" viewBox="0 0 9 10" aria-hidden="true"><path d="M0 0v10l9-5z" fill="currentColor" /></svg>{t.langs?.length ? SHORT[t.langs[0]] : 'NAMI'}</span> : null;
const recent = (t: Title) => t.date ? Date.now() - +new Date(t.date) < 45 * 864e5 && Date.now() > +new Date(t.date) : false;

export function Art({ src, alt, className = '', logo }: { src?: string; alt: string; className?: string; logo?: boolean }) {
  const [bad, setBad] = useState(0), [ok, setOk] = useState(false);
  useEffect(() => { setBad(0); }, [src]);
  // Une image refusée est redemandée une fois, un peu plus tard.
  useEffect(() => { if (bad !== 1) return; const t = setTimeout(() => setBad(2), 5000); return () => clearTimeout(t); }, [bad]);
  const shown = src && bad !== 1 && bad !== 3;
  return <span className={`art ${className} ${ok && shown ? 'ok' : ''} ${logo && shown ? 'logo' : ''}`}>
    {shown && <img src={src} alt={alt} loading="lazy" decoding="async" onLoad={() => setOk(true)} onError={() => setBad(b => b + 1)} />}{(!shown || logo) && <span className="noart" aria-hidden={shown ? 'true' : undefined}>{alt}</span>}
  </span>;
}
export function Poster({ t, rank, corner, sub }: { t: Title; rank?: number; corner?: string; sub?: string }) {
  const last = corner ?? (t.lastEp && t.kind !== 'film' ? `Ép. ${t.lastEp}` : undefined);
  return <Link to={`/titre/${t.id}`} className="poster">
    <span className="frame">
      <Art src={t.poster} alt={t.title} logo={t.logo} />
      <Badge t={t} />
      {recent(t) && <span className="new">Nouveau</span>}
      {rank && <span className={`rank r${rank}`}>{rank}</span>}
      {(last || t.rating) && <span className="corner">{last}{t.rating ? <b>{note(t.rating)}</b> : null}</span>}
    </span>
    <span className="name">{t.title}</span>
    <span className="sub">{sub ?? [kindLabel[t.kind], t.year].filter(Boolean).join(' · ')}</span>
  </Link>;
}
export const Grid = ({ items, ranked, subs }: { items: Title[]; ranked?: boolean; subs?: (t: Title) => string | undefined }) =>
  <div className="grid">{items.map((t, i) => <Poster key={t.id} t={t} rank={ranked ? i + 1 : undefined} sub={subs?.(t)} />)}</div>;
export const Rail = ({ children }: { children: ReactNode }) => <div className="rail">{children}</div>;
export const Skeleton = ({ n = 6, rail }: { n?: number; rail?: boolean }) =>
  <div className={rail ? 'rail' : 'grid'} role="status" aria-label="Chargement">{Array.from({ length: n }, (_, i) => <div key={i} className="poster"><span className="frame skel" /><span className="name skel line" /></div>)}</div>;
export const Problem = ({ text, retry }: { text: string; retry?: () => void }) =>
  <div className="problem" role="alert"><p>{text}</p>{retry && <button className="btn ghost" onClick={retry}>Réessayer</button>}</div>;
export const Empty = ({ title, children }: { title: string; children?: ReactNode }) =>
  <div className="empty"><svg width="72" height="34" viewBox="0 0 72 34" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"><path d="M4 12c11 0 11-8 21-8s11 8 22 8 11-8 21-8M4 28c11 0 11-8 21-8s11 8 22 8 11-8 21-8" /></svg><h2>{title}</h2><div>{children}</div></div>;
export const Section = ({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) =>
  <section className="section"><header><h2>{title}</h2>{action}</header>{children}</section>;
export function Chips<T extends string>({ items, value, onChange, label }: { items: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void; label: string }) {
  return <div className="chips" role="group" aria-label={label}>{items.map(([v, n]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{n}</button>)}</div>;
}
export function Head({ title, children }: { title: string; children?: ReactNode }) {
  const go = useNavigate();
  return <header className="head"><button className="round" aria-label="Retour" onClick={() => history.length > 1 ? go(-1) : go('/')}><Icon n="back" /></button><h1>{title}</h1>{children}</header>;
}
export const Switch = ({ on, set, title, text }: { on: boolean; set: (v: boolean) => void; title: string; text?: string }) =>
  <label className="switch"><span><b>{title}</b>{text && <small>{text}</small>}</span><input type="checkbox" role="switch" checked={on} onChange={e => set(e.target.checked)} /></label>;

/** Appelle `f` quand l'élément approche de l'écran : rien n'est demandé au réseau avant d'être utile. */
export function useNear<T extends Element>(f: () => void, on = true, margin = '700px') {
  const ref = useRef<T>(null), cb = useRef(f);
  cb.current = f;
  useEffect(() => {
    if (!on || !ref.current) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) cb.current(); }, { rootMargin: margin });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [on, margin]);
  return ref;
}
/** Une panne d'affichage laisse toujours une page et un bouton, jamais un écran blanc. */
export class Safe extends Component<{ children: ReactNode }, { bad: boolean }> {
  state = { bad: false };
  static getDerivedStateFromError = () => ({ bad: true });
  render() {
    return this.state.bad ? <div className="empty tall-empty"><h2>Cette page a rencontré un problème</h2><div>Tes listes et ta progression sont intactes.</div><button className="btn main" onClick={() => { location.hash = '#/'; location.reload(); }}>Revenir à l’accueil</button></div> : this.props.children;
  }
}
let push: (m: string) => void = () => {};
export const toast = (m: string) => push(m);
export function Toasts() {
  const [m, set] = useState<{ m: string; id: number }>();
  push = x => set({ m: x, id: Date.now() });
  useEffect(() => { if (!m) return; const t = setTimeout(() => set(undefined), 3600); return () => clearTimeout(t); }, [m]);
  return <div className="toasts" role="status">{m && <div key={m.id}>{m.m}</div>}</div>;
}
