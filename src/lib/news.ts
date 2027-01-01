import { statusOf } from '../metadata/catalog';
import { findFree, freeTitles } from '../streaming/free';
import { active, getState, notifyUser, setState, type Alert, type State } from './store';
import type { Title } from '../types';

type Seen = State['seen'][string];
/** Compare deux états d'un titre suivi et dit ce qui est nouveau. La première visite ne déclenche rien. */
export function changes(old: Seen | undefined, now: Seen, playable: boolean): [Alert, string][] {
  const out: [Alert, string][] = [];
  if (!old) return out;
  if (now.season && old.season && now.season > old.season) out.push(['season', `Saison ${now.season} commencée`]);
  else if (now.n && old.n && now.n > old.n) out.push(['episode', `Épisode ${now.n} ${playable ? 'à regarder dans NAMI' : 'diffusé'}`]);
  const more = now.sequels?.find(x => old.sequels && !old.sequels.includes(x));
  if (more) out.push(['season', 'Une suite est sortie']);
  if (now.langs?.includes('VF') && old.langs && !old.langs.includes('VF')) out.push(['vf', 'Version française ajoutée']);
  if (now.film && old.film === false) out.push(['film', 'À regarder dès maintenant dans NAMI']);
  return out;
}
/** À l'ouverture, au plus toutes les 3 h : nouveautés des titres suivis et des films en favoris. */
export async function checkNews(force = false): Promise<number> {
  const s = getState();
  if (!navigator.onLine || (!force && Date.now() - s.lastCheck < 3 * 3600e3)) return 0;
  setState(() => ({ lastCheck: Date.now() }));
  const follow = active(s.follow).map(x => x.t).slice(0, 60), films = active(s.fav).map(x => x.t).filter(t => t.kind === 'film'), free = await freeTitles(), state = new Map<string, { t: Title; now: Seen; playable: boolean }>();
  for (const t of films) state.set(t.id, { t, now: { film: free.some(f => f.id === t.id) || !!findFree(free, t) }, playable: true });
  for (const t of follow) { const f = free.find(x => x.id === t.id) ?? findFree(free, t); state.set(t.id, { t, now: { ...state.get(t.id)?.now, ...(f ? { n: f.lastEp, langs: f.langs } : { langs: [] }) }, playable: !!f }); }
  for (const x of await statusOf(follow).catch(() => [])) { const o = state.get(x.id); if (o && !o.playable) o.now = { ...o.now, n: x.aired || undefined, season: x.season, sequels: x.sequels }; }
  let found = 0;
  const tell = async (kind: Alert, t: Title, text: string) => {
    if (!getState().settings.alerts[kind]) return;
    found++;
    setState(x => ({ news: [{ id: `${t.id}-${kind}`, t, text, at: Date.now() }, ...x.news.filter(n => n.id !== `${t.id}-${kind}`)].slice(0, 40) }));
    await notifyUser(t.title, text, `/titre/${t.id}`);
  };
  for (const [id, { t, now, playable }] of state) {
    const old = getState().seen[id];
    setState(x => ({ seen: { ...x.seen, [id]: { ...old, ...Object.fromEntries(Object.entries(now).filter(([, v]) => v !== undefined)) } } }));
    for (const [k, text] of changes(old, now, playable)) await tell(k, t, text);
  }
  // Une série laissée de côté depuis 3 à 30 jours : un seul rappel par pause.
  const last = active(getState().progress).find(p => !p.hand && !p.done && p.pos > 60), idle = last ? (Date.now() - last.at) / 864e5 : 0;
  if (last && idle > 3 && idle < 30 && (getState().seen[last.t.id]?.nudged ?? 0) < last.at) {
    setState(x => ({ seen: { ...x.seen, [last.t.id]: { ...x.seen[last.t.id], nudged: Date.now() } } }));
    await tell('resume', last.t, `Reprendre : ${last.ep}`);
  }
  (navigator as { setAppBadge?: (n: number) => Promise<void> }).setAppBadge?.(getState().news.length).catch(() => {});
  return found;
}
