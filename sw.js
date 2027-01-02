'use strict'

// Bump VERSION when any precached file changes. The new cache is filled
// completely before it replaces the previous version; a failed install leaves
// the active worker and its cache untouched.
const VERSION = 'r20270102.1'
const CACHE_PREFIX = 'sakina-offline-'
const CACHE = CACHE_PREFIX + VERSION

const SCOPE = new URL('./', self.location.href).href
const SCOPE_PATH = new URL(SCOPE).pathname
const INDEX = new URL('index.html', SCOPE).href
const INDEX_PATH = new URL(INDEX).pathname

const PRECACHE = [
  'index.html',
  'style.css',
  'reader.js',
  'app.js',
  'community-config.js',
  'community.js',
  'discussion.js',
  'discussion.css',
  'quran.txt',
  'simple.txt',
  'studies.js',
  'plans.js',
  'names-en.js',
  'studies-en.js',
  'dev-en.js',
  'amiri.woff2',
  'ui.woff2',
  'OFL-ui.txt',
  'adhan.ogg',
  'OFL.txt',
  'icon.svg',
  'app.webmanifest',
  'prayers.js',
  'calendar.js',
  'icon-192.png',
  'icon-512.png',
  'apple.png',
]

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE)
    await cache.addAll(PRECACHE.map(file => new Request(new URL(file, SCOPE), {cache: 'reload'})))
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(
      keys
        .filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE)
        .map(key => caches.delete(key)),
    )
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (request.mode === 'navigate') {
    // Only the app shell falls back to index.html; links to precached files
    // such as OFL.txt are served as assets.
    if (url.pathname === SCOPE_PATH || url.pathname === INDEX_PATH) {
      event.respondWith(serveNavigation(request))
    } else if (url.pathname.startsWith(SCOPE_PATH)) {
      event.respondWith(serveAsset(request))
    }
    return
  }
  event.respondWith(serveAsset(request))
})

async function serveNavigation(request) {
  const cache = await caches.open(CACHE)
  return (await cache.match(INDEX)) || fetch(request)
}

async function serveAsset(request) {
  const cache = await caches.open(CACHE)
  return (await cache.match(request, {ignoreSearch: true})) || fetch(request)
}
