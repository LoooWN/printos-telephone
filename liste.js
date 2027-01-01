// La liste envoyée par PrintOS (`printos-prix.json`), lue seulement si elle a la forme attendue. PC et Mac ne se mettent
// pas à jour le même jour : une liste de PrintOS 2.25 s'affiche comme une 2.26, sans ce qu'elle n'a pas.
import { readCosts } from './calcul.js'
import { modelLink } from './modele.js'
import { photoName } from './photos.js'

const isInt = Number.isInteger
const intOrNull = (v) => v === null || isInt(v)
const isNum = (v) => typeof v === 'number' && Number.isFinite(v)
const isText = (v) => typeof v === 'string'

/** Coût d'un exemplaire tel que PrintOS le calcule ; null s'il est absent ou abîmé. */
function readCost(c) {
  const line = (l) => l && isText(l.label) && isNum(l.cents) && (l.detail === undefined || isText(l.detail))
  const ok = c && Array.isArray(c.lines) && c.lines.every(line) && isNum(c.totalCents) && Array.isArray(c.missing) && c.missing.every(isText)
  return ok ? c : null
}

/** De quoi « Calculer à partir de ce produit » ; null sinon. */
function readCalc(c) {
  const ok = c && isNum(c.filamentCentsPerGram) && c.filamentCentsPerGram >= 0 && Array.isArray(c.extraLines) && c.extraLines.every((l) => l && isText(l.label) && isNum(l.cents))
  return ok ? c : null
}

const readProduct = (p) => ({
  /** Le nom du produit dans l'historique de la page : son identifiant, ou son nom avant PrintOS 2.26. */
  key: isText(p.id) ? p.id : p.name,
  name: p.name,
  draft: p.status === 'brouillon',
  priceCents: p.priceCents,
  floorCents: p.floorCents,
  grams: isNum(p.grams) && p.grams > 0 ? p.grams : null,
  minutes: isInt(p.minutes) && p.minutes > 0 ? p.minutes : null,
  dimensions: isText(p.dimensions) ? p.dimensions.trim() : '',
  cost: readCost(p.cost),
  calc: readCalc(p.calc),
  photo: photoName(p.photo),
  link: modelLink(p.url),
  // PrintOS 2.26 : de quoi modifier depuis le téléphone ; absents d'une liste plus ancienne.
  id: isText(p.id) ? p.id : undefined,
  chosenCents: intOrNull(p.chosenCents) ? p.chosenCents : undefined,
  suggestedCents: intOrNull(p.suggestedCents) ? p.suggestedCents : null,
  parts: Array.isArray(p.parts) && p.parts.every((part) => part && isText(part.label) && isNum(part.grams) && part.grams > 0) ? p.parts : [],
})

/** Une couleur du stock ; avant PrintOS 2.26, rien ne dit ce qui reste sur la bobine : elle est dessinée pleine. */
const readColor = (c) => ({ ...c, level: isNum(c.level) ? c.level : 1 })

/** La liste prête à afficher : produits par nom, couleurs à racheter d'abord ; une erreur si elle n'est pas lisible. */
export function readList(text) {
  const list = JSON.parse(text)
  const color = (c) => c && isText(c.name) && isText(c.hex) && isText(c.material) && isNum(c.availableGrams) && isInt(c.spoolCount) && typeof c.low === 'boolean'
  const ok =
    list &&
    isText(list.updatedAt) &&
    Array.isArray(list.products) &&
    list.products.every((p) => p && isText(p.name) && intOrNull(p.priceCents) && intOrNull(p.floorCents)) &&
    (list.stock === undefined || (Array.isArray(list.stock) && list.stock.every(color)))
  if (!ok) throw new Error('liste illisible')
  return {
    updatedAt: list.updatedAt,
    products: list.products.map(readProduct).sort((a, b) => a.name.localeCompare(b.name, 'fr')),
    costs: readCosts(list.costs),
    stock: list.stock ? list.stock.map(readColor).sort((a, b) => Number(b.low) - Number(a.low)) : null,
  }
}
