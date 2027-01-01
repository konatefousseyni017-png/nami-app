export const norm = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe').replace(/[×]/g, 'x').replace(/[^a-z0-9\u3040-\u9fff]+/g, ' ').trim();

function distance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++)
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = row;
  }
  return prev[b.length];
}

/** Score de 0 à 1 : insensible aux accents, tolérant aux fautes de frappe et à la saisie partielle. */
export function match(query: string, text: string): number {
  const q = norm(query), t = norm(text);
  if (!q || !t) return 0;
  if (t === q) return 1;
  if (t.startsWith(q)) return 0.95;
  if (` ${t}`.includes(` ${q}`)) return 0.88;
  if (q.length > 3 && t.includes(q)) return 0.8;
  const words = t.split(' ');
  let total = 0;
  for (const w of q.split(' ')) {
    let best = 0;
    for (const x of words) {
      if (x.startsWith(w)) { best = 1; break; }
      if (w.length < 4) continue;
      const allowed = w.length > 7 ? 2 : 1;
      const d = Math.min(distance(w, x), distance(w, x.slice(0, w.length)));
      if (d <= allowed) best = Math.max(best, 1 - d / w.length);
    }
    if (!best) return 0;
    total += best;
  }
  return (total / q.split(' ').length) * 0.8;
}

export const clock = (s: number) => {
  if (!Number.isFinite(s) || s < 0) s = 0;
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = Math.floor(s % 60);
  return (h ? `${h}:${String(m).padStart(2, '0')}` : `${m}`) + `:${String(x).padStart(2, '0')}`;
};
export const mb = (n: number) => n > 1e9 ? `${(n / 1e9).toFixed(1).replace('.', ',')} Go` : n > 1e6 || !n ? `${Math.round(n / 1e6)} Mo` : `${Math.max(1, Math.round(n / 1e3))} ko`;
export const frDate = (d?: string) => {
  if (!d) return '';
  const x = new Date(d.length === 10 ? d + 'T12:00:00' : d);
  return Number.isNaN(+x) ? '' : x.toLocaleDateString('fr-CA', { day: 'numeric', month: 'long', year: 'numeric' });
};
/** Toutes les heures de sortie sont données à l'heure de Montréal, où que soit le téléphone. */
export const TZ = 'America/Toronto';
export const dayKey = (ms: number) => new Date(ms).toLocaleDateString('en-CA', { timeZone: TZ });
export const hour = (ms: number) => new Date(ms).toLocaleTimeString('fr-CA', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
export const dayName = (ms: number, o: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }) => new Date(ms).toLocaleDateString('fr-CA', { timeZone: TZ, ...o });
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const note = (n: number) => n.toFixed(1).replace('.', ',');
export const kindLabel = { film: 'Film', serie: 'Série', anime: 'Animé' } as const;
export const langLabel = { VF: 'VF', VOSTFR: 'VOSTFR', VO: 'VO', VA: 'Anglais', MUET: 'Sans paroles' } as const;
/** Devine l'épisode, la saison et la langue d'un fichier d'après son nom. */
export function guessFile(name: string) {
  const s = name.replace(/\.[^.]+$/, '').replace(/[._]/g, ' ');
  const m = /s(\d{1,2})\s*e(?:p)?\s*(\d{1,4})/i.exec(s) ?? /saison\s*(\d{1,2}).*?(?:é|e)p(?:isode)?\s*(\d{1,4})/i.exec(s);
  const e = m ? +m[2] : +(/(?:\bé|\be)p(?:isode)?\s*(\d{1,4})\b/i.exec(s) ?? /(?:^|[\s\-#])(?!(?:19|20)\d\d\b)(\d{1,4})(?=\s*(?:$|[\s\-[(]|v\d))(?!\s*(?:p|bit)\b)/i.exec(s) ?? [0, 0])[1];
  return { s: m ? +m[1] : 1, e: e || undefined, lang: /vostfr|\bvost\b/i.test(s) ? 'VOSTFR' as const : /\b(vf|vff|vfq|truefrench|french)\b/i.test(s) ? 'VF' as const : 'VO' as const };
}
/** SRT vers WebVTT, seul format de sous-titres lu par Safari. */
export const toVtt = (s: string) => /^\uFEFF?WEBVTT/.test(s) ? s : `WEBVTT\n\n${s.replace(/^\uFEFF/, '').replace(/\r/g, '').replace(/(\d\d:\d\d:\d\d),(\d{3})/g, '$1.$2')}`;
