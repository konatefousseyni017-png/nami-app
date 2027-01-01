/** Internet Archive : fichiers ouverts, contrôlés chaque jour par une lecture partielle réelle. */
import { get, report, today } from './net.mjs';

/** Un film en format large (1920 × 804) reste du 1080p. */
export const quality = f => { const h = Math.max(+f.height || 240, (+f.width || 0) * 9 / 16); return [2160, 1440, 1080, 720, 480, 360].find(x => h >= x * 0.93) ?? 240; };
const path = (id, name) => `https://archive.org/download/${id}/${name.split('/').map(encodeURIComponent).join('/')}`;
const subLang = n => /[._-](fr|fre|fra|french)\b/i.test(n) ? 'Français' : /[._-](en|eng|english)\b/i.test(n) ? 'Anglais' : undefined;
const meta = new Map();
const item = id => meta.get(id) ?? meta.set(id, (async () => {
  const r = await get(`https://archive.org/metadata/${encodeURIComponent(id)}`);
  return { status: r.status, d: r.ok ? await r.json() : undefined };
})()).get(id);

/** ref = « identifiant » ou « identifiant#partie du nom du fichier ». */
export async function archive(ref, previous) {
  const cut = ref.indexOf('#'), id = cut < 0 ? ref : ref.slice(0, cut), pick = cut < 0 ? '' : ref.slice(cut + 1);
  const { status, d } = await item(id);
  if (!d) { if (status === 0 && previous) { report.conservées.push(ref); return previous; } report.retirées.push(`${ref} (${status})`); return; }
  const m = d.metadata;
  if (!m || d.is_dark || m['access-restricted-item']) { report.retirées.push(`${ref} (retiré)`); return; }
  let files = d.files.filter(f => /\.(mp4|m4v)$/i.test(f.name) && /264|mpeg4/i.test(f.format) && +f.size > 5e5 && +f.size < 3.9e9);
  if (pick) files = files.filter(f => f.name.includes(pick));
  const byH = new Map();
  for (const f of files.sort((a, b) => a.size - b.size)) { const h = quality(f); if (!byH.has(h)) byH.set(h, f); }
  const variants = [];
  for (const [h, f] of byH) {
    const url = path(id, f.name);
    const t = await get(url, { headers: { Range: 'bytes=0-1023' }, redirect: process.env.NAMI_NO_NODES ? 'manual' : 'follow' });
    // Dans un réseau restreint, la redirection vers le serveur de stockage suffit comme preuve.
    if (t.status === 206 || (process.env.NAMI_NO_NODES && t.status === 302)) variants.push({ label: `${h}p`, height: h, url, size: +f.size });
    await t.body?.cancel?.();
  }
  if (!variants.length) { report.retirées.push(`${ref} (aucun fichier lisible)`); return; }
  const lic = m.licenseurl ?? '', main = files[0], stem = main.name.replace(/\.[^.]+$/, '').replace(/(\.ia|_512kb)$/, '');
  const shots = d.files.filter(f => /\.thumbs\/.*\.jpg$/i.test(f.name) && f.name.includes(stem.slice(0, 40)));
  // L'image la plus lourde est la plus détaillée : les cartons de texte et les fondus au noir sont légers.
  const shot = shots.slice(Math.floor(shots.length * 0.1), Math.ceil(shots.length * 0.7)).sort((a, b) => b.size - a.size)[0];
  const subs = d.files.filter(f => /\.(srt|vtt)$/i.test(f.name) && subLang(f.name)).slice(0, 4).map(f => ({ label: subLang(f.name), url: path(id, f.name) }));
  return {
    thumb: shot && path(id, shot.name),
    // Une vraie affiche a été déposée avec la vidéo ; sinon le site n'a qu'une vignette prise au hasard.
    cover: d.files.some(f => f.source === 'original' && /\.(jpe?g|png)$/i.test(f.name) && !/\.thumbs\/|_thumb/.test(f.name)),
    duration: Math.round(Math.max(...files.map(f => +f.length || 0))) || undefined,
    source: {
      id: `ia-${ref}`, provider: 'archive', type: 'file', variants: variants.sort((a, b) => a.height - b.height), ...(subs.length ? { subs } : {}),
      licence: /by-/.test(lic) || /\/by\//.test(lic) ? `Creative Commons ${lic.match(/licenses\/([\w-]+)/)[1].toUpperCase()}` : 'Domaine public', checkedAt: today,
    },
  };
}
