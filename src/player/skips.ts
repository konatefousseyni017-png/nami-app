import { getJSON } from '../lib/http';
import type { Skip } from './logic';
/** Minutages des génériques d'animés, partagés par la communauté AniSkip. Aucun minutage connu : aucun bouton. */
export async function skips(id: string, ep: number): Promise<Skip[]> {
  if (!id.startsWith('mal-')) return [];
  const r = await getJSON<{ found: boolean; results?: { interval: { startTime: number; endTime: number }; skipType: 'op' | 'ed' }[] }>(`https://api.aniskip.com/v2/skip-times/${id.slice(4)}/${ep}?types[]=op&types[]=ed&episodeLength=0`, { ttl: 10080 }).catch(() => undefined);
  return r?.results?.map(x => ({ type: x.skipType, from: x.interval.startTime, to: x.interval.endTime })) ?? [];
}
