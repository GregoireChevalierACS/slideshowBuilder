# Feuille de route

Chaque phase a un critère de fin vérifiable. L'état réel et les pièges rencontrés sont notés au fil de l'eau.

| Phase                       | Contenu                                                                                                                   | Terminé quand…                                                                                          | État     |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | -------- |
| **0. Socle**                | Monorepo pnpm, TypeScript strict, ESLint, dependency-cruiser, Husky, commitlint, CI, ADR                                  | Un commit mal formé ou un import interdit fait échouer la CI                                            | terminée |
| **1. Calcul des gains**     | Value Objects (`Durée`, `Montant`, `Fréquence`, `Effectif`…), `EstimationDeGain`, Strategies de coût, Stryker, fast-check | 100 % de couverture, score de mutation ≥ 80 %, propriétés vertes, scénarios de référence justifiés      | terminée |
| **2. Conception**           | Catalogue de `Brique`, Specifications d'automatisabilité, `ArchitectureProposée`                                          | Un jeu de processus types (devis, facturation, mails entrants, relances) donne l'architecture attendue  | terminée |
| **3. Construction du deck** | `Diagnostic` figé et versionné → liste de `Diapositive` selon les paramètres (public, durée)                              | Même diagnostic + mêmes paramètres ⇒ même deck (propriété)                                              | terminée |
| **4. Persistance, serveur** | SQLite, migrations, dépôts, contract tests Fake/SQLite, zod, Problem Details                                              | La suite de contrats passe sur les deux adapters, le smoke test du build passe                          | terminée |
| **5. Saisie**               | Formulaires au clavier, modèles de processus pré-remplis, sauvegarde automatique                                          | Un entretien type se saisit en moins de 10 minutes sans souris                                          | terminée |
| **6. Présentation**         | Gabarits de diapositives, schémas Mermaid, mode présentation, export PDF                                                  | E2E Playwright vert, captures visuelles stables                                                         | terminée |
| **7. Extras**               | Export PPTX, import et export JSON, thème aux couleurs du prospect, ROI                                                   | Selon les retours du terrain                                                                            | terminée |
| **8. Premier cas terrain**  | Saisonnalité, coût de la solution et options d’hébergement, tâches abandonnées, modèles de processus d’artisan            | Un diagnostic réel se saisit et se présente sans contournement                                          | terminée |
| **9. Passe visuelle**       | Charte du deck (rubriques, pied de page, chiffres alignés, badges), interface harmonisée, miniatures réparées             | Le deck a la tenue d’un document de conseil, et aucune réduction ne déborde                             | terminée |
| **10. Thèmes et graphes**   | Trois thèmes du deck, une couleur par processus, graphes maison, rentabilité, « par où commencer »                        | Les trois thèmes passent le contrôle de débordement sur un petit diagnostic et sur le diagnostic chargé | en cours |

## Phase 0 — notes

- Stryker est installé en phase 1, avec le premier code du domaine : sans code, il n'y a rien à muter. Il a révélé une incompatibilité silencieuse avec Vitest 5 (voir [ADR 0003](docs/adr/0003-versions-de-l-outillage.md)).
- Le numéro `N` du commit du jour n'est pas vérifié automatiquement (il dépend des branches et des fusions) ; la date, le format et le type le sont.
- TypeScript reste en 6.0 et Node passe en 24 LTS : voir [ADR 0003](docs/adr/0003-versions-de-l-outillage.md).

## Phase 1 — notes

- Modèle de calcul : voir [ADR 0004](docs/adr/0004-modele-de-calcul-des-gains.md). Le retour sur investissement (coût de réalisation, délai de retour) est reporté en phase 7.
- Les accès indexés (`tableau[i] ?? 0`) créaient des branches inatteignables avec `noUncheckedIndexedAccess`, détectées par le seuil de couverture des branches : l'arrondi renvoie désormais chaque élément avec sa valeur arrondie.
- Une alerte de cohérence signale les fréquences d'équipe saisies par personne (plus d'un temps plein par an sur une seule tâche).
- **Bug trouvé par fast-check** : le total dépendait de l'ordre de saisie quand la somme exacte tombait sur ,5 (l'addition flottante n'est pas associative). Les valeurs sont désormais additionnées dans un ordre canonique ; le contre-exemple est conservé comme test de régression.

## Phase 2 — notes

- Conception : voir [ADR 0005](docs/adr/0005-conception-par-regles-composables.md). Catalogue de 21 briques, dont signature électronique, paiement en ligne, synchronisation d'agenda et deux briques d'IA.
- Stryker a révélé que les textes de justification, lus par le client, n'étaient pas testés : ils font désormais partie du contrat.
- Correctif de sécurité : `qs` forcé en 6.16.0 (dépendance transitive de Stryker épinglée en 6.15.1).

## Phase 3 — notes

- Diagnostic versionné et deck décrit en données : voir [ADR 0006](docs/adr/0006-deck-decrit-en-donnees.md). Pas de diapositive « Qui suis-je ».
- Le coût actuel (euros et ETP) a été ajouté à l'estimation des gains pour la diapositive « Le coût caché ».
- Stryker a révélé qu'une date préfixée (`xx-1910-10-05`) aurait donné une année NaN.

## Phase 4 — notes

- Couche application : voir [ADR 0007](docs/adr/0007-couche-application-et-format-de-saisie.md). Format de saisie JSON vérifié par aller-retour, ports, contrat du dépôt, concurrence optimiste.
- Le test de révision concurrente a révélé que la version annoncée en cas de conflit était fausse d'une unité.
- Couverture de 100 % exigée aussi sur la couche application.
- Serveur : voir [ADR 0008](docs/adr/0008-serveur-http-local.md). `node:sqlite`, migrations testées en aller-retour, contrat du dépôt rejoué sur SQLite, Fastify avec Problem Details et contrôle de l'en-tête `Host`.
- Le smoke test a révélé que tsdown produit `main.mjs` ; sous Windows, le fichier SQLite reste verrouillé tant que le processus n'est pas terminé.

## Phase 5 — notes

- Interface : voir [ADR 0009](docs/adr/0009-interface-web.md). Accueil, ouverture d'un diagnostic, paramètres des raccourcis, 13 modèles de processus (taux suggérés par la conception), contrat d'échange partagé et vérifié côté serveur.
- Écran d'entretien : trois colonnes, formulaire en six sections, chiffres du domaine en direct, sauvegarde automatique sérialisée, conflit 409, alertes de cohérence.
- Critère de fin vérifié : le parcours Playwright saisit un entretien complet au clavier seul, contre le livrable compilé, en quelques secondes.
- Le parcours E2E a trouvé un vrai bug : au clavier, chaque lettre tapée dans la liste des modèles réappliquait le modèle, et le processus était renommé « … (2) » à cause de lui-même.
- Les tests de composants ont révélé un défaut d'accessibilité : unité et message d'erreur étaient dans le libellé du champ, et polluaient son nom accessible.

## Phase 6 — notes

- Rendu : voir [ADR 0010](docs/adr/0010-rendu-de-la-presentation.md). Diapositives en `cqw`, pagination à l'affichage, schéma SVG maison, plein écran, vue présentateur synchronisée, PDF par l'impression du navigateur.
- Critère « captures visuelles stables » remplacé par un contrôle E2E de débordement (diapositives et boîtes du schéma) sur un deck chargé, plus le comptage des pages du vrai PDF.
- Le contrôle de débordement a trouvé la diapositive « Ce que nous avons observé » trop pleine (noms longs) ; des captures relues à l'œil ont trouvé le texte SVG du schéma qui sortait de ses boîtes, invisible pour le contrôle tant qu'il était en SVG, et des barres de gains écrasées par une mauvaise échelle.
- Correctif de sécurité : `qs` 6.16.1.

## Phase 7 — notes

- Import et export JSON : voir [ADR 0011](docs/adr/0011-export-et-import-des-diagnostics.md). Historique complet, fichier validé en entier avant écriture, import idempotent qui complète un historique poursuivi ailleurs sans jamais écraser un historique divergent.
- Piège : Windows ne distingue pas la casse des noms de fichier ; `ExportDeDiagnostics.ts` à côté de `exportDeDiagnostics.ts` écrase le second. Le type du fichier vit donc dans `FichierDExport.ts`.
- Le test E2E de présentation comptait l'aperçu avant son affichage (`count()` n'attend pas) : échec intermittent sur machine chargée, corrigé.
- Bilan : import et export JSON (ADR 0011), thème du prospect (ADR 0016), retour sur investissement traité par le coût par heure récupérée (ADR 0013). L'export PPTX n'est pas fait : le PDF suffit à ce jour, il sera repris si un prospect demande à retoucher le deck.
- Outillage (2026-11-23) : Vitest 5 sur Stryker 10.1, score de mutation inchangé ; TypeScript 7 attend typescript-eslint. Voir la révision de l'ADR 0003.

## Phase 8 — notes

Adaptation à un premier cas de terrain : un artisan dont l'activité se concentre sur quelques semaines par an. Les données du client ne sont jamais versionnées ; les tests utilisent un scénario équivalent, « artisan saisonnier ».

- Saisonnalité : voir [ADR 0012](docs/adr/0012-modele-de-calcul-saisonnier.md). Semaines de pointe dans les hypothèses, fréquence saisonnière (en saison, hors saison), fréquences à une décimale, format d'export 2.
- La case « Activité saisonnière » a d'abord été placée avant la fréquence : le parcours E2E au clavier a montré qu'elle décalait toute la saisie courante. Elle est maintenant en fin de section.
- Coût de la solution : voir [ADR 0013](docs/adr/0013-cout-de-la-solution.md). Options d'hébergement (3 au plus), coût sur 1 an et sur 3 ans, coût par heure récupérée, diapositive après les gains, format d'export 3.
- Le contrôle de débordement a fixé les limites des options : 4 points de 80 caractères débordaient de 40 % ; 3 points de 40 caractères tiennent avec la réserve.
- Le test de l'écran d'entretien a trouvé que la sauvegarde automatique n'envoyait que le prospect, les hypothèses et les processus : les options n'auraient jamais été enregistrées.
- Police embarquée : voir [ADR 0014](docs/adr/0014-police-embarquee.md). La CI a fait déborder la diapositive des options sous Linux (un point de 40 caractères sur deux lignes) alors qu'elle passait sous Windows avec une marge confortable. Inter est désormais embarquée : même rendu partout, PDF compris.
- Tâches abandonnées : voir [ADR 0015](docs/adr/0015-taches-abandonnees.md). Une tâche qui n'est plus faite sort du coût caché et du gain ; elle se chiffre à part en travail rattrapé, et la feuille de route la garde comme chantier. Format d'export 4.
- Modèles de processus d'artisan : questions récurrentes des clients, fin de chantier, dossiers de primes à la rénovation, planning des intervenants, mail d'envoi des devis (18 modèles en tout). Leurs niveaux d'automatisation chez un artisan type (facturation et messagerie par e-mail, plateforme et agenda sans accès) sont fixés par des tests.
- Thème du prospect : voir [ADR 0016](docs/adr/0016-theme-du-prospect.md). Couleur et logo sur la page de titre, couleur assombrie automatiquement si elle n'est pas lisible sur fond blanc, format d'export 5. Le test des champs facultatifs a trouvé qu'une modification des options aurait effacé le thème.
- La mise à jour de Playwright par Dependabot demande `pnpm --filter @slideshow/web exec playwright install chromium` en local.

## Phase 9 — notes

- Charte visuelle : voir [ADR 0017](docs/adr/0017-charte-visuelle.md).
- La revue des captures a trouvé les miniatures de l'écran de lancement et de la vue présentateur illisibles : les tailles en `cqw` se mesuraient sur la fenêtre. Un nouveau test E2E les contrôle ; il échoue sur l'ancien code.
- Inter rapproche le « 1 » de l'espace fine qui le suit (« 1514 € ») et élargit le trait d'union en chiffres tabulaires (« e - mails ») : les chiffres tabulaires ne s'appliquent qu'aux nombres.
- Même avec la police embarquée, le rendu diffère légèrement entre Windows et Linux : la diapositive des options, à 15 px de la réserve, a échoué en CI. Elle garde désormais plus de 50 px de mou. Règle retenue : viser au moins 40 px au-delà de la réserve sur le cas chargé.

## Phase 10 — notes

- Thèmes du deck et graphes : voir [ADR 0019](docs/adr/0019-themes-du-deck-et-graphes.md). Atlas, Nuit et Marque du client, choisis au lancement et retenus dans l'adresse ; un numéro et une couleur par processus ; nouvelles diapositives « Rentabilité » et « Par où commencer ».
- La solution d'un processus affichait les taux suggérés par la conception alors que les gains utilisent les taux saisis : le client voyait deux pourcentages contradictoires. Elle montre désormais les taux retenus ; la suggestion, si elle diffère, va dans les notes.
- L'annexe donne enfin de quoi refaire chaque calcul à la main : durée d'une exécution, fréquence, personnes, taux retenus et coût horaire.
- Le contrôle de débordement mesure maintenant chaque élément du contenu, pas seulement le dernier : il a trouvé une légende sous le pied de page (architecture du diagnostic chargé) et une case de légende tronquée qui dépassait, invisible, de son cadre.
- Les listes réparties sur plusieurs pages sont équilibrées (5 + 5 plutôt que 7 + 3), et les barres de chaque page gardent l'échelle de toute la liste.
- Piège : une rangée de numéros en `flex-wrap`, dimensionnée en `cqw`, dans une grille, a fait passer la mise en page d'une diapositive de la maquette à 2 s. Les rangées sont en `inline-block`.
