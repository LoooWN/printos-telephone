// La page du téléphone de PrintOS : les produits, la réponse à une offre, le calcul d'un prix, le stock, et les
// modifications envoyées à PrintOS. Elle lit un gist secret de GitHub, dont l'adresse suit le # du lien.
import { spoolCircles } from './bobines.js'
import { addDurations, addUp, cost, floorPrice, gramsField, margin, parseGrams, suggestedPrice } from './calcul.js'
import { editable, expenseAction, factsOf, planned, productActions, QUEUE_FILE, queueContent, queueIds, readAnswers, readLink, readPending, settle } from './demandes.js'
import { readList } from './liste.js'
import { readPhotos } from './photos.js'
import { priceBar } from './regle.js'
import { parseEuros, verdict } from './verdict.js'

const $ = (id) => document.getElementById(id)

// ---------- Textes ----------

const eurosFormat = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' })
const gramsFormat = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 })
const kilosFormat = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const money = (cents) => eurosFormat.format(cents / 100)
/** Espaces insécables : un poids ou une durée ne se coupe pas en fin de ligne. */
const grams = (g) => `${gramsFormat.format(g)}\u00a0g`
const duration = (minutes) => {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return h === 0 ? `${m}\u00a0min` : m === 0 ? `${h}\u00a0h` : `${h}\u00a0h\u00a0${String(m).padStart(2, '0')}`
}
/** Le même prix ou la même durée, à remettre dans une case. */
const eurosField = (cents) => (cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2).replace('.', ','))
const durationField = (minutes) => duration(minutes).replace(/\u00a0/g, ' ')
const moment = (iso) => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })
const day = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { dateStyle: 'medium', timeZone: 'UTC' })
const plural = (n) => (n > 1 ? 's' : '')
const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('fr-FR')

/** Un élément avec sa classe et son contenu ; ce qui vient de la liste n'y entre que comme texte. */
function el(tag, className, ...content) {
  const node = document.createElement(tag)
  if (className) node.className = className
  node.append(...content)
  return node
}

/** Un message qui disparaît quand il est vide. */
function tell(id, text) {
  $(id).textContent = text
  $(id).hidden = text === ''
}

// ---------- Ce que la page sait ----------

/** Gardé sur le téléphone ; en navigation privée, la page marche sans rien garder. */
const store = {
  get(key) {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  },
  /** Vrai si c'est gardé ; sinon (plus de place), la version d'avant reste. */
  set(key, value) {
    try {
      if (value === null) localStorage.removeItem(key)
      else localStorage.setItem(key, value)
      return true
    } catch {
      return false
    }
  },
}

/** La liste de PrintOS (liste.js) ; `updatedAt` null avant la première. */
let list = { updatedAt: null, products: [], costs: null, stock: null }
/** Petites photos, par nom de fichier. */
let photos = {}
let gist = null
/** Jeton GitHub du lien pour modifier ; null sans lui : la page ne fait que lire. */
let token = null
let tokenRefused = false
const canSend = () => token !== null && !tokenRefused

/** Modifications sans réponse de PrintOS { action, label, product }, et les dernières réponses { …, answer, seen }. */
let pending = readPending(store.get('demandes'))
let done = readPending(store.get('faites'))
const DONE_KEPT = 20
/** Vrai tant que le gist n'a pas la dernière version de ces modifications. */
let dirty = store.get('a-envoyer') === 'oui'
let sending = false

function saveQueue() {
  done = done.slice(0, DONE_KEPT)
  store.set('demandes', JSON.stringify(pending))
  store.set('faites', JSON.stringify(done))
  store.set('a-envoyer', dirty ? 'oui' : null)
}

// ---------- Les écrans ----------

const HOME = { name: 'produits' }
/**
 * L'écran affiché { name, product?, tab? }, gardé dans l'historique : le geste de retour de l'iPhone revient au
 * précédent. `product` est la clé du produit ; `tab`, l'onglet d'où l'on vient.
 */
let view = HOME
/** Où chaque écran en était, en pixels. */
const places = {}
const SCREENS = { produits: showProducts, fiche: showSheet, changer: showEdit, calcul: showCalc, stock: showStock, depense: showExpense, envois: showSent }
const tabOf = ({ name, tab }) => tab ?? (name === 'fiche' || name === 'changer' ? 'produits' : name)
const product = () => list.products.find((p) => p.key === view.product) ?? null

/** Dessine l'écran. `opened` : on vient de l'ouvrir ; sinon ce qui est tapé reste, seules ses données suivent la liste. */
function draw(opened = false) {
  // Le produit a pu disparaître de PrintOS, ou ne plus se modifier d'ici.
  if (view.product !== undefined && !product()) view = HOME
  if (view.name === 'changer' && !(canSend() && editable(product()))) view = { name: 'fiche', product: view.product }
  for (const name of Object.keys(SCREENS)) $(name).hidden = name !== view.name
  for (const tab of document.querySelectorAll('.onglets button')) {
    if (tab.dataset.view === tabOf(view)) tab.setAttribute('aria-current', 'page')
    else tab.removeAttribute('aria-current')
  }
  SCREENS[view.name](opened)
  // Pour un lecteur d'écran, et pour fermer le clavier ; sauf si l'écran vient d'ouvrir une de ses cases.
  if (!$(view.name).contains(document.activeElement)) $(view.name).focus({ preventScroll: true })
}

/** On quitte l'écran : sa place est gardée, et les réponses qu'il montrait sont vues. */
function leave() {
  places[view.name] = scrollY
  const here = itemsHere(done)
  if (here.every((item) => item.seen)) return
  for (const item of here) item.seen = true
  saveQueue()
}

function go(next) {
  leave()
  view = next
  history.pushState(view, '')
  draw(true)
  scrollTo(0, 0)
}

/** Un onglet rouvre son écran où il en était ; touché une seconde fois, il remonte en haut. */
function openTab(name) {
  const again = view.name === name && view.product === undefined
  const place = again ? 0 : (places[name] ?? 0)
  if (!again) go({ name })
  scrollTo(0, place)
}

// ---------- Produits ----------

/** La petite photo d'un produit, ou un fond neutre ; son nom est toujours écrit à côté. */
function photoOf(p) {
  const src = p.photo && photos[p.photo]
  const node = el(src ? 'img' : 'span', 'photo')
  if (src) Object.assign(node, { src, alt: '', decoding: 'async' })
  return node
}

/** Les photos ne sont refaites que si la liste change ; chercher ne fait que les cacher. */
function buildProducts() {
  $('photos').replaceChildren(
    ...list.products.map((p) => {
      const button = el('button', '', photoOf(p), el('span', 'prix', p.priceCents === null ? '—' : money(p.priceCents)), el('span', 'nom', p.name))
      if (p.draft) button.append(el('span', 'brouillon', 'Brouillon'))
      button.type = 'button'
      button.addEventListener('click', () => go({ name: 'fiche', product: p.key }))
      return el('li', '', button)
    }),
  )
}

function showProducts() {
  const query = $('recherche').value.trim()
  let found = 0
  list.products.forEach((p, i) => {
    const shown = fold(p.name).includes(fold(query))
    $('photos').children[i].hidden = !shown
    if (shown) found++
  })
  tell('aucun', found === 0 && query !== '' ? `Aucun produit ne contient « ${query} ».` : '')
  const n = list.products.length
  tell('liste-du', list.updatedAt ? `${n} produit${plural(n)}, liste du ${moment(list.updatedAt)}.` : '')

  const refused = done.filter((item) => !item.answer.ok && !item.seen).length
  const waiting = pending.length
  tell(
    'avis',
    tokenRefused
      ? 'GitHub refuse ton lien pour modifier : colle-le de nouveau.'
      : refused > 0
        ? `${refused} modification${plural(refused)} refusée${plural(refused)} : voir pourquoi`
        : waiting > 0
          ? `${waiting} modification${plural(waiting)} en attente de PrintOS`
          : '',
  )
  $('avis').classList.toggle('attention', tokenRefused || refused > 0)
  $('voir-envois').textContent = token ? 'Modifications envoyées' : 'Modifier depuis le téléphone'
}

// ---------- Fiche d'un produit, réponse à une offre ----------

/** Produit dont la fiche est dessinée : l'offre tapée n'est que pour lui. */
let offerFor = null

function showSheet(opened) {
  const p = product()
  if (opened || offerFor !== p.key) $('offre').value = ''
  offerFor = p.key
  const photo = photoOf(p)
  photo.id = 'photo'
  if (!photo.isEqualNode($('photo'))) $('photo').replaceWith(photo)
  $('nom').textContent = p.name
  $('prix').textContent = p.priceCents === null ? 'Sans prix' : money(p.priceCents)
  $('brouillon').hidden = !p.draft
  tell('faits', [p.dimensions, p.grams === null ? '' : grams(p.grams), p.minutes === null ? '' : duration(p.minutes)].filter(Boolean).join(', '))
  followUp('suivi-fiche')

  const answerable = p.priceCents !== null && p.floorCents !== null
  $('sous-plancher').hidden = !answerable || p.floorCents <= p.priceCents
  $('offre-bloc').hidden = $('verdict').hidden = !answerable
  showOffer()

  $('modifier').hidden = canSend() && !editable(p)
  $('liste-ancienne').hidden = !$('modifier').hidden
  $('modele').hidden = !p.link
  if (p.link) {
    $('modele').href = p.link.href
    $('modele').textContent = p.link.label
  }
  $('calcul-detail').hidden = !p.cost
  if (p.cost) {
    const rows = p.cost.lines.map((l) => ({ label: l.label, detail: l.detail, value: money(l.cents) }))
    if (p.cost.missing.length === 0) rows.push({ label: 'Coût', value: money(p.cost.totalCents), total: true })
    fillTable('cout', rows)
  }
  $('calcul-produit').hidden = !(p.calc && list.costs && p.grams !== null && p.minutes !== null)
  if (opened && answerable) $('offre').focus({ preventScroll: true })
}

/** Le verdict, et la règle de prix qui suit l'offre tapée (le prix affiché, sans offre). */
function showOffer() {
  const p = product()
  // « 12, » ou « 12+ » en cours de frappe : la réponse à 12 reste.
  const text = $('offre').value.trim().replace(/[+.,\s]+$/, '')
  const offer = text === '' ? null : addUp(text, parseEuros)
  showSum('offre', offer, money)
  const answer = offer === null || p.priceCents === null || p.floorCents === null ? null : verdict(offer, p.priceCents, p.floorCents)
  $('verdict').className = answer && answer.kind !== 'accepte' ? 'verdict contre' : 'verdict'
  $('verdict').textContent = !answer
    ? text === ''
      ? 'Tape l’offre de l’acheteur'
      : 'Tape un montant, par exemple 12,50'
    : answer.kind === 'accepte'
      ? 'Accepte'
      : answer.kind === 'tenir'
        ? `Reste à ${money(answer.priceCents)}`
        : `Contre-propose ${money(answer.counterCents)}`

  const costKnown = p.cost !== null && p.cost.missing.length === 0
  const drawn = costKnown && p.priceCents !== null
  $('regle').hidden = $('parts').hidden = !drawn
  tell(
    'sans-regle',
    drawn ? '' : p.cost?.missing.length ? `Coût incomplet : manque ${p.cost.missing.join(', ')}.` : p.floorCents === null ? '' : `Prix plancher : ${money(p.floorCents)}.`,
  )
  if (!drawn) return
  const bar = priceBar({ priceCents: p.priceCents, costCents: p.cost.totalCents, floorCents: p.floorCents, offerCents: offer ?? p.priceCents })
  for (const part of ['cost', 'gain', 'loss', 'floor']) $('regle').style.setProperty(`--${part}-part`, `${((bar[part] ?? 0) * 100).toFixed(2)}%`)
  $('plancher').textContent = `Plancher ${money(p.floorCents)}`
  const { percent } = margin(offer ?? p.priceCents, p.cost.totalCents)
  const losing = bar.gainCents < 0
  $('parts').replaceChildren(
    el('span', 'cout', `Coût ${money(p.cost.totalCents)}`),
    el('span', losing ? 'perte' : 'gain', losing ? 'Tu perds ' : 'Tu gagnes ', el('strong', '', money(Math.abs(bar.gainCents))), losing || percent === null ? '' : ` (marge ${percent} %)`),
  )
}

// ---------- Cases et tableaux ----------

/** Sous une case qui contient un « + » : le total lu. */
function showSum(id, value, format) {
  tell(`${id}-somme`, value !== null && $(id).value.includes('+') ? `= ${format(value)}` : '')
}

/** Ce que dit une case : sa valeur, null si elle est vide, undefined si elle ne se lit pas. */
function typed(id, read) {
  const text = $(id).value.trim()
  return text === '' ? null : (read(text) ?? undefined)
}
const readEuros = (text) => addUp(text, parseEuros)
const readGrams = (text) => addUp(text, parseGrams)

/** Lignes « libellé, montant » d'un tableau ; `total` les fait ressortir, `detail` s'écrit en petit sous le libellé. */
function fillTable(id, rows) {
  $(id).replaceChildren(
    ...rows.flatMap(({ label, value, detail, total }) => [el('dt', total ? 'total' : '', label, ...(detail ? [el('small', '', detail)] : [])), el('dd', total ? 'total' : '', value)]),
  )
}

/** Le clavier des chiffres du téléphone n'a pas de « + » : un bouton l'ajoute, sans fermer le clavier. */
function wirePlus(button) {
  button.addEventListener('pointerdown', (event) => event.preventDefault())
  button.addEventListener('click', () => {
    const input = $(button.dataset.for)
    input.value = `${input.value.trim()}+`
    input.focus()
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

// ---------- Changer le prix, le poids ou la durée ----------

/** Le produit tel qu'à l'ouverture du formulaire : PrintOS compare avec ce que Logan voyait, même si la liste change depuis. */
let editing = null

function showEdit(opened) {
  const p = product()
  if (!opened && editing?.key === p.key) return
  editing = p
  const now = planned(p, pending)
  $('changer-nom').textContent = p.name
  $('nouveau-prix').value = now.priceCents === null ? '' : eurosField(now.priceCents)
  $('nouvelle-duree').value = now.facts.minutes === null ? '' : durationField(now.facts.minutes)
  const weights =
    p.parts.length > 0
      ? p.parts.map((part, i) => ({ label: `Poids de ${part.label} (g)`, grams: now.facts.partGrams[i] }))
      : [{ label: 'Poids (g)', grams: now.facts.grams }]
  $('poids-champs').replaceChildren(...weights.flatMap(weightField))
  tell('changer-erreur', '')
  showEditSums()
}

function weightField({ label, grams: g }, i) {
  const id = `nouveau-poids-${i}`
  const name = el('label', '', label)
  name.htmlFor = id
  const input = el('input', '')
  Object.assign(input, { id, inputMode: 'decimal', autocomplete: 'off', value: g === null ? '' : gramsField(g) })
  const plus = el('button', 'plus', '+')
  plus.type = 'button'
  plus.dataset.for = id
  plus.setAttribute('aria-label', 'Additionner')
  wirePlus(plus)
  const sum = el('p', 'somme')
  sum.id = `${id}-somme`
  sum.hidden = true
  return [name, el('div', 'saisie', input, plus), sum]
}

const weightIds = () => [...$('poids-champs').querySelectorAll('input')].map((input) => input.id)

/** Les additions tapées, et ce que Logan gagne au prix tapé, avec le poids et la durée tapés. */
function showEditSums() {
  const p = editing
  const price = typed('nouveau-prix', readEuros)
  const minutes = typed('nouvelle-duree', addDurations)
  const weights = weightIds().map((id) => typed(id, readGrams))
  showSum('nouveau-prix', price ?? null, money)
  showSum('nouvelle-duree', minutes ?? null, duration)
  weightIds().forEach((id, i) => showSum(id, weights[i] ?? null, grams))

  const total =
    p.calc && list.costs && minutes && weights.every(Boolean)
      ? cost(
          weights.reduce((sum, g) => sum + g, 0),
          minutes,
          { ...list.costs, filamentCentsPerGram: p.calc.filamentCentsPerGram },
          p.calc.extraLines,
        ).totalCents
      : null
  const suggested = total === null ? p.suggestedCents : suggestedPrice(total, list.costs)
  const shown = price === null ? suggested : price
  const lines = []
  if (price === null) lines.push(suggested === null ? 'Case vide : le prix conseillé, dès que le coût sera complet.' : `Case vide : le prix conseillé, ${money(suggested)}.`)
  if (total !== null && shown) lines.push(shown < total ? `Tu perds ${money(total - shown)} à ce prix.` : `Tu gagnes ${money(shown - total)} à ce prix.`)
  tell('prix-aide', lines.join(' '))
}

const factsText = (f) => `${f.partGrams.length > 0 ? f.partGrams.map(grams).join(' + ') : f.grams === null ? 'poids inconnu' : grams(f.grams)}, ${f.minutes === null ? 'durée inconnue' : duration(f.minutes)}`

function submitEdit(event) {
  event.preventDefault()
  const p = editing
  const before = factsOf(p)
  const priceCents = typed('nouveau-prix', readEuros)
  if (priceCents === undefined || priceCents === 0 || priceCents > 100000) return tell('changer-erreur', 'Indique un prix, par exemple 12 ou 12,50. Case vide : le prix conseillé.')
  const weights = weightIds().map((id) => typed(id, readGrams))
  // Un poids ou une durée déjà connus ne s'effacent pas d'ici.
  const knownWeight = p.parts.length > 0 || before.grams !== null
  if (weights.some((g) => g === undefined || g > 5000 || (g === null && knownWeight))) return tell('changer-erreur', 'Indique chaque poids en grammes, par exemple 42,5 (au plus 5 000 g).')
  const minutes = typed('nouvelle-duree', addDurations)
  if (minutes === undefined || minutes > 10080 || (minutes === null && before.minutes !== null)) return tell('changer-erreur', 'Indique la durée, par exemple 2,8 ou 2 h 48 (au plus 7 jours).')

  const facts = p.parts.length > 0 ? { grams: null, minutes, partGrams: weights } : { grams: weights[0], minutes, partGrams: [] }
  const actions = productActions(p, { priceCents, facts }, () => crypto.randomUUID(), new Date().toISOString())
  // Le formulaire repart de ce qui attendait pour ce produit : il le remplace, ou l'annule.
  const others = pending.filter((item) => item.action.productId !== p.id)
  if (actions.length === 0 && others.length === pending.length) return tell('changer-erreur', 'Rien n’a changé.')
  const label = (action) => (action.kind === 'poids-duree' ? factsText(action.after) : action.cents === null ? 'Prix conseillé' : `Prix ${money(action.cents)}`)
  void send([...others, ...actions.map((action) => ({ action, label: label(action), product: p.name }))])
  // Ce qui vient de partir se lit en haut de la fiche.
  places.fiche = 0
  history.back()
}

// ---------- Calculer un prix ----------

/** Produit dont le calcul est parti (sa clé), ou null : un changement vide les cases. */
let calcFor = null

function showCalc(opened) {
  const p = product()
  const key = p?.key ?? null
  if (key !== calcFor) {
    $('poids').value = p ? gramsField(p.grams) : ''
    $('duree').value = p ? durationField(p.minutes) : ''
    $('prix-envisage').value = ''
  }
  calcFor = key
  $('calcul-retour').hidden = !p
  $('calcul-nom').textContent = p?.name ?? ''
  $('calcul-aide').textContent = p
    ? 'Change le poids ou la durée : le filament reste au prix de ce produit.'
    : 'Pour une version qui n’est pas dans la liste : plus petite, sans couvercle, un élément seul.'
  $('calcul-absent').hidden = list.costs !== null
  $('calcul-champs').hidden = list.costs === null
  showCalcResult()
  if (opened && p) $('poids').focus({ preventScroll: true })
}

/** Coût ligne par ligne, prix conseillé et plancher ; avec un prix envisagé, ce qu'il rapporte. */
function showCalcResult() {
  const g = typed('poids', readGrams) ?? null
  const minutes = typed('duree', addDurations) ?? null
  const price = typed('prix-envisage', readEuros) ?? null
  showSum('poids', g, grams)
  showSum('duree', minutes, duration)
  showSum('prix-envisage', price, money)
  tell('calcul-alerte', '')
  $('resultat').hidden = true
  if (!list.costs || g === null || minutes === null) return
  const calc = product()?.calc
  const c = calc ? cost(g, minutes, { ...list.costs, filamentCentsPerGram: calc.filamentCentsPerGram }, calc.extraLines) : cost(g, minutes, list.costs)
  const rows = [{ label: 'Durée', value: duration(minutes) }, ...c.lines.map((l) => ({ label: l.label, value: l.cents === null ? 'inconnu' : money(l.cents) }))]
  if (c.totalCents === null) tell('calcul-alerte', 'Prix du filament inconnu : ajoute une bobine PLA dans PrintOS.')
  else {
    const suggested = suggestedPrice(c.totalCents, list.costs)
    const floor = floorPrice(c.totalCents, list.costs, suggested)
    rows.push({ label: 'Coût', value: money(c.totalCents), total: true }, { label: 'Prix conseillé', value: money(suggested), total: true }, { label: 'Prix plancher', value: money(floor) })
    if (price !== null) {
      const { profitCents, percent } = margin(price, c.totalCents)
      rows.push({ label: 'Bénéfice', value: money(profitCents), total: true }, { label: 'Marge', value: percent === null ? '—' : `${percent} %` })
      if (profitCents < 0) tell('calcul-alerte', `Sous ton coût : tu perds ${money(-profitCents)}.`)
      else if (price < floor) tell('calcul-alerte', `Sous ton plancher (${money(floor)}).`)
    }
  }
  fillTable('resultat', rows)
  $('resultat').hidden = false
}

// ---------- Stock ----------

function drawSpool({ hex, level }) {
  const make = (tag, attributes) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag)
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value)
    return node
  }
  const svg = make('svg', { class: 'spool', viewBox: '0 0 44 44', 'aria-hidden': 'true' })
  svg.append(...spoolCircles(level).map(({ name, r }) => make('circle', { class: name, cx: 22, cy: 22, r, ...(name === 'filament' ? { fill: hex } : {}) })))
  return svg
}

function showStock() {
  const colors = list.stock ?? []
  $('stock-absent').hidden = list.stock !== null
  const left = colors.map((c) => Math.round(c.availableGrams)).filter((g) => g > 0)
  const total = left.reduce((sum, g) => sum + g, 0)
  tell(
    'stock-resume',
    list.stock === null
      ? ''
      : left.length === 0
        ? 'Plus de filament disponible'
        : `${left.length} couleur${plural(left.length)}, ${total < 1000 ? grams(total) : `${kilosFormat.format(total / 1000)}\u00a0kg`} disponibles`,
  )
  const severalMaterials = new Set(colors.map((c) => c.material)).size > 1
  $('bobines').replaceChildren(
    ...colors.map((c) => {
      const item = el('li', '', drawSpool(c), el('span', '', severalMaterials ? `${c.name} (${c.material})` : c.name), el('span', c.low ? 'reste bas' : 'reste', grams(Math.max(0, Math.round(c.availableGrams)))))
      if (c.low) item.append(el('small', 'bas', 'à racheter'))
      if (c.spoolCount > 1) item.append(el('small', '', `${c.spoolCount} bobines`))
      return item
    }),
  )
}

// ---------- Dépense ----------

const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function showExpense(opened) {
  $('depense-sans-lien').hidden = canSend()
  $('depense-form').hidden = !canSend()
  if (opened && $('depense-nom').value === '' && $('depense-montant').value === '') $('depense-date').value = today()
  followUp('suivi-depense')
}

function submitExpense(event) {
  event.preventDefault()
  const name = $('depense-nom').value.trim()
  const amountCents = typed('depense-montant', readEuros)
  const spentOn = $('depense-date').value
  if (name === '') return tell('depense-erreur', 'Indique ce que tu as acheté.')
  if (!amountCents || amountCents > 1000000) return tell('depense-erreur', 'Indique le montant, par exemple 24,99.')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(spentOn)) return tell('depense-erreur', 'Indique la date d’achat.')
  const action = expenseAction({ name, amountCents, spentOn }, () => crypto.randomUUID(), new Date().toISOString())
  tell('depense-erreur', '')
  for (const id of ['depense-nom', 'depense-montant']) $(id).value = ''
  showSum('depense-montant', null, money)
  void send([...pending, { action, label: `${name}, ${money(amountCents)}, le ${day(spentOn)}` }])
}

// ---------- Modifications envoyées, et le lien pour modifier ----------

/** Celles que montre l'écran : toutes, les dépenses, ou celles du produit. */
function itemsHere(items) {
  if (view.name === 'envois') return items
  if (view.name === 'depense') return items.filter((item) => item.action.kind === 'depense')
  const id = view.name === 'fiche' ? product()?.id : undefined
  return id === undefined ? [] : items.filter((item) => item.action.productId === id)
}

/** Où en est chacune : en attente, inscrite ou refusée. Hors de la liste complète, une réponse reste jusqu'à ce qu'elle soit vue. */
function followUp(id) {
  const items = [...itemsHere(pending), ...itemsHere(done).filter((item) => view.name === 'envois' || !item.seen)]
  $(id).hidden = items.length === 0
  $(id).replaceChildren(
    ...items.map(({ label, product: name, answer }) => {
      const [state, text] = answer
        ? answer.ok
          ? ['inscrit', 'Inscrit dans PrintOS']
          : ['refus', `Refusé : ${answer.text}`]
        : ['attente', !dirty ? 'En attente de PrintOS' : sending ? 'Envoi…' : 'Pas encore envoyé : nouvel essai dès que le réseau revient']
      const item = el('li', state, el('strong', '', label), el('span', '', text))
      if (view.name === 'envois' && name) item.prepend(el('span', '', name))
      return item
    }),
  )
}

function showSent() {
  $('sans-lien').hidden = canSend()
  $('lien-refuse').hidden = !tokenRefused
  followUp('suivi')
  $('aucun-envoi').hidden = !canSend() || pending.length + done.length > 0
  $('effacer-traites').hidden = done.length === 0
  $('oublier-lien').hidden = token === null
}

function saveLink() {
  const link = readLink($('lien').value)
  if (!link.token) return tell('lien-erreur', 'Ce n’est pas le lien pour modifier : dans PrintOS, Réglages, Téléphone, « Copier le lien pour modifier ».')
  tell('lien-erreur', '')
  $('lien').value = ''
  if (link.gist) {
    gist = link.gist
    store.set('gist', gist)
    setEtag(null)
  }
  token = link.token
  tokenRefused = false
  store.set('jeton', token)
  draw()
  void update()
}

function forgetLink() {
  token = null
  tokenRefused = false
  store.set('jeton', null)
  draw()
}

// ---------- Échange avec GitHub ----------

/** Version du gist gardée sur le téléphone : GitHub répond 304, sans rien renvoyer, s'il n'a pas changé. */
let etag = null
function setEtag(value) {
  etag = value
  store.set('etag', value)
}
let readAt = 0
let timer = null
const WAITING_MS = 15_000
const STALE_MS = 60_000
/** Un seul échange à la fois. */
let chain = Promise.resolve()
const serial = (job) => (chain = chain.then(job, job))

const headers = (more = {}) => ({ Accept: 'application/vnd.github+json', ...(canSend() ? { Authorization: `Bearer ${token}` } : {}), ...more })
/** Un refus du jeton, pas la limite de débit de GitHub. */
const refuses = (response) => (response.status === 401 || response.status === 403) && response.headers.get('x-ratelimit-remaining') !== '0'

/** Les fichiers du gist et sa version, ou null s'il n'a pas changé. */
async function readGist() {
  const response = await fetch(`https://api.github.com/gists/${gist}`, { headers: headers(etag ? { 'If-None-Match': etag } : {}), cache: 'no-store' })
  if (response.status === 304) return null
  if (canSend() && refuses(response)) {
    // La liste se lit encore sans le jeton ; les modifications attendent un nouveau lien.
    tokenRefused = true
    return readGist()
  }
  if (!response.ok) throw new Error(`GitHub ${response.status}`)
  return { files: (await response.json()).files ?? {}, version: response.headers.get('ETag') }
}

/** Le texte d'un fichier du gist ; GitHub coupe ceux de plus de 1 Mo et donne leur adresse entière. */
async function contentOf(file) {
  if (!file?.truncated) return file?.content
  const response = await fetch(file.raw_url)
  if (!response.ok) throw new Error(`GitHub ${response.status}`)
  return response.text()
}

/** Met les modifications en attente dans le gist. */
async function writeQueue() {
  if (!canSend()) return
  const content = queueContent(pending)
  sending = true
  draw()
  try {
    const response = await fetch(`https://api.github.com/gists/${gist}`, { method: 'PATCH', headers: headers({ 'Content-Type': 'application/json' }), body: JSON.stringify({ files: { [QUEUE_FILE]: { content } } }) })
    if (refuses(response)) tokenRefused = true
    if (!response.ok) throw new Error(`GitHub ${response.status}`)
    setEtag(null)
    // Une modification ajoutée pendant l'envoi attend le suivant.
    dirty = content !== queueContent(pending)
    saveQueue()
  } finally {
    sending = false
  }
}

/** Les réponses de PrintOS : ce qui est traité sort de la file, que PrintOS retrouve ensuite vide. */
function settleAnswers(files) {
  const { waiting, done: answered } = settle(pending, readAnswers(files))
  const inGist = queueIds(files[QUEUE_FILE]?.content)
  // shortcut: deux pages ouvertes avec le jeton (Safari et l'icône) n'ont qu'un fichier ; celle dont la file a été remplacée la renvoie ici.
  if (answered.length > 0 || waiting.some((item) => !inGist.includes(item.action.id))) dirty = true
  pending = waiting
  done = [...answered, ...done]
  saveQueue()
}

/** Relit le gist : la liste, les photos et les réponses, puis envoie ce qui attend. */
function update() {
  return serial(async () => {
    try {
      const read = await readGist()
      readAt = Date.now()
      if (read) {
        const text = await contentOf(read.files['printos-prix.json'])
        list = readList(text)
        // Sans les photos (réseau coupé au milieu), les dernières reçues restent.
        const photosText = await contentOf(read.files['printos-photos.json']).catch(() => undefined)
        if (photosText !== undefined) photos = readPhotos(photosText)
        // Tout est gardé : à la prochaine ouverture, GitHub n'a rien à renvoyer si rien n'a changé.
        const kept = store.set('liste', text) && photosText !== undefined && store.set('photos', photosText)
        setEtag(kept ? read.version : null)
        settleAnswers(read.files)
        buildProducts()
      }
      tell('etat', '')
    } catch (error) {
      const cause = error instanceof TypeError ? 'Pas de réseau' : 'GitHub ne donne pas la liste'
      tell('etat', list.updatedAt ? `${cause} : tu vois celle du ${moment(list.updatedAt)}.` : `${cause} : vérifie ta connexion, puis rouvre la page.`)
    }
    if (dirty) await writeQueue().catch(() => {})
    draw()
    wait()
  })
}

/** Remplace les modifications en attente et les envoie ; gardées sur le téléphone tant que le réseau manque. */
function send(items) {
  pending = items
  dirty = true
  saveQueue()
  return serial(async () => {
    if (dirty) await writeQueue().catch(() => {})
    draw()
    wait()
  })
}

/** Tant qu'une modification attend, la page guette la réponse de PrintOS. */
function wait() {
  clearTimeout(timer)
  if ((pending.length > 0 || dirty) && canSend() && document.visibilityState === 'visible') timer = setTimeout(() => void update(), WAITING_MS)
}

// ---------- Départ ----------

function start() {
  // L'adresse du gist et le jeton arrivent après le #, jamais envoyé au serveur de la page ; le jeton quitte l'adresse aussitôt.
  const link = readLink(location.hash)
  if (link.gist) store.set('gist', link.gist)
  if (link.token) {
    store.set('jeton', link.token)
    history.replaceState(history.state, '', `${location.pathname}${location.search}#${link.gist ?? ''}`)
  }
  gist = link.gist ?? store.get('gist')
  token = link.token ?? store.get('jeton')
  if (!gist) return tell('etat', 'Ouvre le lien donné par PrintOS : Réglages, Téléphone.')
  // La dernière liste d'abord, tout de suite ; puis celle du réseau.
  photos = readPhotos(store.get('photos'))
  try {
    list = readList(store.get('liste'))
    etag = store.get('etag')
    view = history.state ?? HOME
    buildProducts()
    tell('etat', '')
    draw(true)
  } catch {
    // Première ouverture, ou liste gardée illisible : on attend le réseau.
  }
  void update()
}

history.scrollRestoration = 'manual'
addEventListener('popstate', (event) => {
  leave()
  view = event.state ?? HOME
  draw()
  scrollTo(0, places[view.name] ?? 0)
})
// Un autre lien ouvert dans la même page.
addEventListener('hashchange', () => location.reload())
addEventListener('online', () => gist && void update())
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && gist && (pending.length > 0 || Date.now() - readAt > STALE_MS)) void update()
})

for (const tab of document.querySelectorAll('.onglets button')) tab.addEventListener('click', () => openTab(tab.dataset.view))
for (const button of document.querySelectorAll('.retour')) button.addEventListener('click', () => history.back())
for (const button of document.querySelectorAll('.plus')) wirePlus(button)
const openSent = () => go({ name: 'envois', product: view.product, tab: tabOf(view) })
$('recherche').addEventListener('input', showProducts)
$('recherche').addEventListener('keydown', (event) => event.key === 'Enter' && $('recherche').blur())
$('avis').addEventListener('click', openSent)
$('voir-envois').addEventListener('click', openSent)
$('coller-lien').addEventListener('click', openSent)
$('offre').addEventListener('input', showOffer)
$('modifier').addEventListener('click', () => (canSend() ? go({ name: 'changer', product: view.product }) : openSent()))
$('calcul-produit').addEventListener('click', () => go({ name: 'calcul', product: view.product }))
$('changer-form').addEventListener('input', showEditSums)
$('changer-form').addEventListener('submit', submitEdit)
$('calcul-champs').addEventListener('input', showCalcResult)
$('depense-form').addEventListener('submit', submitExpense)
$('depense-montant').addEventListener('input', () => showSum('depense-montant', typed('depense-montant', readEuros) ?? null, money))
$('enregistrer-lien').addEventListener('click', saveLink)
$('oublier-lien').addEventListener('click', forgetLink)
$('effacer-traites').addEventListener('click', () => {
  done = []
  saveQueue()
  draw()
})

start()
navigator.serviceWorker?.register('sw.js').catch(() => {})
