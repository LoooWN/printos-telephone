// Vérification des modifications faites sur le téléphone (PrintOS 2.26) : node --test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { editable, expenseAction, factsOf, isResultsFile, planned, productActions, queueContent, queueIds, readAnswers, readLink, readPending, settle } from './demandes.js'

const TOKEN = 'github_pat_11ABCDEFG0123456789_abcdefghij'
const at = '2026-12-07T10:00:00.000Z'
const ids = () => {
  let n = 0
  return () => `id-${++n}`
}
const vase = { id: 'v1', chosenCents: 1500, grams: 42, minutes: 125, parts: [] }
const multi = { id: 'm1', chosenCents: null, grams: 47.5, minutes: 200, parts: [{ label: 'Corps', grams: 30 }, { label: 'Partie 2', grams: 17.5 }] }

test('lien de PrintOS : le gist, et le jeton du lien pour modifier ; collé en entier ou jeton seul', () => {
  assert.deepEqual(readLink('#abc123'), { gist: 'abc123', token: null })
  assert.deepEqual(readLink(`#abc123&jeton=${TOKEN}`), { gist: 'abc123', token: TOKEN })
  assert.deepEqual(readLink(` https://looown.github.io/printos-telephone/#abc123&jeton=${TOKEN} `), { gist: 'abc123', token: TOKEN })
  assert.deepEqual(readLink(TOKEN), { gist: null, token: TOKEN })
  assert.deepEqual(readLink('#abc123&jeton=court'), { gist: 'abc123', token: null })
  assert.deepEqual(readLink('#pas-un-gist&jeton=%E0%A4%A'), { gist: null, token: null })
  assert.deepEqual(readLink(''), { gist: null, token: null })
})

test('seul un produit envoyé par PrintOS 2.26 se modifie', () => {
  assert.equal(editable(vase), true)
  assert.equal(editable({ name: 'Ancien', priceCents: 1500 }), false)
})

test('poids et durée tels que PrintOS les a : un multicolore n’a que le poids de ses parties', () => {
  assert.deepEqual(factsOf(vase), { grams: 42, minutes: 125, partGrams: [] })
  assert.deepEqual(factsOf(multi), { grams: null, minutes: 200, partGrams: [30, 17.5] })
})

test('une modification par changement, avec ce que voyait le téléphone', () => {
  assert.deepEqual(productActions(vase, { priceCents: 1500, facts: factsOf(vase) }, ids(), at), [])
  assert.deepEqual(productActions(vase, { priceCents: 1800, facts: { grams: 45, minutes: 125, partGrams: [] } }, ids(), at), [
    { id: 'id-1', at, kind: 'prix', productId: 'v1', beforeCents: 1500, cents: 1800 },
    { id: 'id-2', at, kind: 'poids-duree', productId: 'v1', before: { grams: 42, minutes: 125, partGrams: [] }, after: { grams: 45, minutes: 125, partGrams: [] } },
  ])
  // Prix vidé : revenir au prix conseillé.
  assert.deepEqual(productActions(vase, { priceCents: null, facts: factsOf(vase) }, ids(), at)[0], { id: 'id-1', at, kind: 'prix', productId: 'v1', beforeCents: 1500, cents: null })
  assert.deepEqual(productActions(multi, { priceCents: null, facts: { grams: null, minutes: 210, partGrams: [31, 17.5] } }, ids(), at), [
    { id: 'id-1', at, kind: 'poids-duree', productId: 'm1', before: { grams: null, minutes: 200, partGrams: [30, 17.5] }, after: { grams: null, minutes: 210, partGrams: [31, 17.5] } },
  ])
})

test('ce que le produit aura une fois les modifications en attente inscrites : le formulaire repart de là', () => {
  assert.deepEqual(planned(vase, []), { priceCents: 1500, facts: factsOf(vase) })
  const facts = { grams: 45, minutes: 130, partGrams: [] }
  const pending = [
    ...productActions(vase, { priceCents: 1800, facts }, ids(), at),
    { kind: 'prix', productId: 'autre', beforeCents: 100, cents: 200 },
    expenseAction({ name: 'Buses', amountCents: 900, spentOn: '2026-12-06' }, ids(), at),
  ].map((action) => ({ action }))
  assert.deepEqual(planned(vase, pending), { priceCents: 1800, facts })
  assert.deepEqual(planned({ ...vase, chosenCents: null }, []), { priceCents: null, facts: factsOf(vase) })
})

test('une dépense', () => {
  assert.deepEqual(expenseAction({ name: 'Plaque PEI', amountCents: 2499, spentOn: '2026-12-06' }, ids(), at), {
    id: 'id-1',
    at,
    kind: 'depense',
    name: 'Plaque PEI',
    amountCents: 2499,
    spentOn: '2026-12-06',
  })
})

test('réponses de tous les ordinateurs ; les modifications traitées sortent de la file', () => {
  const files = {
    'printos-prix.json': { content: '{}' },
    'printos-reponses-pc.json': { content: JSON.stringify({ results: { a: { ok: true, text: 'Prix de Vase : 18,00 €.', at } } }) },
    'printos-reponses-mac.json': { content: JSON.stringify({ results: { b: { ok: false, text: 'Le prix a changé.', at }, c: { ok: 'oui' } } }) },
    'printos-reponses-abime.json': { content: 'pas du JSON' },
  }
  const answers = readAnswers(files)
  assert.deepEqual(answers, { a: { ok: true, text: 'Prix de Vase : 18,00 €.' }, b: { ok: false, text: 'Le prix a changé.' } })
  const item = (id) => ({ action: { id }, label: id })
  const { waiting, done } = settle([item('a'), item('b'), item('d')], answers)
  assert.deepEqual(waiting, [item('d')])
  assert.deepEqual(done.map((d) => [d.action.id, d.answer.ok]), [['a', true], ['b', false]])
  assert.equal(queueContent(waiting), '{"actions":[{"id":"d"}]}')
  assert.deepEqual(queueIds(queueContent(waiting)), ['d'])
  assert.deepEqual(queueIds(undefined), [])
  assert.equal(isResultsFile('printos-reponses-0b5c7a2e-1111-4222-8333-944445555666.json'), true)
  assert.equal(isResultsFile('printos-demandes.json'), false)
})

test('modifications gardées sur le téléphone : une liste abîmée vaut une liste vide', () => {
  assert.deepEqual(readPending(JSON.stringify([{ action: { id: 'a' }, label: 'Prix' }, { label: 'sans action' }])), [{ action: { id: 'a' }, label: 'Prix' }])
  assert.deepEqual(readPending('pas du JSON'), [])
  assert.deepEqual(readPending(null), [])
})
