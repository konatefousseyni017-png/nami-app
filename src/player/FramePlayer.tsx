import { useEffect } from 'react';
import type { PlayerProps } from './Watch';
/** Lecteur officiel d'un éditeur, enfermé : il ne peut ni ouvrir une fenêtre ni changer de page. */
export function FramePlayer(p: PlayerProps) {
  useEffect(() => { const t = setTimeout(() => p.onTime(2, 0, true), 15000); return () => clearTimeout(t); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="stage"><iframe title={p.title} src={p.source.embed} sandbox="allow-scripts allow-same-origin allow-presentation" referrerPolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen /></div>;
}
