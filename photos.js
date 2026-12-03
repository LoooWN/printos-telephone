// Vignettes des produits (PrintOS 2.20) : un fichier à part du gist, `printos-photos.json`, nom de photo → image.

const NAME = /^[0-9a-f]{64}\.(?:jpg|png|webp)$/
const JPEG = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/

/** Nom de la photo d'un produit (`<sha256>.<format>`), ou null s'il manque ou n'a pas cette forme. */
export const photoName = (value) => (typeof value === 'string' && NAME.test(value) ? value : null)

/** Les vignettes d'un texte JSON ; seules les images JPEG en base64 sous un nom de photo sont gardées. */
export function readPhotos(text) {
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch {
    return {}
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
  return Object.fromEntries(Object.entries(parsed).filter(([name, data]) => photoName(name) && typeof data === 'string' && JPEG.test(data)))
}
