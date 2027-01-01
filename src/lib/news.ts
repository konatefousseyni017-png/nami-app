import { airedCount } from '../api/catalog';
import { active, getState, setState } from './store';

/** À l'ouverture, au plus toutes les 6 h : cherche les nouveaux épisodes des séries en favoris. */
export async function checkNews(force = false): Promise<number> {
  const s = getState();
  if (!navigator.onLine || (!force && Date.now() - s.lastCheck < 6 * 3600e3)) return 0;
  setState(() => ({ lastCheck: Date.now() }));
  let found = 0;
  for (const { t } of active(s.fav).filter(x => x.t.kind !== 'film').slice(0, 25)) {
    const count = await airedCount(t).catch(() => 0);
    if (!count) continue;
    const old = getState().seen[t.id];
    setState(x => ({ seen: { ...x.seen, [t.id]: Math.max(count, old ?? 0) } }));
    if (old === undefined || count <= old) continue;
    found++;
    setState(x => ({ news: [{ id: `${t.id}-${count}`, t, count, at: Date.now() }, ...x.news.filter(n => n.t.id !== t.id)].slice(0, 30) }));
    if (getState().settings.notify && 'Notification' in window && Notification.permission === 'granted') {
      const reg = await navigator.serviceWorker?.getRegistration();
      await reg?.showNotification(t.title, { body: `Épisode ${count} diffusé`, icon: './icons/icon-192.png', tag: t.id }).catch(() => {});
    }
  }
  return found;
}
