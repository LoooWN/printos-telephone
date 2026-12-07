# Prix plancher

Calculateur de négociation de PrintOS, à ajouter à l'écran d'accueil du téléphone.

La page ne contient **aucune donnée**. Elle lit la liste des prix (nom, prix affiché, prix plancher ; depuis PrintOS 2.16, aussi les réglages de coût ;
depuis PrintOS 2.19, la fiche de chaque produit « Prêt » ou « Brouillon » avec son coût, et le stock par couleur ; depuis
PrintOS 2.20, la vignette de chaque produit, dans un second fichier `printos-photos.json`, et le prix minimum) dans le gist
secret que PrintOS met à jour, dont l'adresse suit le `#` du lien donné par PrintOS (Réglages → Téléphone), et garde
la dernière liste reçue sur le téléphone.

- `index.html` : la page.
- `photos.js` : lecture des vignettes (PrintOS 2.20), seulement des images JPEG en base64 sous un nom de photo.
- `modele.js` : lien du modèle (PrintOS 2.23), bouton « Voir sur MakerWorld ↗ » en bas de la fiche ; seulement une
  adresse `http` ou `https`, sinon pas de bouton.
- `demandes.js` : modifications faites sur le téléphone (PrintOS 2.25) — changer le prix, le poids ou la durée d'un
  produit, ajouter une dépense. Elles demandent le **lien pour modifier** de PrintOS (Réglages → Téléphone, « Copier le
  lien pour modifier ») : il porte le jeton GitHub après le `#`, que la page garde sur le téléphone puis retire de
  l'adresse (ou se colle dans « Modifier depuis le téléphone »). La page écrit sa file dans `printos-demandes.json`,
  dont elle est la seule à écrire ; PrintOS (PC ou Mac) la lit toutes les 30 secondes, inscrit chaque modification si
  le produit n'a pas changé entre-temps dans PrintOS, et répond dans `printos-reponses-<ordinateur>.json`. Une
  modification reste « en attente » jusqu'à sa réponse (« inscrite » ou « refusée », avec la raison), puis sort de
  la file ; sans réseau, elle reste sur le téléphone et part plus tard. Une liste d'un PrintOS plus ancien ne propose
  pas de modifier.
- `verdict.js` : la règle (accepter dès le plancher ; prix affiché déjà sous le plancher : tenir ce prix ; sinon contre-proposer le milieu entre l'offre et le prix affiché,
  arrondi à l'euro supérieur, jamais sous le plancher ni au-dessus du prix).
- `calcul.js` : le calculateur libre (PrintOS 2.16) — poids et durée tapés à la main → coût, prix conseillé, plancher,
  bénéfice et marge, avec le même calcul que `src/core/pricing.ts` de PrintOS et les réglages de coût envoyés dans le gist.
  Depuis PrintOS 2.19 : lignes fixes d'un produit (licence payée à chaque vente) pour « Calculer à partir de ce produit »,
  et `addUp` pour les additions dans les cases (`120+35`). Depuis PrintOS 2.20 : prix minimum (ni le prix conseillé ni le
  plancher en dessous) et plancher jamais au-dessus du prix conseillé ; une liste plus ancienne garde l'ancienne règle.

Écrans (PrintOS 2.19) : fiche d'un produit (prix, plancher, réponse à une offre et ce qu'elle rapporte, coût ligne par
ligne, poids, durée, dimensions, calcul à partir du produit), Stock (couleurs disponibles, grammes, bobines, « bas »).
Depuis PrintOS 2.20 : vignette du produit dans la liste et en tête de sa fiche, gardée pour l'usage sans réseau.
Une liste d'un PrintOS plus ancien s'affiche encore (prix et plancher seulement).
- Vérifier : `node --test` (les chiffres attendus du calculateur viennent de PrintOS).
