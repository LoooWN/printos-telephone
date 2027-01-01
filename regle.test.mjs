// Vérification de la règle de prix (PrintOS 2.26) : mêmes chiffres que src/core/price-bar.test.ts de PrintOS.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { priceBar } from './regle.js'

const near = (value, expected) => assert.ok(Math.abs(value - expected) < 0.0001, `${value} au lieu de ${expected}`)

test('sans offre, le prix affiché se partage entre le coût et ce que Logan gagne', () => {
  const bar = priceBar({ priceCents: 1700, costCents: 681, floorCents: 1300 })
  near(bar.cost, 0.4006)
  near(bar.gain, 0.5994)
  near(bar.floor, 0.7647)
  assert.equal(bar.loss, 0)
  assert.equal(bar.gainCents, 1019)
})

test('une offre déplace la fin de la barre, sans bouger le coût ni le plancher', () => {
  const bar = priceBar({ priceCents: 1700, costCents: 681, floorCents: 1300, offerCents: 1000 })
  near(bar.cost, 0.4006)
  near(bar.gain, 0.1876)
  near(bar.floor, 0.7647)
  assert.equal(bar.gainCents, 319)
})

test('une offre sous le coût montre la perte ; une offre au-dessus du prix reste sur la barre', () => {
  const under = priceBar({ priceCents: 1700, costCents: 681, floorCents: 1300, offerCents: 500 })
  near(under.loss, 0.1065)
  assert.deepEqual([under.gain, under.gainCents], [0, -181])
  const over = priceBar({ priceCents: 1700, costCents: 681, floorCents: 1300, offerCents: 5000 })
  near(over.cost + over.gain, 1)
  assert.equal(over.gainCents, 4319)
})

test('sous le coût, un plancher au-dessus du prix, un prix nul ou sans plancher : mêmes parts que PrintOS', () => {
  const loss = priceBar({ priceCents: 500, costCents: 919, floorCents: 400 })
  near(loss.loss, 0.4559)
  near(loss.floor, 0.4353)
  assert.deepEqual([loss.cost, loss.gain, loss.gainCents], [1, 0, -419])
  assert.deepEqual(priceBar({ priceCents: 500, costCents: 300, floorCents: 1000 }), { cost: 0.3, gain: 0.2, loss: 0, floor: 1, gainCents: 200 })
  assert.deepEqual(priceBar({ priceCents: 0, costCents: 0, floorCents: null }), { cost: 0, gain: 0, loss: 0, floor: null, gainCents: 0 })
})
