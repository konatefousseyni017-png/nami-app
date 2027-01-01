import type { ProviderId, Source } from '../types';

/**
 * Services de lecture, séparés des services de fiches (src/metadata).
 * Ajouter une source : un module dans scripts/sources, une ligne ici ; le reste de l'application suit.
 */
export const PROVIDERS: Record<ProviderId, { name: string; download: boolean; frameHost?: string }> = {
  archive: { name: 'Internet Archive', download: true },
  onf: { name: 'ONF', download: false, frameHost: 'www.onf.ca' },
  local: { name: 'Cet appareil', download: false },
};
/** Un lecteur intégré n'est accepté que depuis l'adresse officielle de son éditeur. */
export const trusted = (s: Source) => {
  const p = PROVIDERS[s.provider];
  if (!p) return false;
  if (s.type === 'file') return !!s.variants?.length;
  try { const u = new URL(s.embed!); return u.protocol === 'https:' && u.host === p.frameHost; } catch { return false; }
};
