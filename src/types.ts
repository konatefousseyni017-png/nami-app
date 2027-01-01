export type Kind = 'film' | 'serie' | 'anime';
export type Lang = 'VF' | 'VOSTFR' | 'VO' | 'VA' | 'MUET';
/** app = lisible dans NAMI ; externe = gratuit chez un diffuseur officiel ; absent = simple fiche. */
export type Free = 'app' | 'externe';

export interface Title {
  id: string;
  kind: Kind;
  title: string;
  original?: string;
  poster?: string;
  backdrop?: string;
  overview?: string;
  overviewLang?: 'fr' | 'en';
  genres: string[];
  year?: number;
  date?: string;
  rating?: number;
  popularity?: number;
  episodes?: number;
  free?: Free;
}

export interface Variant { label: string; height: number; url: string; size?: number }

export interface Source {
  id: string;
  provider: 'archive' | 'commons' | 'youtube' | 'onf';
  name: string;
  type: 'file' | 'youtube' | 'iframe';
  lang: Lang;
  page: string;
  licence: string;
  variants?: Variant[];
  youtubeId?: string;
  embed?: string;
  downloadable?: boolean;
  checkedAt?: string;
}

export interface Episode { n: number; title: string; duration?: number; sources: Source[] }
export interface Season { n: number; name: string; episodes: Episode[] }
export interface FreeTitle extends Title { seasons: Season[]; credit?: string; aliases?: string[] }
export interface FreeCatalog { generatedAt: string; titles: FreeTitle[] }

export interface Provider { name: string; logo?: string; url?: string }
export interface Details extends Title {
  trailer?: string;
  runtime?: number;
  status?: string;
  cast?: string[];
  seasonsInfo?: { n: number; name: string; count: number }[];
  similar?: Title[];
  providers?: { link?: string; free: Provider[]; paid: Provider[]; verifiedCanada: boolean };
  freeTitle?: FreeTitle;
}
export interface EpisodeInfo { n: number; title: string; date?: string; overview?: string }
