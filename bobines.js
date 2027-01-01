// Une bobine vue de face (PrintOS 2.26), le même dessin que src/renderer/components/spool.tsx de PrintOS.

/**
 * Les cercles à dessiner, du fond vers le dessus, dans un carré de 44. `level` (de 0 à 1) est la part qui reste : c'est la
 * surface du disque de filament qui la suit, pas son rayon.
 */
export function spoolCircles(level) {
  // Moyeu de rayon 7 (7² = 49), bobine pleine de rayon 18 (18² = 49 + 275).
  const radius = Math.sqrt(49 + 275 * Math.min(1, Math.max(0, level)))
  const turns = [9.5, 12, 14.5, 17].filter((r) => r < radius - 0.8).map((r) => ({ name: 'turn', r }))
  return [{ name: 'flange', r: 21 }, ...(level > 0.005 ? [{ name: 'filament', r: radius }, ...turns] : []), { name: 'hub', r: 6.4 }]
}
