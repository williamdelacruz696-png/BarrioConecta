const CACHE_NAME = 'barrioconecta-v1';
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './manifest.json',
  './config.js',
  './css/main.css',
  './css/chat.css',
  './css/map.css',
  './css/accessibility.css',
  './js/app.js',
  './js/db.js',
  './js/gemini.js',
  './js/osm.js',
  './js/speech.js',
  './js/map.js',
  './js/search.js',
  './js/pwa.js',
  './data/negocios.json',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'
];

// Instalación: Guardar en caché los recursos estáticos
self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log('[Service Worker] Caching app shell and CDNs');
      return cache.addAll(ASSETS_TO_CACHE);
    }).then(() => self.skipWaiting())
  );
});

// Activación: Limpiar cachés antiguos
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            console.log('[Service Worker] Removing old cache', key);
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Intercepción de peticiones de red
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);

  // No cachear peticiones de APIs dinámicas (Gemini, Supabase, Nominatim, OSRM)
  if (
    url.hostname.includes('googleapis.com') ||
    url.hostname.includes('supabase.co') ||
    url.hostname.includes('openstreetmap.org') ||
    url.hostname.includes('project-osrm.org')
  ) {
    e.respondWith(
      fetch(e.request).catch(() => {
        // En caso de fallo de red de API, responder con error controlado
        return new Response(JSON.stringify({ error: 'Network error', offline: true }), {
          headers: { 'Content-Type': 'application/json' }
        });
      })
    );
    return;
  }

  // Estrategia Cache First con fallback a Red para recursos locales y CDNs de estilos/scripts
  e.respondWith(
    caches.match(e.request).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }
      return fetch(e.request).then((networkResponse) => {
        // Cachear dinámicamente peticiones nuevas exitosas
        if (networkResponse.status === 200 && e.request.method === 'GET') {
          return caches.open(CACHE_NAME).then((cache) => {
            cache.put(e.request, networkResponse.clone());
            return networkResponse;
          });
        }
        return networkResponse;
      });
    }).catch(() => {
      // Fallback si no hay red ni caché (por ejemplo, index.html)
      if (e.request.headers.get('accept').includes('text/html')) {
        return caches.match('./index.html');
      }
    })
  );
});
