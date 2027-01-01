import { useEffect, useRef, type ReactNode } from 'react';
import { Icon } from './Icon';
/** Panneau qui monte du bas de l'écran. */
export function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const d = useRef<HTMLDialogElement>(null);
  useEffect(() => { const x = d.current!; x.showModal(); return () => x.close(); }, []);
  return <dialog ref={d} className="modal" aria-label={title} onCancel={e => { e.preventDefault(); close(); }} onClick={e => { if (e.target === d.current) close(); }}>
    <div><header><h2>{title}</h2><button className="round" aria-label="Fermer" onClick={close}><Icon n="close" /></button></header>{children}</div></dialog>;
}
