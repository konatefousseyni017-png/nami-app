const P: Record<string, string> = {
  home: 'M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4v-5H9v5H5a1 1 0 0 1-1-1z',
  grid: 'M5 5h5.500v5.500H5zM13.500 5H19v5.500h-5.500zM5 13.500h5.500V19H5zM13.500 13.500H19V19h-5.500z',
  rank: 'M4 20v-7h5v7zM9.500 20V6h5v14zM15 20v-9h5v9z',
  shelf: 'M6 4h12a1 1 0 0 1 1 1v15.500l-7-4.500-7 4.500V5a1 1 0 0 1 1-1z',
  heart: 'M12 20s-7.500-4.600-7.500-10A4.300 4.300 0 0 1 12 7.400 4.300 4.300 0 0 1 19.500 10c0 5.400-7.500 10-7.500 10z',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.500 20.500c.8-3.800 3.700-5.500 7.500-5.500s6.700 1.700 7.500 5.500z',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16.200 16.200 20.500 20.500',
  clock: 'M6 3.500h12A2.500 2.500 0 0 1 20.500 6v12a2.500 2.500 0 0 1-2.500 2.500H6A2.500 2.500 0 0 1 3.500 18V6A2.500 2.500 0 0 1 6 3.500zM12 7.500V12.500l3 2',
  down: 'M6 3.500h12A2.500 2.500 0 0 1 20.500 6v12a2.500 2.500 0 0 1-2.500 2.500H6A2.500 2.500 0 0 1 3.500 18V6A2.500 2.500 0 0 1 6 3.500zM12 7.500v8.500M8.500 12.700 12 16.200l3.500-3.500',
  back: 'M15 5l-7 7 7 7', close: 'M6 6l12 12M18 6 6 18', play: 'M8 5.500v13l10.500-6.500z', pause: 'M8.500 5.500v13M15.500 5.500v13',
  full: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', small: 'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5',
  next: 'M6 6v12l9-6zM18.500 6v12', prev: 'M18 6v12l-9-6zM5.500 6v12', check: 'M5 12.500l4.500 4.500L19 7.500', plus: 'M12 5v14M5 12h14',
  bell: 'M6.500 16V11a5.500 5.500 0 0 1 11 0v5l1.500 1.500H5zM10.500 20.500h3', trash: 'M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13',
  star: 'M12 4l2.400 5.100 5.600.7-4.100 3.800 1.100 5.500L12 16.400 7 19.100l1.100-5.500L4 9.800l5.600-.7z', swap: 'M5 9h13l-3.500-3.500M19 15H6l3.500 3.500',
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM9 19.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
  lock: 'M6.500 11h11v9h-11zM8.500 11V8a3.500 3.500 0 0 1 7 0v3', unlock: 'M6.500 11h11v9h-11zM8.500 11V8a3.500 3.500 0 0 1 6.800-1.200',
  pip: 'M4 5h16v14H4zM12 12h6v5h-6z', airplay: 'M7 17H4V5h16v12h-3M12 15l4.500 5h-9z', rotate: 'M8 3.500h8v17H8zM4 9l-1.500 3L4 15M20 9l1.500 3L20 15',
  week: 'M5 6h14v14H5zM5 10.500h14M9 3.500V8M15 3.500V8', filter: 'M4 6h16M7 12h10M10 18h4', redo: 'M19 12a7 7 0 1 1-2.500-5.400M19 4v4.500h-4.500', later: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.500V12l3 2', film: 'M4 5h16v14H4zM8 5v14M16 5v14M4 12h16',
};
export function Icon({ n, size = 24, fill }: { n: string; size?: number; fill?: boolean }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[n]} /></svg>;
}
/** Avance ou recul de 10 secondes. */
export const Skip10 = ({ back }: { back?: boolean }) => (
  <svg width="38" height="38" viewBox="0 0 38 38" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <g transform={back ? 'matrix(-1 0 0 1 38 0)' : undefined}><path d="M19 6a14 14 0 1 0 14 14M19 1.500 24 6l-5 4.500" /></g>
    <text x="19" y="24.500" textAnchor="middle" fontSize="11.500" fontWeight="700" fill="currentColor" stroke="none">10</text>
  </svg>
);
