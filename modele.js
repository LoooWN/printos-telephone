// Lien du modèle d'un produit (PrintOS 2.23), ouvert depuis sa fiche.

/** Adresse web du modèle et texte du bouton, ou null si le lien manque ou n'est pas une page web (http ou https). */
export function modelLink(value) {
  let url
  try {
    url = new URL(value)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  return { href: url.href, label: /(^|\.)makerworld\.com$/.test(url.hostname) ? 'Voir sur MakerWorld ↗' : 'Voir le modèle ↗' }
}
