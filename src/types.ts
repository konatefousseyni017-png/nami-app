export type Kind = 'film' | 'serie' | 'anime';
export type Lang = 'VF' | 'VOSTFR' | 'VO' | 'VA' | 'MUET';

/** Fiche de catalogue. Seul `free` dit que la vidéo se lit réellement dans NAMI. */
export interface Title {
  id: string;
  kind: Kind;
  title: string;
  original?: string;
  aliases?: string[];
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
  /** Dernier épisode diffusé. */
  lastEp?: number;
  country?: string;
  director?: string;
  /** L'image est un logo ou une photo large : affichée entière sur un fond. */
  logo?: boolean;
  free?: 'app';
  /** Titre lisible correspondant, quand la fiche vient d'un autre catalogue. */
  freeId?: string;
  langs?: Lang[];
  /** Meilleure qualité lisible, en lignes. */
  quality?: number;
  addedAt?: string;
}

export interface Variant { label: string; height: number; url: string; size?: number }
export interface Subtitle { label: string; url: string }
export type ProviderId = 'archive' | 'onf' | 'local';
export interface Source {
  id: string;
  provider: ProviderId;
  type: 'file' | 'iframe';
  lang: Lang;
  licence: string;
  variants?: Variant[];
  subs?: Subtitle[];
  embed?: string;
  checkedAt?: string;
}
export interface Episode { n: number; title: string; duration?: number; still?: string; sources: Source[] }
export interface Season { n: number; name: string; episodes: Episode[] }
export interface FreeTitle extends Title { seasons: Season[]; credit?: string; runtime?: number }
export interface FreeCatalog { generatedAt: string; titles: FreeTitle[] }

/** Saison, film, OVA… d'une même œuvre. */
export interface Related { id: string; title: string; poster?: string; format: string; year?: number; date?: string; episodes?: number; main: boolean }
export interface Details extends Title {
  runtime?: number;
  status?: string;
  cast?: string[];
  seasonsInfo?: { n: number; name: string; count: number }[];
  similar?: Title[];
  /** Prochain épisode : numéro et horodatage en millisecondes. */
  next?: { ep: number; at: number };
  freeTitle?: FreeTitle;
}
export interface EpisodeInfo { n: number; title: string; date?: string; overview?: string; still?: string }
export interface Airing { t: Title; ep: number; at: number }
