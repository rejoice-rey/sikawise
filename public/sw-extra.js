// Extra offline routing, loaded by the generated service worker.
// "/app" (without the trailing slash) is the same page as "/app/": answer it from the cache so it also opens offline.
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (event.request.mode === 'navigate' && url.origin === self.location.origin && url.pathname === '/app') {
    event.respondWith(
      caches.match('/app/index.html', { ignoreSearch: true }).then((cached) => cached || fetch(event.request)),
    )
  }
})
