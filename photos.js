// Petites photos des produits : un fichier à part du gist, `printos-photos.json`, nom de photo → image (JPEG de 120 px
// jusqu'à PrintOS 2.25, WebP de 240 px depuis la 2.26).

const NAME = /^[0-9a-f]{64}\.(?:jpg|png|webp)$/
const PHOTO = /^data:image\/(?:jpeg|webp);base64,[A-Za-z0-9+/]+=*$/

/** Nom de la photo d'un produit (`<sha256>.<format>`), ou null s'il manque ou n'a pas cette forme. */
export const photoName = (value) => (typeof value === 'string' && NAME.test(value) ? value : null)

/** Les photos d'un texte JSON ; seules les images JPEG ou WebP en base64 sous un nom de photo sont gardées. */
export function readPhotos(text) {
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch {
    return {}
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
  return Object.fromEntries(Object.entries(parsed).filter(([name, data]) => photoName(name) && typeof data === 'string' && PHOTO.test(data)))
}
