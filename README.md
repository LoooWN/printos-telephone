# PrintOS sur le téléphone

La page du téléphone de PrintOS, à ajouter à l'écran d'accueil : les produits en photos, la réponse à une offre, le
calcul d'un prix, le stock, et les modifications envoyées à PrintOS.

La page ne contient **aucune donnée**. Elle lit un gist secret de GitHub que PrintOS met à jour, dont l'adresse suit le
`#` du lien donné par PrintOS (Réglages → Téléphone) : `printos-prix.json` (produits « Prêt » et « Brouillon », réglages de
coût, stock par couleur ; jamais de client) et `printos-photos.json` (petites photos). La dernière liste reçue reste sur
le téléphone : la page s'ouvre aussitôt avec elle, même sans réseau.

## Écrans

- **Produits** : trois photos par ligne, recherche ; au retour d'une fiche, la liste est restée à sa place.
- **Fiche** : prix, offre reçue, verdict, et la règle de prix (coût, plancher, ce que Logan gagne ou perd) qui suit
  l'offre tapée ; dimensions, poids, durée, lien du modèle, détail du calcul.
- **Calculer** : poids et durée tapés → coût, prix conseillé, plancher, marge ; aussi à partir d'un produit.
- **Stock** : une bobine dessinée par couleur, qui diminue comme la vraie ; les couleurs à racheter d'abord.
- **Dépense**, et **changer le prix, le poids ou la durée** d'un produit (PrintOS 2.26) : voir « Modifier » plus bas.

Une liste de PrintOS 2.25 s'affiche encore (le PC et le Mac ne se mettent pas à jour le même jour), sans ce qu'elle n'a
pas : rien à modifier, bobines dessinées pleines.

## Modifier depuis le téléphone

Il faut le **lien pour modifier** de PrintOS (Réglages → Téléphone, « Copier le lien pour modifier »), à coller une fois
dans la page. Il porte un jeton GitHub après le `#` : la page le garde sur le téléphone et le retire aussitôt de
l'adresse. Ce lien ne se donne à personne.

La page écrit les modifications en attente dans `printos-demandes.json`. PrintOS, sur le PC ou le Mac, les lit toutes les
30 secondes, inscrit chacune si le produit n'a pas changé entre-temps, et répond dans son propre fichier
`printos-reponses-<ordinateur>.json`. Une modification reste « en attente » jusqu'à sa réponse : inscrite, ou refusée avec
la raison. Changer d'avis avant la réponse remplace la demande. Sans réseau, elle reste sur le téléphone et part plus tard.

## Fichiers

- `index.html`, `page.css`, `page.js` : la page. Elle n'exécute que ses propres fichiers et ne parle qu'à GitHub
  (`Content-Security-Policy`).
- `liste.js` : lecture de la liste ; `photos.js` : des petites photos (JPEG ou WebP) ; `modele.js` : du lien du modèle.
- `verdict.js` : la réponse à une offre. Accepter dès le plancher ; prix affiché déjà sous le plancher : tenir ce prix ;
  sinon contre-proposer le milieu entre l'offre et le prix affiché, arrondi à l'euro supérieur, jamais sous le plancher ni
  au-dessus du prix.
- `calcul.js` : le même calcul que `src/core/pricing.ts` de PrintOS, et la lecture de ce qui est tapé (`120+35`, `2 h 48`).
- `regle.js`, `bobines.js` : les mêmes dessins que `price-bar.ts` et `spool.tsx` de PrintOS.
- `demandes.js` : les modifications, leur file et leurs réponses.
- `sw.js` : la page sans réseau. À chaque ouverture, il prend la version en ligne, tous les fichiers ou aucun ; au bout de
  3 secondes sans réponse, la dernière copie. Un nouveau fichier de la page s'ajoute à sa liste (les tests le rappellent).
- `titres.woff2` : Zen Maru Gothic (licence SIL OFL, `OFL.txt`) ; `icone-180.png` : l'icône de l'écran d'accueil.

Pas de fichier `manifest` : l'icône ajoutée à l'écran d'accueil garde ainsi l'adresse de la liste.

Vérifier : `node --test` (les chiffres attendus viennent de PrintOS).
