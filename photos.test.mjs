// Vérification de la lecture des vignettes (PrintOS 2.20) : node --test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { photoName, readPhotos } from './photos.js'

const A = `${'a'.repeat(64)}.jpg`
const B = `${'b'.repeat(64)}.webp`
const jpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRg=='

test('garde les vignettes bien formées, par nom de photo', () => {
  assert.deepEqual(readPhotos(JSON.stringify({ [A]: jpeg, [B]: jpeg })), { [A]: jpeg, [B]: jpeg })
})

test('écarte ce qui n’est pas une vignette JPEG en base64 ou un nom de photo', () => {
  const text = JSON.stringify({
    [A]: 'data:text/html;base64,PHNjcmlwdD4=',
    [B]: 'javascript:alert(1)',
    'pas-un-nom.jpg': jpeg,
    [`${'c'.repeat(64)}.jpg`]: 'data:image/jpeg;base64,abc"onerror=',
  })
  assert.deepEqual(readPhotos(text), {})
})

test('texte illisible, absent ou d’une autre forme : aucune vignette', () => {
  for (const text of ['{', '', null, undefined, '[]', '"x"', 'null']) assert.deepEqual(readPhotos(text), {}, String(text))
})

test('nom de photo d’un produit : seulement <sha256>.<format>', () => {
  assert.equal(photoName(A), A)
  assert.equal(photoName(B), B)
  assert.equal(photoName(`${'a'.repeat(64)}.pdf`), null)
  assert.equal(photoName('../secret.jpg'), null)
  assert.equal(photoName(undefined), null)
  assert.equal(photoName(null), null)
})
