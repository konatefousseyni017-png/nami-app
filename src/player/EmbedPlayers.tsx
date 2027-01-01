import { useEffect, useRef } from 'react';
import type { PlayerProps } from './Watch';
import { loadYouTube } from './youtube';

/** Lecteur YouTube officiel, avec ses propres commandes et publicités. */
export function YouTubePlayer(p: PlayerProps) {
  const box = useRef<HTMLDivElement>(null), cb = useRef(p);
  cb.current = p;
  useEffect(() => {
    let yt: any, timer = 0, dead = false; // eslint-disable-line @typescript-eslint/no-explicit-any
    const host = document.createElement('div');
    box.current!.append(host);
    const fail = () => { if (!dead) { dead = true; cb.current.onFail(); } };
    const slow = setTimeout(fail, 20000);
    const tick = (force = false) => { const t = yt?.getCurrentTime?.(), d = yt?.getDuration?.(); if (t > 0) cb.current.onTime(t, d, force); };
    loadYouTube().then(YT => {
      if (dead) return;
      yt = new YT.Player(host, {
        videoId: p.source.youtubeId, host: 'https://www.youtube-nocookie.com',
        playerVars: { playsinline: 1, autoplay: 1, rel: 0, hl: 'fr', start: Math.floor(p.start), origin: location.origin, ...(p.source.lang !== 'VF' ? { cc_load_policy: 1, cc_lang_pref: 'fr' } : {}) },
        events: {
          onReady: () => clearTimeout(slow),
          onError: fail, // retirée, bloquée au Canada ou intégration refusée
          onStateChange: (ev: { data: number }) => {
            clearInterval(timer);
            if (ev.data === 1) timer = window.setInterval(tick, 1000);
            if (ev.data === 2) tick(true);
            if (ev.data === 0) { const d = yt.getDuration(); cb.current.onTime(d, d, true); cb.current.onEnd(); }
          },
        },
      });
      p.control.current = { skip: n => yt.seekTo?.(Math.max(0, yt.getCurrentTime() + n), true) };
    }, fail);
    return () => { dead = true; clearTimeout(slow); clearInterval(timer); p.control.current = null; yt?.destroy?.(); host.remove(); };
  }, [p.source.youtubeId]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="stage" ref={box} />;
}
/** Lecteur d'un éditeur : on mémorise seulement que l'épisode a été ouvert. */
export function FramePlayer(p: PlayerProps) {
  useEffect(() => { const t = setTimeout(() => p.onTime(2, 0, true), 15000); return () => clearTimeout(t); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="stage"><iframe title={p.title} src={p.source.embed} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen /></div>;
}
