import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { Art, Chips, Empty, Grid, Head, Section, toast } from '../components/ui';
import { cancelJob, importVideo, listVideos, removeVideo, useJobs, useLibraryVersion } from '../lib/downloads';
import type { LocalVideo } from '../lib/db';
import { active, latestByTitle, removeHistory, useStore } from '../lib/store';
import { clock, frDate, mb } from '../lib/text';

export function Favorites() {
  const [v, set] = useState<'fav' | 'later'>('fav'), data = useStore(s => s[v]), items = active(data).map(x => x.t);
  return <><div className="sea low" /><h1 className="big">Favoris</h1>
    <Chips label="Liste" items={[['fav', 'Favoris'], ['later', 'À regarder plus tard']] as const} value={v} onChange={set} />
    <div className="section">{items.length ? <Grid items={items} /> : <Empty title={v === 'fav' ? 'Aucun favori' : 'Ta liste est vide'}>{v === 'fav' ? 'Ajoute un animé ou une série en favori pour être prévenu des nouveaux épisodes.' : 'Ouvre une fiche et touche « Plus tard » pour la retrouver ici.'}</Empty>}</div></>;
}
export function History() {
  const list = latestByTitle(useStore(s => s.progress));
  return <><div className="sea low" /><Head title="Historique">{list.length > 0 && <button className="link" onClick={() => { if (confirm('Effacer tout l’historique et les positions de lecture ?')) removeHistory(); }}>Tout effacer</button>}</Head>
    {list.length ? <ul className="rows">{list.map(p => <li key={p.t.id}><Link to={`/lecture/${p.t.id}/${p.s}/${p.e}`}><Art src={p.t.poster} alt="" /><span><b>{p.t.title}</b><small>{p.ep}</small><small>{p.done ? 'Terminé' : p.dur ? `${clock(p.pos)} sur ${clock(p.dur)}` : 'Ouvert'} · {frDate(new Date(p.at).toISOString())}</small></span></Link>
      <button className="round" aria-label={`Retirer ${p.t.title} de l’historique`} onClick={() => removeHistory(p.t.id)}><Icon n="close" size={20} /></button></li>)}</ul>
      : <Empty title="Rien à reprendre">Ce que tu regardes apparaîtra ici, à la bonne seconde.</Empty>}</>;
}
export function Downloads() {
  const jobs = useJobs(), version = useLibraryVersion(), [list, set] = useState<LocalVideo[]>(), [room, setRoom] = useState(''), [busy, setBusy] = useState(false), file = useRef<HTMLInputElement>(null);
  useEffect(() => {
    listVideos().then(set, () => { set([]); toast('Le stockage de cet appareil est inaccessible.'); });
    navigator.storage?.estimate?.().then(e => setRoom(e.quota ? `${mb(e.usage ?? 1)} utilisés sur ${mb(e.quota)} accordés` : ''));
  }, [version]);
  const add = async (files: FileList | null) => {
    setBusy(true);
    try { for (const f of files ?? []) await importVideo(f); } catch { toast('Import impossible : espace insuffisant sur l’appareil.'); }
    setBusy(false); if (file.current) file.current.value = '';
  };
  const rows = (k: LocalVideo['kind']) => <ul className="rows">{list!.filter(v => v.kind === k).map(v => <li key={v.id}><Link to={`/lecture/${v.id}/1/1`}>{v.poster ? <Art src={v.poster} alt="" /> : <span className="art film"><Icon n="play" /></span>}<span><b>{v.title}</b><small>{mb(v.size)} · {frDate(new Date(v.addedAt).toISOString())}</small></span></Link>
    <button className="round" aria-label={`Supprimer ${v.title}`} onClick={() => { if (confirm(`Supprimer « ${v.title} » de cet appareil ?`)) removeVideo(v.id); }}><Icon n="trash" size={20} /></button></li>)}</ul>;
  const has = (k: LocalVideo['kind']) => list?.some(v => v.kind === k);
  return <><div className="sea low" /><Head title="Sur cet appareil" />
    <div className="section"><button className="btn main" disabled={busy} onClick={() => file.current?.click()}><Icon n="plus" />{busy ? 'Import en cours…' : 'Importer mes vidéos'}</button><input ref={file} hidden type="file" accept="video/*" multiple onChange={e => add(e.target.files)} />{room && <p className="fine">{room}</p>}</div>
    {jobs.length > 0 && <Section title="En cours"><ul className="rows">{jobs.map(j => <li key={j.id}><span className="job"><b>{j.title}</b><small>{j.error ?? (j.total ? `${mb(j.done)} sur ${mb(j.total)}` : 'Connexion…')}</small>{!j.error && <progress max={j.total || 1} value={j.done} />}</span><button className="round" aria-label="Annuler" onClick={() => cancelJob(j.id)}><Icon n="close" size={20} /></button></li>)}</ul></Section>}
    {has('download') && <Section title="Téléchargements">{rows('download')}</Section>}
    {has('import') && <Section title="Mes vidéos">{rows('import')}</Section>}
    {list && !list.length && !jobs.length && <Empty title="Aucune vidéo enregistrée">La flèche de téléchargement apparaît à côté des épisodes dont la source autorise la copie. Tes propres vidéos restent sur cet appareil.</Empty>}</>;
}
