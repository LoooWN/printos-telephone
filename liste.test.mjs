// Vérification de la lecture de la liste envoyée par PrintOS : node --test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readList } from './liste.js'

const PHOTO = `${'a'.repeat(64)}.webp`
const cost = { lines: [{ label: 'Filament', detail: '42 g', cents: 42 }, { label: 'Emballage', cents: 100 }], totalCents: 142, missing: [] }
/** Un produit tel que PrintOS 2.25 l'envoie : sans identifiant, ni prix choisi, ni parties. */
const vase25 = {
  name: 'Vase', status: 'pret', priceCents: 1500, floorCents: 900, grams: 42, minutes: 125, dimensions: ' 12 × 8 cm ',
  cost, calc: { filamentCentsPerGram: 1, extraLines: [] }, photo: PHOTO, url: 'https://makerworld.com/fr/models/1',
}
const vase26 = { ...vase25, id: 'v1', chosenCents: null, suggestedCents: 1500, parts: [{ label: 'Corps', grams: 42 }] }
const blue = { name: 'Bleu', hex: '#0000ff', material: 'PLA', availableGrams: 250, spoolCount: 1, low: false }
const costs = { filamentCentsPerGram: 1, electricityCentsPerKwh: 49, printerWatts: 120, wearCentsPerHour: 15, packagingCents: 100, targetMarginPercent: 150, floorMinProfitCents: 300, floorMinMarginPercent: 30, minPriceCents: 400 }
const text = (list) => JSON.stringify({ updatedAt: '2027-01-01T12:00:00.000Z', products: [], costs, stock: [], ...list })

test('liste de PrintOS 2.26 : la fiche entière, de quoi la modifier, et ce qui reste sur chaque bobine', () => {
  const list = readList(text({ products: [vase26], stock: [{ ...blue, level: 0.25 }] }))
  const [p] = list.products
  assert.deepEqual([p.key, p.id, p.chosenCents, p.suggestedCents, p.parts], ['v1', 'v1', null, 1500, [{ label: 'Corps', grams: 42 }]])
  assert.deepEqual([p.name, p.draft, p.priceCents, p.floorCents, p.grams, p.minutes, p.dimensions], ['Vase', false, 1500, 900, 42, 125, '12 × 8 cm'])
  assert.deepEqual([p.cost, p.photo, p.link.href], [cost, PHOTO, vase25.url])
  assert.equal(list.stock[0].level, 0.25)
  assert.equal(list.costs.minPriceCents, 400)
})

test('liste de PrintOS 2.25, encore ouvert sur un ordinateur : elle s’affiche, sans rien à modifier, bobines pleines', () => {
  const list = readList(text({ products: [vase25], stock: [blue] }))
  const [p] = list.products
  assert.deepEqual([p.key, p.id, p.chosenCents, p.parts], ['Vase', undefined, undefined, []])
  assert.equal(p.priceCents, 1500)
  assert.equal(list.stock[0].level, 1)
})

test('les produits sont rangés par nom, accents compris, et les couleurs à racheter passent devant', () => {
  const list = readList(text({
    products: ['Vase', 'Étoile', 'Bol'].map((name) => ({ ...vase26, name, id: name })),
    stock: [{ ...blue, name: 'Gris' }, { ...blue, name: 'Noir', low: true }, blue],
  }))
  assert.deepEqual(list.products.map((p) => p.name), ['Bol', 'Étoile', 'Vase'])
  assert.deepEqual(list.stock.map((c) => c.name), ['Noir', 'Gris', 'Bleu'])
})

test('un détail abîmé vaut « inconnu », une liste sans prix lisibles est refusée', () => {
  const [p] = readList(text({ products: [{ ...vase26, cost: { lines: 'x' }, grams: -3, minutes: 'deux', url: 'javascript:alert(1)', photo: '../secret', parts: 'x' }] })).products
  assert.deepEqual([p.cost, p.grams, p.minutes, p.link, p.photo, p.parts], [null, null, null, null, null, []])
  assert.deepEqual([readList(text({ costs: undefined, stock: undefined })).costs, readList(text({ stock: undefined })).stock], [null, null])
  for (const bad of ['', '{', 'null', '{}', text({ products: [{ name: 'Vase', priceCents: '15' }] }), text({ stock: [{ name: 'Bleu' }] })]) {
    assert.throws(() => readList(bad), undefined, bad)
  }
})
