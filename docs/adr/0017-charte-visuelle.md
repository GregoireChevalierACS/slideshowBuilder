# 0017 — Charte visuelle du deck et de l'interface

- **Date :** 2026-11-23
- **Statut :** acceptée, révisée le 2026-11-29 (voir « Révision » en fin de document) ; l’accent unique du deck est révisé par l’[ADR 0019](0019-themes-du-deck-et-graphes.md) (une couleur par processus, trois thèmes)
- **Complète :** [ADR 0010](0010-rendu-de-la-presentation.md) et [ADR 0014](0014-police-embarquee.md)

## Contexte

Le deck est remis au client en PDF : il doit avoir la tenue d'un document de conseil, pas d'un export d'outil. La revue visuelle de la phase 8 a relevé :

- **des diapositives sans repère** : ni rubrique, ni numéro de page, ni nom du document ;
- **des chiffres mal alignés**, et un séparateur de milliers invisible après un « 1 » (« 1514 € » à côté de « 7 812 € ») ;
- **des miniatures illisibles** sur l'écran de lancement et dans la vue présentateur, où le texte était aussi grand qu'en plein écran. Aucun test ne le voyait, car le contrôle de débordement ne regardait que le PDF.

## Décision

- **Une toile par diapositive** (`.toile`) sert de conteneur aux mesures en `cqw`. La diapositive se met à l'échelle de la place qu'on lui donne : miniature, plein écran ou page PDF. Un test E2E vérifie qu'aucune réduction ne déborde de son cadre.
- **Un cadre commun aux diapositives de contenu** :
  - une rubrique au-dessus du titre, qui donne le fil du récit (le constat, la solution, les gains, la suite, l'annexe) ;
  - un titre en encre sombre, souligné d'un filet ;
  - en présentation et dans le PDF, un pied de page avec le prospect, le nom du document et le numéro de page.
- **Une encre et un seul accent** (révisé par l’[ADR 0019](0019-themes-du-deck-et-graphes.md) : une couleur par processus, doublée d’un numéro) : encre `#14213d`, accent `#1f5fbf` avec sa version pâle pour les fonds. Le vert est réservé au positif : ce qui est inclus, le travail rattrapé, l'automatisation complète. La page de titre seule prend la couleur du prospect, en bande verticale (ADR 0016).
- **Les chiffres** :
  - les nombres utilisent des chiffres tabulaires, ce qui aligne les colonnes et rend visible le séparateur de milliers ;
  - les montants des tableaux sont alignés à droite et les totaux soulignés ;
  - les chiffres clés sont présentés en tuiles.
- **Le niveau d'automatisation est un badge coloré** (complète, assistée, notification), identique dans la feuille de route et sur les solutions.
- **L'interface reprend la même encre et le même accent** : une barre de navigation qui indique l'écran courant, un bouton principal par écran, et le panneau « En direct » coiffé d'un bandeau.
- **Le contrôle de débordement reste le juge** : chaque gabarit a été recompacté jusqu'à le passer, réserve de 10 % comprise, sur le diagnostic volontairement chargé.

## Alternatives écartées

- **Une bibliothèque de composants ou un framework CSS** : un seul fichier de styles et des jetons de couleur suffisent, sans dépendance ni surcharge.
- **La couleur du prospect sur tout le deck** : déjà écartée par l'ADR 0016, pour la lisibilité.
- **Des captures d'écran de référence** : écartées par l'ADR 0010 pour leur fragilité d'une machine à l'autre. Le contrôle mesuré, étendu aux miniatures, est plus robuste.

## Conséquences

- ✅ Un deck d'aspect professionnel, cohérent d'une diapositive à l'autre et avec l'outil.
- ✅ Les miniatures sont fiables, et un test les tient.
- ❌ Le pied de page et la rubrique prennent de la hauteur : les gabarits les plus denses (gains, observation) sont un peu plus serrés.

## Révision du 2026-11-29 : refonte visuelle

### Contexte

Le deck et l'interface fonctionnaient, mais leur aspect était inégal : des ombres et des cartes, un mode sombre bancal (le processus sélectionné devenait illisible : fond clair codé en dur, texte clair), et un formulaire de processus long, sans hiérarchie. Une première passe de refonte, trop décorative (barres d'accent colorées, pastilles d'état, dégradés, ombres portées, badges, disques sur la page de titre), a été écartée à la revue : elle avait l'allure d'une interface générée, pas d'un outil de cabinet.

### Décision

- **Un seul parti pris : la sobriété éditoriale.** Des filets fins neutres plutôt que des ombres et des cartes ; des coins peu arrondis (6 et 8 px) ; une typographie hiérarchisée (Inter, graisses 500 à 700, chiffres tabulaires) ; des alignements et des espacements réguliers. L'accent (`#1f5fbf`) ne sert plus qu'au bouton principal, aux liens, au focus, à l'élément sélectionné et, dans le deck, aux chiffres et aux barres qui portent le message.
- **L'élément actif ne se signale jamais par une barre colorée ni par une pastille.** Dans la barre de navigation, c'est le texte en gras souligné d'un trait fin ; dans la liste des processus, un fond légèrement teinté et le texte en gras ; l'état d'enregistrement est un texte discret (en couleur d'alerte seulement s'il faut agir).
- **Des jetons dans `styles.css`** : encre, texte discret, accent et sa version pâle, filets, contour de champ (au moins 3 : 1 contre la surface, WCAG 1.4.11), alerte, attention ; deux rayons ; la même palette en mode sombre, choisi par la préférence du système. Toutes les paires texte/fond du mode clair, du mode sombre et du deck ont été calculées à au moins 4,5 : 1.
- **Interface** :
  - boutons et champs de 44 px de haut, case à cocher agrandie à 22 px, focus de 3 px toujours visible (tracé en dedans dans les colonnes qui défilent) ;
  - l'accueil est une liste en lignes séparées par un filet ; l'état vide est un encadré en pointillé ;
  - le formulaire du processus est une suite de rubriques séparées par un filet, chacune titrée (numérotée par un compteur CSS, sans glyphe dans le texte) et accompagnée d'une ligne qui dit ce qu'on y demande ; l'outil source et l'outil cible sont deux colonnes côte à côte ; l'unité d'un champ est dans le champ ; le DOM et l'ordre de tabulation sont inchangés (le parcours E2E au clavier le vérifie) ;
  - le panneau « En direct » est un encadré à part, qui reprend les chiffres de la présentation sans décor ;
  - l'écran de lancement sépare les commandes (réglages, trois actions) des miniatures, numérotées sous leur cadre ; la vue présentateur donne le chronomètre en grand et les notes sans cadre.
- **Deck** :
  - la toile `.toile` est désormais le seul conteneur de mesure : `.diapositive` n'en est plus un, et 1 `cqw` vaut 1 % de la largeur de la diapositive (les mesures des descendants étaient jusqu'ici relatives à la zone de contenu, 12 % plus étroite) ;
  - en-tête : rubrique en gris (en-tête courant d'un rapport), titre, filet d'encre ; pied de page : prospect, document, numéro ;
  - page de titre : le titre en grand, une bande et le nom du prospect à sa couleur (ADR 0016), aucun autre ornement ;
  - tableaux sans cadre ni fond : en-tête gris, filet d'encre, total souligné ; chiffres en tuiles remplacés par deux chiffres sous un filet ; options d'hébergement en colonnes sous un filet d'encre ;
  - le niveau d'automatisation n'est plus un badge à fond coloré mais le texte seul, coloré (vert pour l'automatisation complète : le vert reste réservé au positif) ;
  - la densité suit le contenu (`:has()`) : peu de lignes ou deux options, plus d'air et des caractères plus grands ; sept lignes ou trois options, le gabarit serré que le contrôle de débordement vérifie ;
  - schéma d'architecture : coins à 4 px, outils sur fond gris clair, famille d'IA cernée d'accent ; sa mise en page ne change pas.
- **Hors ligne, inchangé** : aucune dépendance ajoutée, aucune image ni police chargée du réseau ; la seule icône (la flèche des listes déroulantes) est un SVG inclus dans la feuille de style.

### Alternatives écartées

- **Barres d'accent, pastilles d'état, dégradés, ombres portées, badges partout, icônes décoratives** : essayés dans une première passe, retirés (voir le contexte).
- **Interrupteurs à la place des cases à cocher** : une mode d'interface ; une case plus grande rend le même service.
- **Une bibliothèque d'icônes ou de composants** : toujours écartée (voir plus haut).
- **Un sélecteur de thème dans l'application** : le mode sombre suit la préférence du système, comme avant ; le deck reste clair. _Le deck a depuis trois thèmes, choisis au lancement (ADR 0019) ; l’interface suit toujours le système._

### Conséquences

- ✅ Une interface et un deck plus lisibles et plus calmes, dont les marges sont mesurées : sur le diagnostic chargé, la plus juste des diapositives (l'observation, quand le secteur du prospect est renseigné) garde au moins 19 px de marge au-delà de la réserve de 10 %.
- ✅ Le mode sombre est cohérent (mêmes jetons), sans texte clair sur fond clair.
- ❌ La feuille de style grossit (28 Ko, 7 Ko compressés, contre 17 Ko et 5 Ko avant).
- ❌ Le contrôle de débordement ne couvre que le cas chargé à trois options et sept lignes par page : la mise en page à une ou deux options a été mesurée à la main, pas par un test.
- ❌ `:has()` demande Chromium 105, Firefox 121 ou Safari 15.4 : sans lui, le deck prend le gabarit aéré partout, sans garantie pour les pages pleines. L'export PDF dépendait déjà de Chromium.
