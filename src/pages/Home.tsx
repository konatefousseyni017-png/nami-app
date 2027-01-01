import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { homeRows, type Row, type Tab } from '../api/catalog';
import { Hero } from '../components/Hero';
import { Icon } from '../components/Icon';
import { Art, Grid, Problem, Section, Skeleton } from '../components/ui';
import { recommend } from '../lib/recommend';
import { latestByTitle, useStore } from '../lib/store';
import type { Title } from '../types';

const TABS: [Tab, string][] = [['accueil', 'Pour toi'], ['gratuit', 'Gratuit'], ['anime', 'Animés'], ['film', 'Films'], ['serie', 'Séries']];

export function Home() {
  const [q, setQ] = useSearchParams(), tab = (TABS.find(t => t[0] === q.get('onglet')) ?? TABS[0])[0];
  const [rows, setRows] = useState<(Row | undefined)[]>([]), [turn, setTurn] = useState(0);
  const fav = useStore(s => s.fav), later = useStore(s => s.later), progress = useStore(s => s.progress), key = useStore(s => s.settings.tmdbKey);
  useEffect(() => {
    let on = true;
    const jobs = homeRows(tab);
    setRows(jobs.map(() => undefined));
    jobs.forEach((j, i) => j.then(r => { if (on) setRows(x => x.map((o, n) => n === i ? r : o)); }));
    return () => { on = false; };
  }, [tab, key, turn]);
  useEffect(() => {
    let at = Date.now();
    const back = () => { if (!document.hidden && Date.now() - at > 3600e3) { at = Date.now(); setTurn(t => t + 1); } };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, []);
  const pool = rows.flatMap(r => r?.items ?? []);
  const hero = pickHero(rows);
  const resume = latestByTitle(progress).filter(p => !p.done).slice(0, 10);
  const reco = tab === 'accueil' ? recommend({ fav, later, progress }, pool, 6) : [];
  const empty = rows.length > 0 && rows.every(r => r && !r.items.length);
  return <>
    <div className="sea" />
    <header className="top">
      <Link to="/recherche" className="searchbar"><span>Rechercher un titre</span><Icon n="search" size={22} /></Link>
      <Link to="/historique" className="round" aria-label="Historique"><Icon n="clock" /></Link>
      <Link to="/telechargements" className="round" aria-label="Téléchargements et mes vidéos"><Icon n="down" /></Link>
    </header>
    <div className="tabs" role="tablist">{TABS.map(([v, n]) => <button key={v} role="tab" aria-selected={v === tab} onClick={e => { setQ(v === 'accueil' ? {} : { onglet: v }, { replace: true }); e.currentTarget.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); }}>{n}</button>)}</div>
    {hero.length ? <Hero key={tab} items={hero} /> : !empty && <div className="hero skel" />}
    {tab === 'accueil' && resume.length > 0 && <Section title="Reprendre" action={<Link to="/historique">Tout voir</Link>}>
      <div className="resume">{resume.map(p => <Link key={p.t.id} to={`/lecture/${p.t.id}/${p.s}/${p.e}`}>
        <span className="wide"><Art src={p.t.backdrop ?? p.t.poster} alt={p.t.title} /><b><Icon n="play" size={22} fill /></b><i style={{ width: `${Math.min(100, p.pos / (p.dur || 1) * 100)}%` }} /></span>
        <span className="name">{p.t.title}</span><span className="sub">{p.ep}</span></Link>)}</div>
    </Section>}
    {reco.length >= 3 && <Section title="Recommandé pour toi"><Grid items={reco} /></Section>}
    {rows.map((r, i) => !r ? <Section key={i} title="Chargement…"><Skeleton /></Section>
      : r.error ? <Section key={r.id} title={r.title}><Problem text="Cette rangée n’a pas pu être chargée." retry={() => setTurn(t => t + 1)} /></Section>
      : r.items.length ? <Section key={r.id} title={r.title}><Grid items={r.items} /></Section> : null)}
    {empty && !rows.some(r => r?.error) && <Problem text="Aucun titre dans cet onglet pour le moment." />}
    {!key && rows.every(Boolean) && tab !== 'anime' && <div className="notice"><p>Les fiches de films et de séries récents viennent de TMDB, qui demande une clé personnelle gratuite.</p><Link className="btn ghost" to="/profil">Ajouter ma clé</Link></div>}
  </>;
}
function pickHero(rows: (Row | undefined)[]): Title[] {
  const lists = rows.filter(r => r?.items.length).slice(0, 3).map(r => r!.items), out: Title[] = [];
  for (let i = 0; out.length < 7 && i < 7; i++) for (const l of lists) if (l[i] && out.length < 7 && (l[i].backdrop || l[i].poster) && !out.some(o => o.id === l[i].id)) out.push(l[i]);
  return rows[0] ? out : [];
}
