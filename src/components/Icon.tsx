const P: Record<string, string> = {
  home: 'M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4v-5H9v5H5a1 1 0 0 1-1-1z',
  grid: 'M5 5h5v5H5zM14 7.5a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M5 16.5a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M14 14h5v5h-5z',
  rank: 'M4 20v-6h4v6M10 20V5h4v15M16 20v-9h4v9',
  heart: 'M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.500 10c0 5.400-7.500 10-7.500 10z',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.500 20.500c.8-3.800 3.700-5.500 7.500-5.500s6.700 1.700 7.500 5.500',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16.200 16.200 20.500 20.500',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.500V12l3 2',
  down: 'M12 4v11M7.500 11 12 15.500 16.500 11M5 20h14',
  back: 'M15 5l-7 7 7 7',
  close: 'M6 6l12 12M18 6 6 18',
  play: 'M8 5.500v13l10.500-6.500z',
  pause: 'M8.500 5.500v13M15.500 5.500v13',
  full: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  next: 'M6 6v12l9-6zM18.500 6v12',
  check: 'M5 12.500l4.500 4.500L19 7.500',
  plus: 'M12 5v14M5 12h14',
  bell: 'M6.500 16V11a5.500 5.500 0 0 1 11 0v5l1.500 1.500H5zM10.500 20.500h3',
  ext: 'M14 5h5v5M19 5l-8 8M17 14v5H5V7h5',
  trash: 'M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13',
  star: 'M12 4l2.400 5.100 5.600.7-4.100 3.800 1.100 5.500L12 16.400 7 19.100l1.100-5.500L4 9.800l5.600-.7z',
  swap: 'M5 9h13l-3.500-3.500M19 15H6l3.500 3.500',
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
