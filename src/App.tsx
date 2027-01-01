import { lazy, Suspense, useEffect } from 'react';
import { NavLink, Route, Routes, useLocation, useNavigationType } from 'react-router-dom';
import { Icon } from './components/Icon';
import { Toasts } from './components/ui';
import { sync } from './api/gist';
import { checkNews } from './lib/news';
import { useStore } from './lib/store';
import { Home } from './pages/Home';
import { Categories, Ranking } from './pages/Browse';
import { Search } from './pages/Search';
import { Detail } from './pages/Detail';
import { Downloads, Favorites, History } from './pages/Library';
import { Profile } from './pages/Profile';
const Watch = lazy(() => import('./player/Watch'));

const NAV = [['/', 'home', 'Accueil'], ['/categories', 'grid', 'Catégories'], ['/classement', 'rank', 'Classement'], ['/favoris', 'heart', 'Favoris'], ['/profil', 'user', 'Profil']] as const;
const scrolls = new Map<string, number>();

export function App() {
  const at = useLocation(), how = useNavigationType();
  const oled = useStore(s => s.settings.oled), news = useStore(s => s.news.length);
  const watching = at.pathname.startsWith('/lecture');
  useEffect(() => { document.documentElement.classList.toggle('oled', oled); }, [oled]);
  useEffect(() => {
    const go = () => { if (!document.hidden) { checkNews().catch(() => {}); } sync().catch(() => {}); };
    const t = setTimeout(go, 4000);
    document.addEventListener('visibilitychange', go);
    return () => { clearTimeout(t); document.removeEventListener('visibilitychange', go); };
  }, []);
  // Retour en arrière : on retrouve sa place dans la page.
  useEffect(() => {
    const y = how === 'POP' ? scrolls.get(at.key) ?? 0 : 0;
    scrollTo(0, y);
    const again = y ? setTimeout(() => scrollTo(0, y), 120) : 0;
    const save = () => scrolls.set(at.key, scrollY);
    addEventListener('scroll', save, { passive: true });
    return () => { clearTimeout(again); removeEventListener('scroll', save); };
  }, [at.key, how]);
  return <>
    <main key={at.pathname} className="page">
      <Suspense fallback={null}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/categories" element={<Categories />} />
          <Route path="/categories/:genre" element={<Categories />} />
          <Route path="/classement" element={<Ranking />} />
          <Route path="/favoris" element={<Favorites />} />
          <Route path="/profil" element={<Profile />} />
          <Route path="/recherche" element={<Search />} />
          <Route path="/historique" element={<History />} />
          <Route path="/telechargements" element={<Downloads />} />
          <Route path="/titre/:id" element={<Detail />} />
          <Route path="/lecture/:id/:s/:e" element={<Watch />} />
          <Route path="*" element={<Home />} />
        </Routes>
      </Suspense>
    </main>
    {!watching && <nav className="tabbar" aria-label="Navigation principale">{NAV.map(([to, icon, name]) =>
      <NavLink key={to} to={to} end={to === '/'}>{({ isActive }) => <><span><Icon n={icon} fill={isActive && icon !== 'rank'} />{to === '/profil' && news > 0 && <i className="dot" aria-label={`${news} nouveautés`} />}</span>{name}</>}</NavLink>)}</nav>}
    <Toasts />
  </>;
}
