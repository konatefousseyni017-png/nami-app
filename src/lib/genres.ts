/** Un genre français et ses identifiants chez TMDB (films, séries) et Jikan. */
export const GENRES: { name: string; film?: number; serie?: number; anime?: number; hue: number }[] = [
  { name: 'Action', film: 28, serie: 10759, anime: 1, hue: 8 },
  { name: 'Aventure', film: 12, serie: 10759, anime: 2, hue: 38 },
  { name: 'Romance', film: 10749, anime: 22, hue: 335 },
  { name: 'Horreur', film: 27, anime: 14, hue: 275 },
  { name: 'Comédie', film: 35, serie: 35, anime: 4, hue: 50 },
  { name: 'Fantastique', film: 14, serie: 10765, anime: 10, hue: 160 },
  { name: 'Science-fiction', film: 878, serie: 10765, anime: 24, hue: 205 },
  { name: 'Drame', film: 18, serie: 18, anime: 8, hue: 225 },
  { name: 'Mystère', film: 9648, serie: 9648, anime: 7, hue: 250 },
  { name: 'Thriller', film: 53, anime: 41, hue: 355 },
  { name: 'Crime', film: 80, serie: 80, hue: 20 },
  { name: 'Animation', film: 16, serie: 16, hue: 185 },
  { name: 'Documentaire', film: 99, serie: 99, hue: 95 },
  { name: 'Famille', film: 10751, serie: 10751, hue: 75 },
  { name: 'Sport', anime: 30, hue: 120 },
  { name: 'Surnaturel', anime: 37, hue: 290 },
  { name: 'Tranche de vie', anime: 36, hue: 65 },
  { name: 'Histoire', film: 36, hue: 30 },
  { name: 'Guerre', film: 10752, serie: 10768, hue: 15 },
  { name: 'Musique', film: 10402, hue: 310 },
  { name: 'Western', film: 37, serie: 37, hue: 25 },
];
const names = (key: 'film' | 'serie' | 'anime', ids: number[]) =>
  [...new Set(GENRES.filter(g => g[key] && ids.includes(g[key]!)).map(g => g.name))];
export const tmdbGenres = (kind: 'film' | 'serie', ids: number[]) => names(kind, ids);
export const jikanGenres = (ids: number[]) => names('anime', ids);
