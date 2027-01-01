// Modifications faites sur le téléphone (PrintOS 2.26) : changer un prix, le poids ou la durée d'un produit, ajouter une
// dépense. La page les écrit dans un fichier du gist, `printos-demandes.json`, dont elle est la seule à écrire ;
// PrintOS (PC ou Mac) les lit toutes les 30 secondes, les inscrit, et répond dans son propre fichier
// `printos-reponses-<ordinateur>.json`. Une modification reste « en attente » jusqu'à sa réponse.

export const QUEUE_FILE = 'printos-demandes.json'

/** Un fichier de réponses d'un ordinateur. */
export const isResultsFile = (name) => /^printos-reponses-[0-9a-z-]+\.json$/.test(name)

const GIST = /^[0-9a-f]+$/i
/** Jeton GitHub : `github_pat_…` ou `ghp_…`. */
const TOKEN = /^[A-Za-z0-9_]{20,255}$/

/**
 * Le gist et le jeton d'un lien de PrintOS : `#<gist>`, ou `#<gist>&jeton=<jeton>` (« Copier le lien pour modifier »),
 * le lien collé en entier, ou un jeton seul (il contient un « _ »). Ce qui manque ou ne se lit pas vaut null.
 */
export function readLink(text) {
  const s = String(text ?? '').trim()
  if (!s.includes('#') && s.includes('_') && TOKEN.test(s)) return { gist: null, token: s }
  const [first, ...rest] = (s.includes('#') ? s.slice(s.indexOf('#') + 1) : s).split('&')
  let token = null
  for (const part of rest) {
    if (!part.startsWith('jeton=')) continue
    let value
    try {
      value = decodeURIComponent(part.slice('jeton='.length))
    } catch {
      continue
    }
    if (TOKEN.test(value)) token = value
  }
  return { gist: GIST.test(first) ? first : null, token }
}

/** Un produit modifiable depuis le téléphone : venu d'un PrintOS 2.26 (identifiant, prix choisi, parties). */
export const editable = (p) => typeof p.id === 'string' && p.chosenCents !== undefined

/** Poids et durée tels que PrintOS les a : un multicolore n'a pas de poids propre, seulement celui de ses parties. */
export const factsOf = (p) => ({ grams: p.parts.length > 0 ? null : p.grams, minutes: p.minutes, partGrams: p.parts.map((part) => part.grams) })

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

/**
 * Les modifications d'un produit : le prix (centimes, null = revenir au prix conseillé) et, s'ils changent, le poids
 * et la durée. Chacune porte ce que voyait le téléphone, pour que PrintOS refuse si le produit a changé entre-temps.
 */
export function productActions(p, { priceCents, facts }, newId, at) {
  const actions = []
  if (priceCents !== p.chosenCents) actions.push({ id: newId(), at, kind: 'prix', productId: p.id, beforeCents: p.chosenCents, cents: priceCents })
  const before = factsOf(p)
  if (!same(before, facts)) actions.push({ id: newId(), at, kind: 'poids-duree', productId: p.id, before, after: facts })
  return actions
}

/** Ce que le produit aura une fois inscrites les modifications qui attendent encore : le formulaire repart de là. */
export function planned(p, pending) {
  const after = { priceCents: p.chosenCents, facts: factsOf(p) }
  for (const { action } of pending) {
    if (action.productId !== p.id) continue
    if (action.kind === 'prix') after.priceCents = action.cents
    else if (action.kind === 'poids-duree') after.facts = action.after
  }
  return after
}

/** Une dépense (nom, montant en centimes, date AAAA-MM-JJ). */
export const expenseAction = ({ name, amountCents, spentOn }, newId, at) => ({ id: newId(), at, kind: 'depense', name, amountCents, spentOn })

/** Les réponses de tous les ordinateurs, par modification ; un fichier abîmé est ignoré. */
export function readAnswers(files) {
  const answers = {}
  for (const [name, file] of Object.entries(files ?? {})) {
    if (!isResultsFile(name)) continue
    let results
    try {
      results = JSON.parse(file?.content ?? '').results
    } catch {
      continue
    }
    if (!results || typeof results !== 'object') continue
    for (const [id, r] of Object.entries(results)) {
      if (r && typeof r.ok === 'boolean' && typeof r.text === 'string') answers[id] = { ok: r.ok, text: r.text }
    }
  }
  return answers
}

/** Sépare les modifications déjà traitées (avec leur réponse) de celles qui attendent encore. */
export function settle(pending, answers) {
  const waiting = []
  const done = []
  for (const item of pending) {
    const answer = answers[item.action.id]
    if (answer) done.push({ ...item, answer })
    else waiting.push(item)
  }
  return { waiting, done }
}

/** Le contenu du fichier de la file, tel que PrintOS le lit. */
export const queueContent = (pending) => JSON.stringify({ actions: pending.map((item) => item.action) })

/** La file que le gist porte déjà (identifiants), pour ne la réécrire que si elle a changé. */
export function queueIds(content) {
  try {
    const actions = JSON.parse(content ?? '').actions
    return Array.isArray(actions) ? actions.map((a) => a?.id) : []
  } catch {
    return []
  }
}

/** Les modifications gardées sur le téléphone : seulement celles qui ont la forme écrite par cette page. */
export function readPending(text) {
  try {
    const list = JSON.parse(text ?? '[]')
    return Array.isArray(list) ? list.filter((item) => item && item.action && typeof item.action.id === 'string' && typeof item.label === 'string') : []
  } catch {
    return []
  }
}
