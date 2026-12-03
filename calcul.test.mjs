// Vérification du calculateur libre : node --test
// Les chiffres attendus viennent de src/core/pricing.ts de PrintOS (manufacturingCost, suggestedPrice, floorPrice),
// avec les réglages de Logan du 9 novembre 2026 et deux bobines PLA à 19,99 € et 25 € le kilo.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addDurations, addUp, cost, floorPrice, gramsField, margin, parseDuration, parseGrams, readCosts, suggestedPrice } from './calcul.js'
import { parseEuros } from './verdict.js'

const reglages = {
  filamentCentsPerGram: (1.999 + 2.5) / 2,
  electricityCentsPerKwh: 49,
  printerWatts: 120,
  wearCentsPerHour: 15,
  packagingCents: 100,
  targetMarginPercent: 150,
  floorMinProfitCents: 300,
  floorMinMarginPercent: 30,
  minPriceCents: 400,
}
/** Les réglages d'un PrintOS 2.19 ou plus ancien : sans prix minimum. */
const { minPriceCents: _sansMinimum, ...reglages219 } = reglages

const cas = [
  // grammes, minutes, [filament, électricité, usure, emballage], coût, conseillé, plancher
  [42, 125, [94, 12, 31, 100], 237, 600, 600],
  [180, 168, [405, 16, 42, 100], 563, 1500, 900],
  [7.5, 20, [17, 2, 5, 100], 124, 400, 400], // PrintOS 2.20 : plancher ramené au prix conseillé (il était à 5 €)
  [600, 691, [1350, 68, 173, 100], 1691, 4300, 2200],
]

for (const [grams, minutes, lignes, total, conseille, plancher] of cas) {
  test(`${grams} g, ${minutes} min : mêmes chiffres que PrintOS`, () => {
    const c = cost(grams, minutes, reglages)
    assert.deepEqual(
      c.lines.map((l) => l.cents),
      lignes,
    )
    assert.equal(c.totalCents, total)
    assert.equal(suggestedPrice(total, reglages), conseille)
    assert.equal(floorPrice(total, reglages, conseille), plancher)
  })
}

test('PrintOS 2.20 : jamais sous le prix minimum (Pince à sac mini, coût 1,17 €)', () => {
  assert.equal(suggestedPrice(117, reglages), 400)
  assert.equal(floorPrice(117, reglages, 400), 400)
  assert.equal(floorPrice(50, reglages, 1000), 400)
})

test('PrintOS 2.20 : le plancher ne dépasse jamais le prix', () => {
  assert.equal(floorPrice(200, reglages, 300), 300)
  assert.equal(floorPrice(1234, reglages, 4000), 1700)
})

test('liste d’un PrintOS 2.19 (sans prix minimum) : exactement l’ancienne règle', () => {
  const anciens = readCosts(reglages219)
  assert.equal(anciens.minPriceCents, null)
  assert.equal(suggestedPrice(117, anciens), 300)
  assert.equal(floorPrice(117, anciens, 300), 500)
  assert.equal(floorPrice(124, anciens, 400), 500)
})

test('sans prix du PLA : filament inconnu, coût inconnu', () => {
  const c = cost(42, 125, { ...reglages, filamentCentsPerGram: null })
  assert.equal(c.lines[0].cents, null)
  assert.equal(c.totalCents, null)
})

test('bénéfice et marge comme sur la fiche de PrintOS (bénéfice ÷ coût)', () => {
  assert.deepEqual(margin(1500, 563), { profitCents: 937, percent: 166 })
  assert.deepEqual(margin(500, 563), { profitCents: -63, percent: -11 })
})

test('durée : comme MakerWorld (2,8 h) ou en heures et minutes', () => {
  assert.equal(parseDuration('2,8'), 168)
  assert.equal(parseDuration('2.8 h'), 168)
  assert.equal(parseDuration('2,8h'), 168)
  assert.equal(parseDuration('12.3 h'), 738)
  assert.equal(parseDuration('2 h 48'), 168)
  assert.equal(parseDuration('2h48'), 168)
  assert.equal(parseDuration('2 h 5 min'), 125)
  assert.equal(parseDuration('2 h'), 120)
  assert.equal(parseDuration('45 min'), 45)
  assert.equal(parseDuration('2:48'), 168)
  assert.equal(parseDuration(''), null)
  assert.equal(parseDuration('0'), null)
  assert.equal(parseDuration('deux heures'), null)
  assert.equal(parseDuration('2 h 75'), null)
})

test('poids : grammes positifs, virgule ou point', () => {
  assert.equal(parseGrams('42'), 42)
  assert.equal(parseGrams('42,5'), 42.5)
  assert.equal(parseGrams('42.5 g'), 42.5)
  assert.equal(parseGrams('0'), null)
  assert.equal(parseGrams('abc'), null)
})

test('réglages venus du gist : gardés seulement complets', () => {
  assert.deepEqual(readCosts(reglages), reglages)
  assert.deepEqual(readCosts(reglages219), { ...reglages219, minPriceCents: null })
  assert.equal(readCosts({ ...reglages, minPriceCents: -1 }), null)
  assert.equal(readCosts({ ...reglages, minPriceCents: '400' }), null)
  assert.deepEqual(readCosts({ ...reglages, filamentCentsPerGram: null }), { ...reglages, filamentCentsPerGram: null })
  assert.deepEqual(readCosts({ ...reglages, filamentCentsPerGram: 0 }), { ...reglages, filamentCentsPerGram: 0 })
  assert.equal(readCosts({ ...reglages, filamentCentsPerGram: -1 }), null)
  assert.equal(readCosts(undefined), null)
  assert.equal(readCosts({ ...reglages, packagingCents: '100' }), null)
  assert.equal(readCosts({ ...reglages, printerWatts: undefined }), null)
})

test('lignes fixes d’un produit (PrintOS 2.19) : ajoutées après l’emballage et comptées', () => {
  const c = cost(42, 125, reglages, [{ label: 'Licence (payée à chaque vente)', cents: 150 }])
  assert.deepEqual(
    c.lines.map((l) => [l.label, l.cents]),
    [
      ['Filament', 94],
      ['Électricité', 12],
      ['Usure de la machine', 31],
      ['Emballage', 100],
      ['Licence (payée à chaque vente)', 150],
    ],
  )
  assert.equal(c.totalCents, 387)
})

test('additions dans les cases (PrintOS 2.19)', () => {
  assert.equal(addUp('120+35', parseGrams), 155)
  assert.equal(addUp('120 + 35 g', parseGrams), 155)
  assert.equal(addUp('2,8+1h30', parseDuration), 258)
  assert.equal(addUp('12+3', parseEuros), 1500)
  assert.equal(addUp('12,50 + 3', parseEuros), 1550)
  assert.equal(addUp('42', parseGrams), 42)
})

test('additions en cours de frappe ou illisibles : rien', () => {
  for (const text of ['120+', '+35', '12++3', '', ' ', 'abc+3']) assert.equal(addUp(text, parseGrams), null, text)
})

test('poids d’un produit remis dans la case : sans bruit de calcul (multicolore à parties décimales)', () => {
  assert.equal(gramsField(30.1 + 17.2 + 0.3), '47,6')
  assert.equal(gramsField(42), '42')
  assert.equal(gramsField(42.25), '42,25')
})

test('durées additionnées : après des heures et minutes, un nombre entier seul compte en minutes', () => {
  assert.equal(addDurations('2 h 05+45'), 170)
  assert.equal(addDurations('2h05 + 45 + 10'), 180)
  assert.equal(addDurations('45 min+30'), 75)
  assert.equal(addDurations('2:48+12'), 180)
  assert.equal(addDurations('2 h+30'), 150)
})

test('durées additionnées : un nombre à virgule ou après un nombre de MakerWorld reste en heures', () => {
  assert.equal(addDurations('2,8+1,5'), 258)
  assert.equal(addDurations('2,8+1'), 228)
  assert.equal(addDurations('2 h 05 + 1,5'), 215)
  assert.equal(addDurations('2,8+1h30'), 258)
  assert.equal(addDurations('2'), 120)
})

test('durées additionnées en cours de frappe : rien', () => {
  for (const text of ['2 h 05+', '+45', '', '2h05++45', '2 h 05 + 0']) assert.equal(addDurations(text), null, text)
})
