// Service worker del Club de la clienta: recibe las notificaciones y abre su tarjeta.
// (Sin "start_url" en el manifiesto: el ícono abre la misma dirección con la que se instaló,
// que lleva el enlace personal de la clienta.)

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', () => {})

self.addEventListener('push', (e) => {
  let d = {}
  try { d = e.data ? e.data.json() : {} } catch { d = { body: e.data && e.data.text() } }
  e.waitUntil(self.registration.showNotification(d.title || "Club Brava e' Bella", {
    body: d.body || '',
    icon: '../icons/icon-192.png',
    badge: '../icons/icon-192.png',
    tag: d.tag,
    data: { url: d.url || './' },
  }))
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const url = (e.notification.data && e.notification.data.url) || './'
  e.waitUntil((async () => {
    const ventanas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const w of ventanas) {
      if ('focus' in w) {
        if ('navigate' in w) await w.navigate(url).catch(() => {})
        return w.focus()
      }
    }
    return self.clients.openWindow(url)
  })())
})
