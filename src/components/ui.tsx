import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Title } from '../types';
import { kindLabel } from '../lib/text';
import { Icon } from './Icon';

export const Badge = ({ free }: { free?: Title['free'] }) =>
  free === 'app' ? <span className="badge app">Gratuit</span> : free === 'externe' ? <span className="badge ext">Gratuit ↗</span> : null;

export function Art({ src, alt, className = '' }: { src?: string; alt: string; className?: string }) {
  const [bad, setBad] = useState(false), [ok, setOk] = useState(false);
  useEffect(() => { setBad(false); }, [src]);
  return <span className={`art ${className} ${ok && !bad ? 'ok' : ''}`}>
    {src && !bad ? <img src={src} alt={alt} loading="lazy" decoding="async" onLoad={() => setOk(true)} onError={() => setBad(true)} /> : <span className="noart">{alt}</span>}
  </span>;
}
export function Poster({ t, rank, sub }: { t: Title; rank?: number; sub?: string }) {
  return <Link to={`/titre/${t.id}`} className="poster">
    <span className="frame">
      <Art src={t.poster} alt={t.title} />
      <Badge free={t.free} />
      {rank && <span className={`rank r${rank}`}>{rank}</span>}
      {t.rating ? <span className="note">{t.rating.toFixed(1).replace('.', ',')}</span> : null}
    </span>
    <span className="name">{t.title}</span>
    <span className="sub">{sub ?? [kindLabel[t.kind], t.year].filter(Boolean).join(' · ')}</span>
  </Link>;
}
export const Grid = ({ items, ranked }: { items: Title[]; ranked?: boolean }) =>
  <div className="grid">{items.map((t, i) => <Poster key={t.id} t={t} rank={ranked ? i + 1 : undefined} />)}</div>;
export const Skeleton = ({ n = 6 }: { n?: number }) =>
  <div className="grid" role="status" aria-label="Chargement">{Array.from({ length: n }, (_, i) => <div key={i} className="poster"><span className="frame skel" /><span className="name skel line" /></div>)}</div>;
export const Problem = ({ text, retry }: { text: string; retry?: () => void }) =>
  <div className="problem" role="alert"><p>{text}</p>{retry && <button className="btn ghost" onClick={retry}>Réessayer</button>}</div>;
export const Empty = ({ title, children }: { title: string; children?: ReactNode }) =>
  <div className="empty"><svg width="72" height="34" viewBox="0 0 72 34" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"><path d="M4 12c11 0 11-8 21-8s11 8 22 8 11-8 21-8M4 28c11 0 11-8 21-8s11 8 22 8 11-8 21-8" /></svg><h2>{title}</h2><div>{children}</div></div>;
export const Section = ({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) =>
  <section className="section"><header><h2>{title}</h2>{action}</header>{children}</section>;
export function Chips<T extends string>({ items, value, onChange, label }: { items: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void; label: string }) {
  return <div className="chips" role="group" aria-label={label}>{items.map(([v, n]) => <button key={v} aria-pressed={v === value} onClick={() => onChange(v)}>{n}</button>)}</div>;
}
export function Head({ title, children }: { title: string; children?: ReactNode }) {
  const go = useNavigate();
  return <header className="head"><button className="round" aria-label="Retour" onClick={() => history.length > 1 ? go(-1) : go('/')}><Icon n="back" /></button><h1>{title}</h1>{children}</header>;
}

let push: (m: string) => void = () => {};
export const toast = (m: string) => push(m);
export function Toasts() {
  const [m, set] = useState<{ m: string; id: number }>();
  push = x => set({ m: x, id: Date.now() });
  useEffect(() => { if (!m) return; const t = setTimeout(() => set(undefined), 3600); return () => clearTimeout(t); }, [m]);
  return <div className="toasts" role="status">{m && <div key={m.id}>{m.m}</div>}</div>;
}
