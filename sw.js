// La page sans réseau (PrintOS 2.26) : une copie de ses fichiers sur le téléphone. À chaque ouverture, le réseau d'abord ;
// s'il manque, répond mal ou met plus de 3 secondes, la dernière copie. Rien d'autre n'y entre : ni l'adresse de la liste
// ni le jeton (après le #), ni ce que répond GitHub. La liste, elle, est gardée par page.js.
const CACHE = 'printos-telephone'
const WAIT_MS = 3000
/** Tous les fichiers de la page ; `node --test` refuse un oubli. */
const FILES = [
  './',
  './page.css',
  './page.js',
  './bobines.js',
  './calcul.js',
  './demandes.js',
  './liste.js',
  './modele.js',
  './photos.js',
  './regle.js',
  './verdict.js',
  './titres.woff2',
  './icone-180.png',
]

/** Remplace la copie par ce que donne le réseau : tous les fichiers, ou aucun, pour ne jamais mêler deux versions. */
async function refresh(signal) {
  const copies = await Promise.all(
    FILES.map(async (file) => {
      const response = await fetch(file, { cache: 'no-cache', signal })
      if (!response.ok) throw new Error(`${file} : ${response.status}`)
      return new Response(await response.blob(), { headers: { 'Content-Type': response.headers.get('Content-Type') ?? '' } })
    }),
  )
  const cache = await caches.open(CACHE)
  await Promise.all(FILES.map((file, i) => cache.put(file, copies[i])))
}

async function answer(request, file) {
  if (request.mode === 'navigate') {
    const wait = new AbortController()
    const timer = setTimeout(() => wait.abort(), WAIT_MS)
    await refresh(wait.signal).catch(() => {})
    clearTimeout(timer)
  }
  return (await (await caches.open(CACHE)).match(file)) ?? fetch(request)
}

self.addEventListener('install', (event) => {
  self.skipWaiting()
  event.waitUntil(refresh())
})

self.addEventListener('fetch', (event) => {
  const { url, method } = event.request
  const asked = url.split(/[?#]/)[0]
  const file = FILES.find((name) => new URL(name, self.registration.scope).href === asked)
  if (file && method === 'GET') event.respondWith(answer(event.request, file))
})
