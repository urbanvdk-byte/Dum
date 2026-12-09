const CACHE = 'dumas-garage-0.5.1';
const ROOT = new URL('./', self.location);
const FILES = [
  'index.html','manifest.webmanifest','assets/manrope-cyrillic.woff2','assets/manrope-latin.woff2','assets/icon.svg','assets/icon-192.png','assets/icon-512.png',
  'app/style.css','app/workshop.css','assets/workshop-plates.webp','assets/oswald-cyrillic.woff2','assets/oswald-latin.woff2','app/main.js','app/model.js','app/storage.js','app/workflows.js','app/ui.js','app/views.js',
  'app/forms.js','app/files.js','app/book.js','app/mutations.js','vendor/xlsx.full.min.js'
];
const urls = FILES.map(name => new URL(name,ROOT).href);
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(urls)));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('dumas-garage-') && key !== CACHE).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const index = new URL('index.html',ROOT).href;
  if (request.mode === 'navigate' && (url.pathname === ROOT.pathname || url.href.split('?')[0] === index)) {
    event.respondWith(caches.open(CACHE).then(cache => cache.match(index)).then(response => response || fetch(request)));
  } else if (urls.includes(url.href)) {
    event.respondWith(caches.open(CACHE).then(cache => cache.match(request)).then(response => response || fetch(request)));
  }
});
