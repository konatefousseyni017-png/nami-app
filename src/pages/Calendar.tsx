import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Art, Badge, Chips, Empty, Head, Problem, Skeleton } from '../components/ui';
import { airing } from '../metadata/anime';
import { useAsync } from '../lib/hooks';
import { active, useStore } from '../lib/store';
import { cap, dayKey, dayName, hour } from '../lib/text';

/** Sorties de la semaine, du lundi au dimanche, à l'heure de Montréal. */
export function Calendar() {
  const today = dayKey(Date.now()), [shift, setShift] = useState(0), [mine, setMine] = useState<'tous' | 'moi'>('tous'), [day, setDay] = useState(today);
  const fav = useStore(s => s.fav), list = useStore(s => s.list), follow = useStore(s => s.follow), ids = new Set([...active(fav), ...active(list), ...active(follow)].map(x => x.t.id));
  const days = useMemo(() => { const noon = +new Date(`${today}T17:00:00Z`), back = (new Date(noon).getUTCDay() + 6) % 7; return Array.from({ length: 7 }, (_, i) => noon + (i - back + shift * 7) * 864e5); }, [today, shift]);
  const r = useAsync(() => airing(Math.floor((days[0] - 19 * 3600e3) / 1000), Math.floor((days[6] + 14 * 3600e3) / 1000)), [days]);
  const pick = days.some(d => dayKey(d) === day) ? day : dayKey(days[0]), rows = (r.data ?? []).filter(x => dayKey(x.at) === pick && (mine === 'tous' || ids.has(x.t.id))).sort((a, b) => a.at - b.at);
  return <><div className="sea low" /><Head title="Calendrier des animés" />
    <Chips label="Semaine" items={[['0', 'Cette semaine'], ['1', 'Semaine prochaine']] as const} value={String(shift) as '0'} onChange={v => setShift(+v)} />
    <div className="week" role="group" aria-label="Jour">{days.map(d => { const k = dayKey(d); return <button key={k} aria-pressed={k === pick} className={k === today ? 'today' : ''} onClick={() => setDay(k)}><small>{dayName(d, { weekday: 'short' }).replace('.', '')}</small><b>{dayName(d, { day: 'numeric' })}</b></button>; })}</div>
    <Chips label="Afficher" items={[['tous', 'Tous les animés'], ['moi', 'Ceux que je suis']] as const} value={mine} onChange={setMine} />
    <div className="section"><header><h2>{cap(dayName(days.find(d => dayKey(d) === pick)!))}</h2></header>
      {r.error ? <Problem text={r.error} retry={r.retry} /> : !r.data ? <Skeleton /> : rows.length ? <ul className="rows">{rows.map(x => <li key={`${x.t.id}-${x.ep}`}><Link to={`/titre/${x.t.id}`}><time className={x.at < Date.now() ? 'past' : ''}>{hour(x.at)}</time><Art src={x.t.poster} alt="" /><span><b>{x.t.title}</b><small>Épisode {x.ep}{x.at < Date.now() ? ' · diffusé' : ''}</small></span><Badge t={x.t} /></Link></li>)}</ul>
        : <Empty title="Rien ce jour-là">{mine === 'moi' ? 'Ajoute des animés à tes favoris ou à ta liste pour suivre leurs sorties ici.' : 'Aucune diffusion n’est annoncée.'}</Empty>}
      <p className="fine">Heures de Montréal, d’après la diffusion au Japon annoncée par AniList.</p></div></>;
}
