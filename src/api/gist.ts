import { exportable, getState, importShared, setState, type Shared } from '../lib/store';

const FILE = 'nami-sync.json', API = 'https://api.github.com/gists';
async function call(path: string, token: string, init: RequestInit = {}) {
  const r = await fetch(API + path, { ...init, cache: 'no-store', headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' } });
  if (r.status === 401) throw new Error('GitHub refuse ce jeton.');
  if (r.status === 403 || r.status === 404) throw new Error("Ce jeton n'a pas l'autorisation « gist ».");
  if (!r.ok) throw new Error('GitHub ne répond pas.');
  return r.json();
}
/** Lit la copie distante, fusionne par date, renvoie le résultat : aucun appareil n'écrase l'autre. */
export async function sync(): Promise<void> {
  const token = getState().settings.gistToken;
  if (!token) return;
  const all: { id: string; files: Record<string, { raw_url: string; truncated?: boolean }> }[] = await call('?per_page=100', token);
  const mine = all.find(g => g.files[FILE]);
  if (mine) {
    const g = await call(`/${mine.id}`, token), f = g.files[FILE];
    importShared(JSON.parse(f.truncated ? await (await fetch(f.raw_url)).text() : f.content) as Shared);
  }
  const files = { [FILE]: { content: JSON.stringify(exportable(getState())) } };
  await call(mine ? `/${mine.id}` : '', token, { method: mine ? 'PATCH' : 'POST', body: JSON.stringify({ description: 'Synchronisation NAMI', public: false, files }) });
  setState(() => ({ lastSync: Date.now() }));
}
