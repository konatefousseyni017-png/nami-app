import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { Art, Chips, Empty, Grid, Head, Section, toast } from '../components/ui';
import { cancelJob, importVideo, pauseJob, removeVideo, resumeJob, useJobs, useVideos } from '../lib/downloads';
import { active, latestByTitle, removeHistory, useStore, type Progress, type State } from '../lib/store';
import { clock, frDate, mb } from '../lib/text';
import type { Title } from '../types';

const VIEWS = [['fav', 'Favoris'], ['list', 'Ma liste'], ['later', 'À regarder plus tard'], ['encours', 'En cours'], ['finis', 'Terminés'], ['historique', 'Historique'], ['telechargements', 'Téléchargements']] as const;
type View = typeof VIEWS[number][0];
/** Un titre est terminé quand tous ses épisodes connus sont vus. */
export function split(p: State['progress']) {
  const by = new Map<string, Progress[]>();
  for (const x of active(p)) by.set(x.t.id, [...by.get(x.t.id) ?? [], x]);
  const over = (l: Progress[]) => l[0].t.kind === 'film' ? !!l[0].done : l.filter(x => x.done).length >= (l[0].t.episodes ?? Infinity), all = [...by.values()];
  return { going: all.filter(l => !over(l)).map(l => l[0].t), done: all.filter(over).map(l => l[0].t) };
}
const NONE: Record<string, [string, string]> = {
  fav: ['Aucun favori', 'Touche le cœur d’une fiche pour la retrouver ici.'], list: ['Ta liste est vide', 'Touche « Ma liste » sur une fiche ou sur la bannière.'], later: ['Rien pour plus tard', 'Touche « Plus tard » sur une fiche.'],
  encours: ['Rien en cours', 'Les titres commencés apparaissent ici.'], finis: ['Rien de terminé', 'Un film vu jusqu’au bout ou une série complète apparaît ici.'],
};
export function Library() {
  const [q, setQ] = useSearchParams(), v = (VIEWS.find(x => x[0] === q.get('vue')) ?? VIEWS[0])[0], s = useStore(x => x), parts = split(s.progress);
  const items: Title[] | undefined = v === 'encours' ? parts.going : v === 'finis' ? parts.done : v === 'fav' || v === 'list' || v === 'later' ? active(s[v]).map(x => x.t) : undefined;
  return <><div className="sea low" /><h1 className="big">Bibliothèque</h1>
    <Chips<View> label="Section" items={VIEWS} value={v} onChange={x => setQ({ vue: x }, { replace: true })} />
    {items ? <div className="section">{items.length ? <Grid items={items} /> : <Empty title={NONE[v][0]}>{NONE[v][1]}</Empty>}</div> : v === 'historique' ? <Past /> : <Files />}</>;
}
function Past() {
  const list = latestByTitle(useStore(s => s.progress));
  return list.length ? <><ul className="rows">{list.map(p => <li key={p.t.id}><Link to={`/lecture/${p.t.id}/${p.s}/${p.e}`}><Art src={p.t.poster} alt={p.t.title} logo={p.t.logo} /><span><b>{p.t.title}</b><small>{p.ep}</small><small>{p.done ? 'Terminé' : p.dur ? `${clock(p.pos)} sur ${clock(p.dur)}` : 'Ouvert'} · {frDate(new Date(p.at).toISOString())}</small></span></Link>
    <button className="round" aria-label={`Retirer ${p.t.title} de l’historique`} onClick={() => removeHistory(p.t.id)}><Icon n="close" size={20} /></button></li>)}</ul>
    <div className="section flat"><button className="btn ghost" onClick={() => { if (confirm('Effacer tout l’historique et les positions de lecture ?')) removeHistory(); }}>Tout effacer</button></div></>
    : <Empty title="Rien à reprendre">Ce que tu regardes apparaîtra ici, à la bonne seconde.</Empty>;
}
export const History = () => <><div className="sea low" /><Head title="Historique" /><Past /></>;
export const Downloads = () => <><div className="sea low" /><Head title="Téléchargements" /><Files /></>;
export function useRoom(dep?: unknown) {
  const [room, set] = useState<{ used: number; free: number }>();
  useEffect(() => { navigator.storage?.estimate?.().then(e => { if (e.quota) set({ used: e.usage ?? 0, free: e.quota - (e.usage ?? 0) }); }).catch(() => {}); }, [dep]);
  return room;
}
function Files() {
  const jobs = useJobs(), list = useVideos(), room = useRoom(list), [busy, setBusy] = useState(false), file = useRef<HTMLInputElement>(null);
  const add = async (files: FileList | null) => {
    setBusy(true);
    try { for (const f of files ?? []) await importVideo(f); } catch { toast('Import impossible : espace insuffisant sur l’appareil.'); }
    setBusy(false); if (file.current) file.current.value = '';
  };
  const rows = (k: 'import' | 'download') => <ul className="rows">{list!.filter(v => v.kind === k).map(v => <li key={v.id}><Link to={v.titleId ? `/lecture/${v.titleId}/${v.s ?? 1}/${v.e ?? 1}` : `/lecture/${v.id}/1/1`}>{v.poster ? <Art src={v.poster} alt="" /> : <span className="art film"><Icon n="film" /></span>}<span><b>{v.t && k === 'import' ? v.t.title : v.title}</b><small>{[v.t && v.t.kind !== 'film' && k === 'import' ? `Saison ${v.s}, épisode ${v.e}` : '', v.quality, mb(v.size), frDate(new Date(v.addedAt).toISOString())].filter(Boolean).join(' · ')}</small></span></Link>
    <button className="round" aria-label={`Supprimer ${v.title}`} onClick={() => { if (confirm(`Supprimer « ${v.title} » de cet appareil ?`)) removeVideo(v.id); }}><Icon n="trash" size={20} /></button></li>)}</ul>;
  const has = (k: 'import' | 'download') => list?.some(v => v.kind === k), STATE = { attente: 'En attente', encours: '', pause: 'En pause', erreur: 'Interrompu' };
  return <>
    {jobs.length > 0 && <Section title="En cours"><ul className="rows">{jobs.map(j => <li key={j.id}><span className="job"><b>{j.title}</b><small>{[j.quality, j.error ?? STATE[j.state], j.total ? `${mb(j.done)} sur ${mb(j.total)}` : j.state === 'encours' ? 'Connexion…' : ''].filter(Boolean).join(' · ')}</small><progress max={j.total || 1} value={j.done} aria-label={`Progression de ${j.title}`} /></span>
      {j.state === 'encours' || j.state === 'attente' ? <button className="round" aria-label="Mettre en pause" onClick={() => pauseJob(j.id)}><Icon n="pause" /></button> : <button className="round" aria-label="Reprendre le téléchargement" onClick={() => resumeJob(j.id)}><Icon n="play" fill /></button>}
      <button className="round" aria-label="Annuler" onClick={() => cancelJob(j.id)}><Icon n="close" size={20} /></button></li>)}</ul></Section>}
    {has('download') && <Section title="Prêts à regarder">{rows('download')}</Section>}
    {has('import') && <Section title="Mes vidéos">{rows('import')}</Section>}
    {list && !list.length && !jobs.length && <Empty title="Aucune vidéo sur cet appareil">Touche l’icône de téléchargement à côté d’un épisode. Seules les sources qui l’autorisent la proposent.</Empty>}
    <div className="section flat"><button className="btn ghost wideb" disabled={busy} onClick={() => file.current?.click()}><Icon n="plus" size={20} />{busy ? 'Copie en cours…' : 'Ajouter mes vidéos'}</button><input ref={file} hidden type="file" accept="video/*" multiple onChange={e => add(e.target.files)} />{room && <p className="fine">{mb(room.used || 1)} utilisés par NAMI, {mb(room.free)} encore disponibles pour l’application.</p>}</div></>;
}
