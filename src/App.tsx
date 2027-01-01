import { lazy, Suspense, useEffect } from 'react';
import { NavLink, Route, Routes, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { Icon } from './components/Icon';
import { Safe, Toasts } from './components/ui';
import { prune } from './lib/db';
import { restoreJobs } from './lib/downloads';
import { sync } from './lib/gist';
import { checkNews } from './lib/news';
import { useStore } from './lib/store';
import { Home } from './pages/Home';
const Watch = lazy(() => import('./player/Watch')), Detail = lazy(() => import('./pages/Detail').then(m => ({ default: m.Detail }))), Search = lazy(() => import('./pages/Search').then(m => ({ default: m.Search }))), Profile = lazy(() => import('./pages/Profile').then(m => ({ default: m.Profile }))), Calendar = lazy(() => import('./pages/Calendar').then(m => ({ default: m.Calendar })));
const shelf = (k: 'Library' | 'History' | 'Downloads') => lazy(() => import('./pages/Library').then(m => ({ default: m[k] }))), browse = (k: 'Categories' | 'Ranking' | 'Everything' | 'Playable') => lazy(() => import('./pages/Browse').then(m => ({ default: m[k] })));
const Library = shelf('Library'), History = shelf('History'), Downloads = shelf('Downloads'), Categories = browse('Categories'), Ranking = browse('Ranking'), Everything = browse('Everything'), Playable = browse('Playable');

const NAV = [['/', 'home', 'Accueil'], ['/categories', 'grid', 'Catégories'], ['/classement', 'rank', 'Classement'], ['/bibliotheque', 'shelf', 'Bibliothèque'], ['/profil', 'user', 'Profil']] as const;
const scrolls = new Map<string, number>();

export function App() {
  const at = useLocation(), how = useNavigationType(), go = useNavigate();
  const oled = useStore(s => s.settings.oled), news = useStore(s => s.news.length), watching = at.pathname.startsWith('/lecture');
  useEffect(() => { document.documentElement.classList.toggle('oled', oled); }, [oled]);
  useEffect(() => {
    restoreJobs(); prune().catch(() => {});
    const work = () => { if (!document.hidden) checkNews().catch(() => {}); sync().catch(() => {}); };
    const t = setTimeout(work, 5000);
    const open = (e: MessageEvent) => { if (typeof e.data?.nami === 'string') go(e.data.nami); };
    document.addEventListener('visibilitychange', work); navigator.serviceWorker?.addEventListener('message', open);
    return () => { clearTimeout(t); document.removeEventListener('visibilitychange', work); navigator.serviceWorker?.removeEventListener('message', open); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Retour en arrière : on retrouve sa place dans la page.
  useEffect(() => {
    const y = how === 'POP' ? scrolls.get(at.key) ?? 0 : 0;
    scrollTo(0, y);
    const again = y ? [150, 500].map(ms => setTimeout(() => { if (scrollY < y) scrollTo(0, y); }, ms)) : [];
    const save = () => scrolls.set(at.key, scrollY);
    addEventListener('scroll', save, { passive: true });
    return () => { again.forEach(clearTimeout); removeEventListener('scroll', save); };
  }, [at.key, how]);
  return <>
    <main key={at.pathname} className="page">
      <Safe><Suspense fallback={<div className="sea low" />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/categories" element={<Categories />} /><Route path="/categories/:genre" element={<Categories />} /><Route path="/filtres" element={<Everything />} /><Route path="/regarder" element={<Playable />} />
          <Route path="/classement" element={<Ranking />} /><Route path="/calendrier" element={<Calendar />} />
          <Route path="/bibliotheque" element={<Library />} /><Route path="/favoris" element={<Library />} /><Route path="/historique" element={<History />} /><Route path="/telechargements" element={<Downloads />} />
          <Route path="/profil" element={<Profile />} /><Route path="/recherche" element={<Search />} />
          <Route path="/titre/:id" element={<Detail />} /><Route path="/lecture/:id/:s/:e" element={<Watch />} />
          <Route path="*" element={<Home />} />
        </Routes>
      </Suspense></Safe>
    </main>
    {!watching && <nav className="tabbar" aria-label="Navigation principale">{NAV.map(([to, icon, name]) =>
      <NavLink key={to} to={to} end={to === '/'}><span><Icon n={icon} size={27} fill />{to === '/profil' && news > 0 && <i className="dot" aria-label={`${news} nouveautés`} />}</span>{name}</NavLink>)}</nav>}
    <Toasts />
  </>;
}
