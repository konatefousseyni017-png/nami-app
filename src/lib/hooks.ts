import { useCallback, useEffect, useRef, useState } from 'react';

/** Charge, garde le dernier résultat et se rafraîchit au retour dans l'application après une heure. */
export function useAsync<T>(f: () => Promise<T>, deps: unknown[]) {
  const [state, set] = useState<{ data?: T; error?: string; loading: boolean }>({ loading: true });
  const turn = useRef(0), at = useRef(0);
  const run = useCallback((quiet = false) => {
    const mine = ++turn.current;
    at.current = Date.now();
    if (!quiet) set({ loading: true });
    f().then(data => { if (mine === turn.current) set({ data, loading: false }); },
      (e: unknown) => { if (mine === turn.current && !quiet) set({ loading: false, error: message(e) }); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => {
    run();
    const back = () => { if (!document.hidden && Date.now() - at.current > 3600e3) run(true); };
    document.addEventListener('visibilitychange', back);
    return () => { turn.current++; document.removeEventListener('visibilitychange', back); };
  }, [run]);
  return { ...state, retry: () => run() };
}
export function message(e: unknown): string {
  if (!navigator.onLine) return 'Tu es hors connexion.';
  const m = e instanceof Error ? e.message : '';
  if (m === 'HTTP 401') return 'La clé TMDB est refusée. Vérifie-la dans Profil.';
  if (m === 'HTTP 429') return 'Trop de demandes au catalogue. Réessaie dans une minute.';
  return /^[A-ZÀ-Ý].*\.$/.test(m) ? m : 'Le catalogue ne répond pas pour le moment.';
}
export function useDebounced<T>(v: T, ms: number) {
  const [x, set] = useState(v);
  useEffect(() => { const t = setTimeout(() => set(v), ms); return () => clearTimeout(t); }, [v, ms]);
  return x;
}
