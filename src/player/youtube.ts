/* eslint-disable @typescript-eslint/no-explicit-any */
let api: Promise<any> | undefined;
/** API officielle du lecteur YouTube. */
export const loadYouTube = () => api ??= new Promise<any>((ok, ko) => {
  const w = window as any, fail = () => { api = undefined; s.remove(); ko(new Error('YouTube inaccessible')); };
  const s = document.createElement('script');
  const t = setTimeout(fail, 12000);
  w.onYouTubeIframeAPIReady = () => { clearTimeout(t); ok(w.YT); };
  s.src = 'https://www.youtube.com/iframe_api';
  s.onerror = () => { clearTimeout(t); fail(); };
  document.head.append(s);
});
