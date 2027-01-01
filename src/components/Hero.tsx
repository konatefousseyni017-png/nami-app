import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Title } from '../types';
import { kindLabel, note } from '../lib/text';
import { toggle, useStore } from '../lib/store';
import { Icon } from './Icon';
import { Art, Badge, toast } from './ui';

/** Bannière : change toutes les 5 s, s'arrête quand on la touche, hors écran ou en arrière-plan. */
export function Hero({ items }: { items: Title[] }) {
  const box = useRef<HTMLDivElement>(null), [i, setI] = useState(0), held = useRef(0), seen = useRef(true), list = useStore(s => s.list);
  useEffect(() => {
    const el = box.current;
    if (!el || items.length < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const io = new IntersectionObserver(([e]) => { seen.current = e.isIntersecting; }, { threshold: 0.4 });
    io.observe(el);
    const t = setInterval(() => {
      if (document.hidden || !seen.current || Date.now() - held.current < 4500) return;
      const n = (Math.round(el.scrollLeft / el.clientWidth) + 1) % items.length;
      el.scrollTo({ left: n * el.clientWidth, behavior: 'smooth' });
    }, 5000);
    return () => { clearInterval(t); io.disconnect(); };
  }, [items]);
  const hold = () => { held.current = Date.now(); };
  return <div className="hero" aria-roledescription="carrousel" aria-label="À la une">
    <div className="slides" ref={box} onTouchStart={hold} onTouchMove={hold} onWheel={hold} onPointerDown={hold} onFocus={hold}
      onScroll={e => setI(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
      {items.map((t, n) => {
        const on = !!list[t.id] && !list[t.id].off, tab = n === i ? undefined : -1;
        return <div key={t.id} className="slide" aria-hidden={n !== i}>
          {/* Sans image large, l'affiche sert aussi de fond flouté. */}
          <Link to={`/titre/${t.id}`} tabIndex={tab} aria-label={t.title} className="pic">{t.backdrop ? <Art src={t.backdrop} alt="" /> : <><Art src={t.poster} alt="" className="blur" /><Art src={t.poster} alt="" className="side" /></>}</Link>
          <div className={`cap ${t.backdrop ? '' : 'narrow'}`}><strong>{t.title}</strong>
            <span className="line1"><Badge t={t} />{t.rating ? <b className="gold">{note(t.rating)}</b> : null}<span>{[kindLabel[t.kind], t.genres[0], t.year].filter(Boolean).join(' · ')}</span></span>
            <span className="cta"><Link className="btn main" tabIndex={tab} to={t.free ? `/lecture/${t.freeId ?? t.id}/auto/auto` : `/titre/${t.id}`}>{t.free ? <><Icon n="play" size={18} fill />Regarder</> : 'Voir la fiche'}</Link>
              <button className="btn glass" tabIndex={tab} aria-pressed={on} aria-label={on ? `Retirer ${t.title} de ma liste` : `Ajouter ${t.title} à ma liste`} onClick={() => { toggle('list', t); toast(on ? 'Retiré de ta liste.' : 'Ajouté à ta liste.'); }}><Icon n={on ? 'check' : 'plus'} size={20} />Ma liste</button></span></div>
        </div>;
      })}
    </div>
    <div className="dots" aria-hidden="true">{items.map((t, n) => <i key={t.id} className={n === i ? 'on' : ''} />)}</div>
  </div>;
}
