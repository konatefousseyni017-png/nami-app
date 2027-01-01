import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Title } from '../types';
import { kindLabel } from '../lib/text';
import { Art, Badge } from './ui';

/** Bannière : défile toutes les 6 s, s'arrête quand on la touche, hors écran ou en arrière-plan. */
export function Hero({ items }: { items: Title[] }) {
  const box = useRef<HTMLDivElement>(null), [i, setI] = useState(0), held = useRef(0), seen = useRef(true);
  useEffect(() => {
    const el = box.current;
    if (!el || items.length < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const io = new IntersectionObserver(([e]) => { seen.current = e.isIntersecting; }, { threshold: 0.4 });
    io.observe(el);
    const t = setInterval(() => {
      if (document.hidden || !seen.current || Date.now() - held.current < 8000) return;
      const n = (Math.round(el.scrollLeft / el.clientWidth) + 1) % items.length;
      el.scrollTo({ left: n * el.clientWidth, behavior: 'smooth' });
    }, 6000);
    return () => { clearInterval(t); io.disconnect(); };
  }, [items]);
  const hold = () => { held.current = Date.now(); };
  return <div className="hero" aria-roledescription="carrousel" aria-label="À la une">
    <div className="slides" ref={box} onTouchStart={hold} onWheel={hold} onPointerDown={hold} onFocus={hold}
      onScroll={e => setI(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
      {items.map(t => <Link key={t.id} to={`/titre/${t.id}`} className="slide">
        {/* Sans image large, l'affiche sert aussi de fond flouté. */}
        {t.backdrop ? <Art src={t.backdrop} alt="" /> : <><Art src={t.poster} alt="" className="blur" /><Art src={t.poster} alt="" className="side" /></>}
        <span className={`cap ${t.backdrop ? '' : 'narrow'}`}><Badge free={t.free} /><strong>{t.title}</strong><span>{[kindLabel[t.kind], ...t.genres.slice(0, 2), t.year].filter(Boolean).join(' · ')}</span></span>
      </Link>)}
    </div>
    <div className="dots" aria-hidden="true">{items.map((t, n) => <i key={t.id} className={n === i ? 'on' : ''} />)}</div>
  </div>;
}
