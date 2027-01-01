// Règle de prix (PrintOS 2.26) : même calcul que src/core/price-bar.ts de PrintOS, avec l'offre de l'acheteur en plus.

/**
 * Une barre de 0 au plus grand du prix, du coût et du plancher. `cost`, `gain`, `loss` et `floor` sont des parts de cette
 * barre, de 0 à 1 ; `loss` est la fin du coût que l'offre ne couvre pas. L'offre déplace le gain, pas l'échelle.
 */
export function priceBar({ priceCents, costCents, floorCents, offerCents = priceCents }) {
  const scale = Math.max(priceCents, costCents, floorCents ?? 0, 1)
  const end = Math.min(offerCents, scale)
  return {
    cost: costCents / scale,
    gain: Math.max(0, end - costCents) / scale,
    loss: Math.max(0, costCents - end) / scale,
    floor: floorCents === null ? null : floorCents / scale,
    gainCents: offerCents - costCents,
  }
}
