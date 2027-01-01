// Toucher une alerte ouvre la bonne page dans NAMI.
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const to = typeof e.notification.data === 'string' && e.notification.data.startsWith('/') ? e.notification.data : '/';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => {
    const c = l.find(x => x.url.startsWith(self.registration.scope));
    if (!c) return self.clients.openWindow(`${self.registration.scope}#${to}`);
    c.postMessage({ nami: to });
    return c.focus();
  }));
});
