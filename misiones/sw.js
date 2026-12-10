/* Service worker de Misiones.
 * Cache-first del app shell. Los datos viven en localStorage del
 * dispositivo, así que sin conexión la app abre lo último guardado
 * (el mapa de Mapbox no carga sin red: eso se avisa en la página). */

'use strict';

var CACHE_NAME = 'misiones-v0.15.3'; /* 0.15.3 (10 dic 2026): menú contraíble + acordeón con CONFIGURACIÓN (sin DIAGNÓSTICO GPS), POIs mezclados con un control por tipo, descubrimiento con foto tenue de fondo y ACEPTAR/RECHAZAR, menú portrait corto con 16 px de margen, editor de categorías con REORGANIZAR (selección múltiple, arrastre, OCULTAR/ELIMINAR con aviso). */
var APP_SHELL = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './places.json',
  './events.json',
  './manifest.webmanifest',
  './icon.svg'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(APP_SHELL);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key !== CACHE_NAME) return caches.delete(key);
        return null;
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  if (event.request.method !== 'GET') return;
  var url = new URL(event.request.url);
  /* Solo cachear recursos del mismo origen (el app shell). Los CDN
     (Mapbox, Google) y las APIs se piden siempre a la red. */
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    caches.match(event.request).then(function (cached) {
      if (cached) return cached;
      return fetch(event.request).then(function (response) {
        if (response && response.ok) {
          var copy = response.clone();
          caches.open(CACHE_NAME).then(function (cache) {
            cache.put(event.request, copy);
          });
        }
        return response;
      }).catch(function () {
        /* Sin red y sin caché: devolver el index si era navegación. */
        if (event.request.mode === 'navigate') {
          return caches.match('./index.html');
        }
        throw new Error('Sin conexión y sin caché');
      });
    })
  );
});
