import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { loadFree } from '../api/free';
import { sync } from '../api/gist';
import { testKey } from '../api/tmdb';
import { Chips, Section, toast } from '../components/ui';
import { message, useAsync } from '../lib/hooks';
import { checkNews } from '../lib/news';
import { active, exportable, getState, importShared, latestByTitle, setSettings, setState, useStore } from '../lib/store';
import { frDate } from '../lib/text';

const Switch = ({ on, set, title, text }: { on: boolean; set: (v: boolean) => void; title: string; text: string }) =>
  <label className="switch"><span><b>{title}</b><small>{text}</small></span><input type="checkbox" role="switch" checked={on} onChange={e => set(e.target.checked)} /></label>;

export function Profile() {
  const s = useStore(x => x), set = s.settings, [key, setKey] = useState(set.tmdbKey), [token, setToken] = useState(set.gistToken), [busy, setBusy] = useState('');
  const file = useRef<HTMLInputElement>(null), cat = useAsync(loadFree, []);
  const work = async (n: string, f: () => Promise<string>) => { setBusy(n); try { toast(await f()); } catch (e) { toast(message(e)); } setBusy(''); };
  const notify = async (on: boolean) => {
    if (!on) return setSettings({ notify: false });
    if (!('Notification' in window)) return toast('Sur iPhone, installe d’abord NAMI sur l’écran d’accueil.');
    const ok = await Notification.requestPermission() === 'granted';
    setSettings({ notify: ok });
    toast(ok ? 'Notifications activées.' : 'Autorise NAMI dans Réglages › Notifications.');
  };
  return <><div className="sea low" /><h1 className="big">Profil</h1>
    <div className="stats"><Link to="/historique"><b>{latestByTitle(s.progress).length}</b>vus</Link><Link to="/favoris"><b>{active(s.fav).length}</b>favoris</Link><Link to="/favoris"><b>{active(s.later).length}</b>à voir</Link></div>
    {s.news.length > 0 && <Section title="Nouveaux épisodes" action={<button onClick={() => setState(() => ({ news: [] }))}>Tout marquer vu</button>}><ul className="rows">{s.news.map(n => <li key={n.id}><Link to={`/titre/${n.t.id}`}><span><b>{n.t.title}</b><small>Épisode {n.count} · {frDate(new Date(n.at).toISOString())}</small></span></Link></li>)}</ul></Section>}
    <Section title="Lecture"><div className="panel">
      <p className="lab">Langue préférée</p><Chips label="Langue préférée" items={[['VF', 'VF'], ['VOSTFR', 'VOSTFR'], ['VO', 'VO']] as const} value={set.lang === 'MUET' ? 'VO' : set.lang} onChange={lang => setSettings({ lang })} />
      <Switch on={set.autoNext} set={autoNext => setSettings({ autoNext })} title="Épisode suivant automatique" text="Enchaîne à la fin de la vidéo" />
      <Switch on={set.oled} set={oled => setSettings({ oled })} title="Noir total" text="Économise la batterie des écrans OLED, comme celui de l’iPhone 15 Plus" />
    </div></Section>
    <Section title="Nouveaux épisodes"><div className="panel">
      <Switch on={set.notify} set={notify} title="Me prévenir" text="Pour tes animés et séries en favoris, à l’ouverture de NAMI" />
      <button className="btn ghost" disabled={!!busy} onClick={() => work('news', async () => { const n = await checkNews(true); return n ? `${n} titre${n > 1 ? 's ont' : ' a'} de nouveaux épisodes.` : 'Aucun nouvel épisode.'; })}>{busy === 'news' ? 'Vérification…' : 'Vérifier maintenant'}</button>
    </div></Section>
    <Section title="Catalogue de films et séries"><form className="panel" onSubmit={e => { e.preventDefault(); const k = key.trim(); work('key', async () => {
      if (!k) { setSettings({ tmdbKey: '' }); return 'Clé retirée.'; }
      if (!await testKey(k)) return 'TMDB refuse cette clé. Vérifie que tu l’as copiée en entier.';
      setSettings({ tmdbKey: k }); return 'Clé acceptée : le catalogue complet est activé.';
    }); }}>
      <label className="lab" htmlFor="tmdb">Clé TMDB {set.tmdbKey && <em>active</em>}</label><input id="tmdb" type="password" autoComplete="off" value={key} onChange={e => setKey(e.target.value)} placeholder="Colle ta clé API ici" />
      <p className="fine">Gratuite : crée un compte sur <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noreferrer">themoviedb.org</a>, puis ouvre Paramètres › API. Elle reste sur cet appareil.</p>
      <button className="btn ghost" disabled={!!busy}>{busy === 'key' ? 'Vérification…' : 'Enregistrer'}</button>
    </form></Section>
    <Section title="Synchronisation"><div className="panel">
      <form onSubmit={e => { e.preventDefault(); setSettings({ gistToken: token.trim() }); if (token.trim()) work('sync', async () => { await sync(); return 'Appareil synchronisé.'; }); }}>
        <label className="lab" htmlFor="gist">Jeton GitHub {s.lastSync > 0 && <em>{frDate(new Date(s.lastSync).toISOString())}</em>}</label><input id="gist" type="password" autoComplete="off" value={token} onChange={e => setToken(e.target.value)} placeholder="Jeton avec l’autorisation « gist »" />
        <p className="fine">Colle le même jeton sur chaque appareil. <a href="https://github.com/settings/tokens/new?scopes=gist&description=NAMI" target="_blank" rel="noreferrer">Créer un jeton</a> limité à « gist ». Favoris, listes et positions de lecture vont dans un gist non répertorié de ton compte : toute personne qui en a le lien peut le lire.</p>
        <button className="btn ghost" disabled={!!busy}>{busy === 'sync' ? 'Synchronisation…' : 'Synchroniser'}</button></form>
      <p className="lab">Sans compte : par fichier</p>
      <div className="two"><button className="btn ghost" onClick={async () => {
        const f = new File([JSON.stringify(exportable(getState()))], 'nami-sauvegarde.json', { type: 'application/json' });
        if (navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f] }).catch(() => {}); return; }
        const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      }}>Exporter</button><button className="btn ghost" onClick={() => file.current?.click()}>Importer</button></div>
      <input ref={file} hidden type="file" accept="application/json,.json" onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) work('file', async () => { let data; try { data = JSON.parse(await f.text()); } catch { throw new Error('Ce fichier ne vient pas de NAMI.'); } importShared(data); return 'Données fusionnées.'; }); }} />
    </div></Section>
    <Section title="À propos"><div className="panel fine">
      <p>{cat.data ? `${cat.data.titles.length} titres gratuits dans NAMI, vérifiés le ${frDate(cat.data.generatedAt)}.` : cat.error ?? 'Chargement…'}</p>
      <p>NAMI lit seulement des sources ouvertes ou des lecteurs que leurs éditeurs permettent d’intégrer. « Gratuit » se lit ici ; « Gratuit ↗ » s’ouvre chez un diffuseur ; sans étiquette, c’est une fiche de catalogue.</p>
      <p>Ce produit utilise l’API TMDB, mais n’est ni approuvé ni certifié par TMDB. Animés : Jikan, d’après MyAnimeList. Disponibilités : JustWatch.</p>
    </div></Section></>;
}
