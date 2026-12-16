// Service worker: elmenti a játék fájljait, hogy gyorsabban induljon
const CACHE = 'lablobby'; // fix név: ezt a fájlt soha nem kell cserélni, a fájlok mindig a netről frissülnek
const FILES = [
  './', './index.html', './main.js', './items.js', './sounds.js', './avatar.js', './textures.js', './gamemap.js', './map1.js', './manifest.webmanifest', './models/player.dae', './player.dae', './models/monster1.dae', './monster1.dae', './models/monster2.dae', './monster2.dae', './models/monster3.dae',
  './icons/icon-192.png', './icons/icon-512.png',
  'https://unpkg.com/three@0.160.0/build/three.module.js',
  'https://unpkg.com/three@0.160.0/examples/jsm/loaders/ColladaLoader.js',
  'https://unpkg.com/three@0.160.0/examples/jsm/utils/BufferGeometryUtils.js',
  'https://unpkg.com/three@0.160.0/examples/jsm/loaders/TGALoader.js',
  'https://unpkg.com/three@0.160.0/examples/jsm/objects/Reflector.js',
  'https://unpkg.com/three@0.160.0/examples/jsm/utils/SkeletonUtils.js',
  'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js',
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(FILES.map(f => c.add(f).catch(() => {})))));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
// előbb a netről (friss verzió), ha nincs net, a mentettből
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  if (e.request.url.includes('version.json')) return;   // (v53) a verzió mindig a netről
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }).then(r => {
      if (r && r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
      return r;
    }).catch(() => caches.match(e.request))
  );
});
