// Vérification du lien du modèle (PrintOS 2.23) : node --test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { modelLink } from './modele.js'

test('lien MakerWorld : bouton « Voir sur MakerWorld »', () => {
  assert.deepEqual(modelLink('https://makerworld.com/fr/models/123-vase'), { href: 'https://makerworld.com/fr/models/123-vase', label: 'Voir sur MakerWorld ↗' })
})

test('autre site : bouton « Voir le modèle »', () => {
  assert.equal(modelLink('https://www.printables.com/model/1').label, 'Voir le modèle ↗')
  assert.equal(modelLink('https://faux-makerworld.com/x').label, 'Voir le modèle ↗')
})

test('pas de lien, ou pas une page web : pas de bouton', () => {
  for (const value of [null, undefined, '', 'makerworld.com/fr', 'javascript:alert(1)', 'data:text/html,x']) assert.equal(modelLink(value), null, String(value))
})
