# 0019 — Thèmes du deck et graphes

- **Date :** 2026-11-29
- **Statut :** acceptée
- **Révise :** [ADR 0016](0016-theme-du-prospect.md) (la couleur du prospect hors de la page de titre, pour le thème Marque) et [ADR 0017](0017-charte-visuelle.md) (une couleur par processus)
- **Complète :** [ADR 0006](0006-deck-decrit-en-donnees.md) et [ADR 0010](0010-rendu-de-la-presentation.md)

## Contexte

Le deck avait la tenue d'un document de conseil (ADR 0017), mais ses chiffres étaient surtout des listes et des tableaux : le dirigeant devait lire pour comprendre. Une maquette, validée par l'utilisateur, propose des graphes à la place des listes, trois habillages au choix et deux diapositives nouvelles. Elle a aussi relevé deux contraintes :

- **les noms longs** heurtaient les barres quand les colonnes étaient figées ;
- **la mise en page de Chromium** s'effondre quand des grilles imbriquées et des rangées `flex-wrap` sont dimensionnées en `cqw` : une seule diapositive a pris 2 s, l'écran de lancement en affiche une vingtaine plus la page d'impression.

## Décision

### Trois thèmes, choisis au lancement

- **Atlas** (par défaut) : fond blanc, encre marine `#0f1c3a`, une couleur par processus.
- **Nuit** : fond marine `#0f1a33`, chiffres blancs, couleurs lumineuses ; le potentiel annuel est annoncé dès la page de titre.
- **Marque du client** : la couleur du prospect (rendue lisible par le domaine, ADR 0016) porte tout le deck : grand bloc et logo sur la page de titre, bandeau teinté des titres, graphes dans sa teinte. Sans couleur saisie, le bleu de l'application (`#1f5fbf`). Les teintes claires sont dérivées par `color-mix`, sans calcul dans le code.
- Le thème se choisit sur l'écran de lancement comme le public et la durée, et se retient dans l'adresse (`theme=atlas|nuit|marque`, valeur absente ou inconnue : Atlas). La vue présentateur, la diffusion et le PDF suivent le même.
- Le thème ne change que des jetons CSS (`--d-*`, `--p1` à `--p8`) : un seul rendu par diapositive, aucune donnée du domaine ne dépend du thème.

### Une couleur et un numéro par processus

- **Le numéro d'un processus est sa place dans le diagnostic**, tâches abandonnées comprises, le même sur toutes les diapositives. Le domaine le fournit partout où un processus est cité (`RepereDeProcessus`).
- **Sa couleur en découle** : palette claire `#257de0 #f47230 #00b894 #f2a600 #ee7fac #008a17 #6a4ce2 #ec4647`, palette Nuit `#338ced #e76624 #00a888 #d28e05 #e24d8b #0aac23 #9887ef #eb6263`, validées pour le daltonisme et déjà utilisées par l'interface. Au-delà de huit, gris : une couleur ne se recycle jamais. La couleur ne porte jamais seule l'information : un numéro carré l'accompagne.
- **Le chiffre posé sur la couleur** prend, créneau par créneau, la plus lisible des deux encres : blanc sur le bleu, le vert et le violet ; marine sur l'orange, l'aqua, le jaune, le rose et le rouge (Atlas) ; marine partout en Nuit. Toutes les paires atteignent 4,5 : 1, sauf deux en Atlas : le bleu `#257de0` (4,1 : 1 avec le blanc comme avec le marine) et le rouge `#ec4647` (4,4 : 1 avec le marine). Le chiffre y est en gras, au-dessus du seuil de 3 : 1 des caractères gras.

### Les graphes

SVG ou HTML maison, aucune bibliothèque :

| Diapositive                     | Graphe                                                                                                                         |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Titre                           | Atlas : barre segmentée des heures par processus ; Nuit : potentiel annuel ; Marque : bloc couleur, logo                       |
| Observation                     | chiffres, outils en pastilles, processus numérotés                                                                             |
| Coût caché                      | gaufre de 52 semaines du temps plein d'une personne, colorée par processus ; deux lignes par personne au-delà d'un temps plein |
| Processus par processus         | barre du temps passé dans chaque ligne, à l'échelle de toute la liste                                                          |
| Architecture                    | familles de briques en colonnes, numéros des processus qui s'en servent, cadre des briques d'IA                                |
| Solution d'un processus         | parcours source → briques → cible, jauge des taux retenus                                                                      |
| Gains attendus                  | barre prudente pleine, optimiste en clair                                                                                      |
| Options                         | plages de coût par heure sur une échelle commune, puis inclus et limites                                                       |
| **Rentabilité** (nouvelle)      | gains cumulés face au coût cumulé de chaque option, point « remboursé »                                                        |
| Feuille de route                | gains cumulés étape par étape, la part déjà acquise en contour                                                                 |
| **Par où commencer** (nouvelle) | le premier chantier, sa part du potentiel, trois étapes                                                                        |
| Hypothèses                      | calendrier, et pour chaque processus de quoi refaire le calcul à la main                                                       |

- **Listes adaptatives** : la hauteur des lignes et la taille du texte suivent le nombre de lignes de la page (variable `--n`, `clamp()`). Les colonnes sont fixes (`minmax(0, …)` et une colonne de valeur en `em`) : toutes les barres d'une page ont la même échelle, et un nom long revient à la ligne dans sa colonne sans toucher sa barre.
- **Pagination équilibrée** : une liste trop longue est répartie en pages aussi égales que possible (10 lignes en 5 + 5, pas 7 + 3), et l'échelle des barres est celle de toute la liste.
- **Mise en page sobre pour Chromium** : peu de grilles imbriquées, rangées de pastilles, de numéros et de légendes en `inline-block` plutôt qu'en `flex-wrap`. L'écran de lancement du diagnostic chargé (28 miniatures et la page d'impression) se rend en 0,15 à 0,3 s, dont 0,03 à 0,13 s de mise en page.
- **Apparition animée en plein écran seulement** : les barres poussent, la courbe se trace, la gaufre se remplit, en moins d'une seconde. Jamais dans les miniatures, la vue présentateur ni le PDF, et rien si le système demande moins de mouvement (`prefers-reduced-motion`). Vérifié par un test E2E.

### Ce que le domaine ajoute (le deck reste décrit en données, ADR 0006)

- un numéro stable partout où un processus est cité ;
- la répartition des heures par tâche faite aujourd'hui (titre, coût caché) et le temps plein de référence ;
- pour la solution d'un processus : les outils source et cible, le temps actuel, et **les taux retenus** du processus, ceux du calcul des gains. La suggestion de la conception, quand elle diffère, va dans les notes du présentateur : le client ne voit plus deux pourcentages contradictoires ;
- pour la feuille de route : ce que les étapes précédentes rapportent déjà, et le potentiel total ;
- pour les hypothèses : la durée d'une exécution, la fréquence (régulière ou en saison et hors saison), les personnes et les taux retenus de chaque processus ;
- **`Rentabilite`** (`calculerLaRentabilite`) : le gain annuel (fourchette), le gain prudent d'un mois, et pour chaque option le départ (mise en place et matériel), les frais mensuels, le mois du remboursement et le solde de la première année. Hypothèse prudente : gain bas face aux frais hauts. L'option remboursée la première titre la diapositive (« Remboursé en deux mois »), à égalité la première saisie. La courbe couvre 6, 12, 24 ou 36 mois, la plus courte qui montre ce remboursement ; au-delà de trois ans, « Rentabilité sur trois ans ». Une ligne discrète précise qu'il s'agit de la valeur du temps libéré, comptée dès la mise en service ; la formule est dans les notes du présentateur ;
- **`ParOuCommencer`** : le premier chantier de `ordonnerLesChantiers`, sa valeur haute rapportée au potentiel de toute la feuille de route, et le nombre de chantiers.

L'ordre des chantiers et le traitement des tâches abandonnées dans la feuille de route ne changent pas.

### Inclusion selon le public et la durée

| Diapositive      | Courte | Complète, dirigeant | Complète, technique |
| ---------------- | :----: | :-----------------: | :-----------------: |
| Rentabilité      |   ✓    |          ✓          |          ✓          |
| Par où commencer |   ✓    |          ✓          |          ✓          |

- **Rentabilité** suit la règle des options : présente dès qu'une option est saisie, juste après elles, quels que soient le public et la durée. C'est l'argument du dirigeant, et la version courte garde déjà les options.
- **Par où commencer** suit la règle de la feuille de route, présente dans toutes les versions : c'est la conclusion du récit, juste après la feuille de route et avant l'annexe. Sans aucun processus, il n'y a pas de chantier par où commencer, donc pas de diapositive.
- La version courte reste extraite de la complète (propriété inchangée).

## Ce que cette décision révise

- **ADR 0016** : la couleur du prospect restait sur la page de titre, pour la lisibilité. Le thème Marque l'étend à tout le deck ; la lisibilité est tenue de la même façon (couleur assombrie par le domaine, texte blanc sur la couleur pleine, teintes claires seulement en fond). Atlas et Nuit gardent la couleur du prospect sur la page de titre seule.
- **ADR 0017** : l'accent unique et le « deck reste clair » cèdent la place à une couleur par processus et à un thème sombre au choix. La sobriété demeure : pas d'ombre, pas de dégradé, la couleur porte une information.

## Alternatives écartées

- **Une bibliothèque de graphes** (Chart.js, D3…) : du poids, un rendu asynchrone à attendre avant l'impression, et des graphes simples que le SVG fait en quelques lignes.
- **Recycler les couleurs au-delà de huit processus** : deux processus de même couleur se confondraient d'une diapositive à l'autre.
- **Le thème dans la saisie du diagnostic** : c'est un choix de présentation, comme le public ; il ne change aucun chiffre et n'a pas à créer de version.
- **Exporter le PDF du thème Nuit en clair** : le présentateur choisit le thème du PDF au lancement ; Atlas reste là pour l'impression.
- **Des noms courts saisis pour les légendes** : un champ de plus à remplir en rendez-vous. Les légendes tronquent le nom, le numéro reste le repère.

## Conséquences

- ✅ Le client suit chaque processus par sa couleur et son numéro, de l'observation à la feuille de route.
- ✅ Les montants deviennent des graphes lisibles d'un coup d'œil, et la question « en combien de temps c'est remboursé ? » a sa diapositive.
- ✅ Le contrôle E2E couvre les trois thèmes, un petit diagnostic et le diagnostic chargé, et mesure chaque élément du contenu (pas seulement le dernier) contre la réserve de 10 %.
- ❌ La feuille de style grossit encore : 42 Ko, 10 Ko compressés (contre 28 Ko et 7 Ko).
- ❌ Le PDF du thème Nuit consomme beaucoup d'encre s'il est imprimé.
- ❌ Les légendes tronquent les noms très longs : le numéro et la couleur restent le repère, le nom complet est sur l'observation et le tableau.
