// Vérification de la bobine dessinée (PrintOS 2.26) : node --test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spoolCircles } from './bobines.js'

const filament = (level) => spoolCircles(level).find((c) => c.name === 'filament')?.r
const names = (level) => spoolCircles(level).map((c) => c.name).join(' ')

test('la surface du filament suit ce qui reste : moyeu de 7, bobine pleine de 18, comme dans PrintOS', () => {
  assert.equal(filament(1), 18)
  assert.ok(Math.abs(filament(0.5) - 13.66) < 0.01)
  assert.equal(names(1), 'flange filament turn turn turn turn hub')
})

test('vide : plus de filament ; une valeur hors bornes reste dans la bobine', () => {
  assert.equal(names(0), 'flange hub')
  assert.equal(names(-2), 'flange hub')
  assert.equal(filament(7), 18)
})
