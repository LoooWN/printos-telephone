// Vérification de la page sans réseau (PrintOS 2.26) : sw.js tourne ici avec un réseau et un cache faux. node --test
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'

const SCOPE = 'https://looown.github.io/printos-telephone/'
const source = readFileSync(new URL('sw.js', import.meta.url), 'utf8')
const FILES = vm.runInNewContext(`${source}; FILES`, { self: { addEventListener() {} } })
const absolute = (file) => new URL(file, SCOPE).href

/** Un téléphone : `net(url)` donne le texte d'un fichier, lève une erreur sans réseau, ou ne répond jamais. */
function phone(net) {
  const stored = new Map()
  const handlers = {}
  const timers = []
  const cache = {
    put: async (key, response) => void stored.set(absolute(key), await response.text()),
    match: async (key) => (stored.has(absolute(key)) ? new Response(stored.get(absolute(key))) : undefined),
  }
  const state = { net }
  const context = vm.createContext({
    self: { addEventListener: (name, handler) => (handlers[name] = handler), skipWaiting() {}, registration: { scope: SCOPE }, location: new URL('sw.js', SCOPE) },
    caches: { open: async () => cache },
    fetch: (request, { signal } = {}) =>
      new Promise((resolve, reject) => {
        signal?.addEventListener('abort', () => reject(new Error('arrêté')))
        Promise.resolve()
          .then(() => state.net(absolute(request.url ?? request)))
          .then((text) => text !== undefined && resolve(text === null ? new Response('', { status: 404 }) : new Response(text)), reject)
      }),
    Response,
    URL,
    AbortController,
    setTimeout: (fn, ms) => timers.push({ fn, ms }),
    clearTimeout() {},
  })
  vm.runInContext(source, context)
  return {
    stored,
    state,
    timers,
    install: () => new Promise((resolve, reject) => handlers.install({ waitUntil: (job) => job.then(resolve, reject) })),
    /** Ce que répond sw.js, ou null s'il laisse passer la demande. */
    ask(url, { mode = 'no-cors', method = 'GET' } = {}) {
      let answer = null
      handlers.fetch({ request: { url: absolute(url), mode, method }, respondWith: (job) => (answer = job.then((r) => r.text())) })
      return answer
    },
  }
}

const version = (n) => (url) => `v${n} ${url}`
const everything = (n) => Object.fromEntries(FILES.map((file) => [absolute(file), `v${n} ${absolute(file)}`]))

test('à chaque ouverture, la page du réseau, et une copie de tous ses fichiers ; jamais l’adresse de la liste ni le jeton', async () => {
  const p = phone(version(1))
  await p.install()
  p.state.net = version(2)
  assert.equal(await p.ask('#abc123&jeton=github_pat_secret', { mode: 'navigate' }), `v2 ${SCOPE}`)
  assert.deepEqual(Object.fromEntries(p.stored), everything(2))
  assert.equal(await p.ask('./page.js'), `v2 ${absolute('./page.js')}`)
  assert.doesNotMatch([...p.stored.keys()].join(), /abc123|secret/)
})

test('sans réseau, la dernière copie', async () => {
  const p = phone(version(1))
  await p.install()
  p.state.net = () => {
    throw new TypeError('Failed to fetch')
  }
  assert.equal(await p.ask('#abc123', { mode: 'navigate' }), `v1 ${SCOPE}`)
  assert.equal(await p.ask('./calcul.js'), `v1 ${absolute('./calcul.js')}`)
})

test('un réseau qui ne répond pas : la dernière copie au bout de 3 secondes, et rien n’est remplacé après', async () => {
  const p = phone(version(1))
  await p.install()
  p.timers.length = 0
  p.state.net = () => undefined
  const answer = p.ask('', { mode: 'navigate' })
  await new Promise(setImmediate)
  assert.deepEqual(p.timers.map((t) => t.ms), [3000])
  p.timers[0].fn()
  assert.equal(await answer, `v1 ${SCOPE}`)
  assert.deepEqual(Object.fromEntries(p.stored), everything(1))
})

test('une nouvelle version arrivée à moitié n’est pas gardée : tous les fichiers, ou aucun', async () => {
  const p = phone(version(1))
  await p.install()
  p.state.net = (url) => (url.endsWith('calcul.js') ? null : `v2 ${url}`)
  assert.equal(await p.ask('', { mode: 'navigate' }), `v1 ${SCOPE}`)
  assert.deepEqual(Object.fromEntries(p.stored), everything(1))
})

test('GitHub, un envoi et les autres adresses passent sans être touchés ni gardés', async () => {
  const p = phone(version(1))
  await p.install()
  for (const url of ['https://api.github.com/gists/abc123', 'https://gist.githubusercontent.com/x/abc123/raw/printos-photos.json', 'https://looown.github.io/wolof/', './README.md', './photos/calcul.js']) {
    assert.equal(p.ask(url), null, url)
  }
  assert.equal(p.ask('./page.js', { method: 'POST' }), null)
  assert.equal(p.stored.size, FILES.length)
})

test('la copie contient tous les fichiers dont la page a besoin, et ils existent', () => {
  const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8')
  const local = (text, pattern) => [...text.matchAll(pattern)].map((m) => `./${m[1].replace(/^\.\//, '')}`).filter((name) => !name.includes(':'))
  const scripts = FILES.filter((file) => file.endsWith('.js'))
  const needed = new Set([
    './',
    ...local(read('index.html'), /(?:src|href)="([^"#]+)"/g),
    ...local(read('page.css'), /url\('?([^')]+)'?\)/g),
    ...scripts.flatMap((file) => local(read(file), /from '(\.\/[^']+)'/g)),
  ])
  assert.deepEqual([...FILES].sort(), [...needed].sort())
  for (const file of FILES) assert.ok(existsSync(new URL(file === './' ? 'index.html' : file, import.meta.url)), file)
})
