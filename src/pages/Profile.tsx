import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { Chips, Section, Switch, toast } from '../components/ui';
import { testKey } from '../metadata/tmdb';
import { db } from '../lib/db';
import { knowsWifi } from '../lib/downloads';
import { sync } from '../lib/gist';
import { message, useAsync } from '../lib/hooks';
import { KNOWN } from '../lib/known';
import { checkNews } from '../lib/news';
import { active, exportable, getState, importShared, latestByTitle, setSettings, setState, useStore, type Alert } from '../lib/store';
import { frDate, mb } from '../lib/text';
import { loadFree } from '../streaming/free';
import { useRoom } from './Library';

const ALERTS: [Alert, string, string][] = [['episode', 'Nouvel épisode', 'Des animés et séries dont tu as activé les alertes'], ['season', 'Nouvelle saison ou suite', 'Des mêmes titres'], ['vf', 'Version française', 'Quand une VF s’ajoute dans NAMI'], ['film', 'Film favori disponible', 'Quand il devient lisible dans NAMI'], ['resume', 'Reprendre une série', 'Après trois jours sans la regarder'], ['done', 'Téléchargement terminé', '']];
const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone;
/** Photo réduite à 192 px et gardée sur l'appareil. */
async function shrink(f: File): Promise<string> {
  const b = await createImageBitmap(f), c = document.createElement('canvas'), m = Math.min(b.width, b.height);
  c.width = c.height = 192; c.getContext('2d')!.drawImage(b, (b.width - m) / 2, (b.height - m) / 2, m, m, 0, 0, 192, 192);
  return c.toDataURL('image/jpeg', 0.85);
}
export function Profile() {
  const s = useStore(x => x), set = s.settings, [key, setKey] = useState(set.tmdbKey), [token, setToken] = useState(set.gistToken), [busy, setBusy] = useState(''), [tick, setTick] = useState(0);
  const file = useRef<HTMLInputElement>(null), photo = useRef<HTMLInputElement>(null), cat = useAsync(loadFree, []), room = useRoom(tick);
  const work = async (n: string, f: () => Promise<string>) => { setBusy(n); try { toast(await f()); } catch (e) { toast(message(e)); } setBusy(''); };
  const notify = async (on: boolean) => {
    if (!on) return setSettings({ notify: false });
    if (!('Notification' in window)) return toast('Sur iPhone, installe d’abord NAMI sur l’écran d’accueil.');
    const ok = await Notification.requestPermission() === 'granted';
    setSettings({ notify: ok });
    toast(ok ? 'Notifications activées.' : 'Autorise NAMI dans Réglages › Notifications.');
  };
  const wipe = async () => {
    if (!confirm('Supprimer tes listes, ta progression, tes réglages et les vidéos enregistrées sur cet appareil ?')) return;
    await Promise.all((['http', 'videos', 'parts', 'jobs'] as const).map(x => db.clear(x).catch(() => {})));
    localStorage.clear(); location.hash = '#/'; location.reload();
  };
  // Ouvrir le profil marque les nouveautés comme vues sur l'icône de l'application.
  useEffect(() => { (navigator as { clearAppBadge?: () => Promise<void> }).clearAppBadge?.().catch(() => {}); }, []);
  return <><div className="sea low" /><h1 className="big">Profil</h1>
    <div className="me"><button className="avatar" aria-label="Changer la photo de profil" onClick={() => photo.current?.click()}>{set.avatar ? <img src={set.avatar} alt="" /> : <Icon n="user" size={40} fill />}</button>
      <input ref={photo} hidden type="file" accept="image/*" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) shrink(f).then(avatar => setSettings({ avatar }), () => toast('Cette image ne s’ouvre pas.')); }} />
      <div><input aria-label="Nom d’utilisateur" placeholder="Ton nom" maxLength={30} value={set.name} onChange={e => setSettings({ name: e.target.value })} />{set.avatar && <button className="link" onClick={() => setSettings({ avatar: '' })}>Retirer la photo</button>}</div></div>
    <div className="stats"><Link to="/historique"><b>{latestByTitle(s.progress).length}</b>regardés</Link><Link to="/bibliotheque?vue=fav"><b>{active(s.fav).length}</b>favoris</Link><Link to="/bibliotheque?vue=list"><b>{active(s.list).length}</b>ma liste</Link></div>
    {s.news.length > 0 && <Section title="Nouveautés" action={<button onClick={() => setState(() => ({ news: [] }))}>Tout marquer vu</button>}><ul className="rows">{s.news.map(n => <li key={n.id}><Link to={`/titre/${n.t.id}`}><span><b>{n.t.title}</b><small>{n.text} · {frDate(new Date(n.at).toISOString())}</small></span></Link></li>)}</ul></Section>}
    {!standalone() && <Section title="Installer NAMI sur l’iPhone"><div className="panel"><ol className="steps"><li>Ouvre cette page dans Safari.</li><li>Touche Partager, puis « Sur l’écran d’accueil ».</li><li>Touche Ajouter.</li></ol></div></Section>}
    <Section title="Mes goûts"><div className="panel"><p className="fine">Ils guident tes recommandations, avec ton historique et tes favoris.</p><div className="cloud tastes">{KNOWN.slice(0, 40).map(k => { const on = set.tastes.includes(k.id); return <button key={k.id} aria-pressed={on} onClick={() => setSettings({ tastes: on ? set.tastes.filter(x => x !== k.id) : [...set.tastes, k.id] })}>{k.fr}</button>; })}</div></div></Section>
    <Section title="Lecture"><div className="panel">
      <p className="lab">Langue préférée</p><Chips label="Langue préférée" items={[['VF', 'VF'], ['VOSTFR', 'VOSTFR'], ['VO', 'VO']] as const} value={set.lang === 'VF' || set.lang === 'VOSTFR' ? set.lang : 'VO'} onChange={lang => setSettings({ lang })} />
      <p className="lab">Qualité préférée</p><Chips label="Qualité préférée" items={[['0', 'Automatique'], ['360', '360p'], ['480', '480p'], ['720', '720p'], ['1080', '1080p'], ['1440', '1440p'], ['2160', '4K']]} value={String(set.quality)} onChange={v => setSettings({ quality: +v })} /><p className="fine">Si une vidéo n’existe pas dans cette qualité, NAMI prend la plus proche en dessous.</p>
      <Switch on={set.autoNext} set={autoNext => setSettings({ autoNext })} title="Épisode suivant automatique" text="Enchaîne à la fin de la vidéo" />
      <Switch on={set.oled} set={oled => setSettings({ oled })} title="Noir total" text="Économise la batterie des écrans OLED" />
      {knowsWifi() && <Switch on={set.wifiOnly} set={wifiOnly => setSettings({ wifiOnly })} title="Télécharger en Wi-Fi seulement" />}
      {!knowsWifi() && <p className="fine">Téléchargement en Wi-Fi seulement : ce navigateur ne dit pas à NAMI s’il est en Wi-Fi. Sur iPhone, coupe les données de Safari dans Réglages › Données cellulaires.</p>}
    </div></Section>
    <Section title="Notifications"><div className="panel">
      <Switch on={set.notify} set={notify} title="Alertes de l’iPhone" text="Envoyées à l’ouverture de NAMI, qui n’a pas de serveur pour les envoyer quand elle est fermée" />
      {ALERTS.map(([k, t, x]) => <Switch key={k} on={set.alerts[k]} set={v => setSettings({ alerts: { ...set.alerts, [k]: v } })} title={t} text={x} />)}
      <p className="fine">{active(s.follow).length ? `Alertes actives pour : ${active(s.follow).map(x => x.t.title).join(', ')}.` : 'Touche « Alertes » sur une fiche pour choisir un titre.'} Heures de Montréal.</p>
      <button className="btn ghost" disabled={!!busy} onClick={() => work('news', async () => { const n = await checkNews(true); return n ? `${n} nouveauté${n > 1 ? 's' : ''}.` : 'Rien de nouveau.'; })}>{busy === 'news' ? 'Vérification…' : 'Vérifier maintenant'}</button>
    </div></Section>
    <Section title="Affiches et notes des films"><form className="panel" onSubmit={e => { e.preventDefault(); const k = key.trim(); work('key', async () => {
      if (!k) { setSettings({ tmdbKey: '' }); return 'Clé retirée.'; }
      if (!await testKey(k)) return 'TMDB refuse cette clé. Vérifie que tu l’as copiée en entier.';
      setSettings({ tmdbKey: k }); return 'Clé acceptée : le catalogue TMDB est activé.';
    }); }}>
      <p className="fine">Facultatif. Sans clé, les fiches de films viennent de Wikipédia, souvent sans affiche ni note. Une clé TMDB gratuite les ajoute : crée un compte sur themoviedb.org, puis ouvre Paramètres › API.</p>
      <label className="lab" htmlFor="tmdb">Clé TMDB {set.tmdbKey && <em>active</em>}</label><input id="tmdb" type="password" autoComplete="off" value={key} onChange={e => setKey(e.target.value)} placeholder="Colle ta clé ici" />
      <button className="btn ghost" disabled={!!busy}>{busy === 'key' ? 'Vérification…' : 'Enregistrer'}</button>
    </form></Section>
    <Section title="Sauvegarde et synchronisation"><div className="panel">
      <div className="two"><button className="btn ghost" onClick={async () => {
        const f = new File([JSON.stringify(exportable(getState()))], 'nami-sauvegarde.json', { type: 'application/json' });
        if (navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f] }).catch(() => {}); return; }
        const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      }}>Exporter</button><button className="btn ghost" onClick={() => file.current?.click()}>Importer</button></div>
      <input ref={file} hidden type="file" accept="application/json,.json" onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) work('file', async () => { let data; try { data = JSON.parse(await f.text()); } catch { throw new Error('Ce fichier ne vient pas de NAMI.'); } importShared(data); return 'Données fusionnées.'; }); }} />
      <form onSubmit={e => { e.preventDefault(); setSettings({ gistToken: token.trim() }); if (token.trim()) work('sync', async () => { await sync(); return 'Appareil synchronisé.'; }); }}>
        <label className="lab" htmlFor="gist">Jeton GitHub {s.lastSync > 0 && <em>{frDate(new Date(s.lastSync).toISOString())}</em>}</label><input id="gist" type="password" autoComplete="off" value={token} onChange={e => setToken(e.target.value)} placeholder="Jeton avec l’autorisation « gist »" />
        <p className="fine">Facultatif, pour plusieurs appareils : colle le même jeton sur chacun. Tes listes et positions vont dans un gist non répertorié de ton compte ; toute personne qui en a l’adresse peut le lire.</p>
        <button className="btn ghost" disabled={!!busy}>{busy === 'sync' ? 'Synchronisation…' : 'Synchroniser'}</button></form>
    </div></Section>
    <Section title="Stockage"><div className="panel">{room && <p>{mb(room.used || 1)} utilisés, {mb(room.free)} disponibles pour NAMI.</p>}
      <Link className="btn ghost" to="/telechargements">Gérer les vidéos</Link>
      <button className="btn ghost" disabled={!!busy} onClick={() => work('cache', async () => { await db.clear('http'); for (const k of await caches?.keys() ?? []) if (k.startsWith('nami-aff')) await caches.delete(k); setTick(t => t + 1); return 'Cache vidé : les affiches se rechargeront.'; })}>Vider le cache</button></div></Section>
    <Section title="Confidentialité"><div className="panel"><p className="fine">Aucun compte, aucune publicité, aucune mesure d’audience. Tes listes, ta progression et ta photo restent sur cet appareil. Pour afficher les fiches, NAMI envoie tes recherches à AniList, TVmaze et Wikipédia, et à TMDB si tu as mis une clé.</p><button className="btn danger" onClick={wipe}>Effacer toutes mes données</button></div></Section>
    <Section title="À propos"><div className="panel fine">
      <p>{cat.data ? `${cat.data.titles.length} titres à regarder dans NAMI, vérifiés le ${frDate(cat.data.generatedAt)}.` : cat.error ?? 'Chargement…'}</p>
      <p>L’étiquette ▶ signale une vidéo qui se lit ici, avec sa langue. Sans étiquette, c’est une fiche d’information.</p>
      <p>Lecture : Internet Archive et Office national du film du Canada. Fiches : AniList, Jikan, TVmaze (CC BY-SA), Wikipédia (CC BY-SA). Génériques : AniSkip. Ce produit utilise l’API TMDB, mais n’est ni approuvé ni certifié par TMDB.</p>
    </div></Section></>;
}
