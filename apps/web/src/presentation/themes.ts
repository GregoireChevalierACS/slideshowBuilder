/**
 * Les thèmes du deck (ADR 0019), choisis sur l'écran de lancement comme le public et la durée :
 * - Atlas : fond blanc, encre marine, une couleur par processus ;
 * - Nuit : fond marine, chiffres blancs, couleurs lumineuses ;
 * - Marque : la couleur du prospect porte tout le deck.
 * Les couleurs elles-mêmes sont des jetons de styles.css : ce module ne fait que choisir.
 */
export type ThemeDuDeck = 'atlas' | 'nuit' | 'marque';

export const THEMES_DU_DECK: readonly (readonly [ThemeDuDeck, string])[] = [
  ['atlas', 'Atlas (clair)'],
  ['nuit', 'Nuit (sombre)'],
  ['marque', 'Marque du client'],
];

/** Sans couleur saisie, le thème Marque prend le bleu de l'application. */
export const COULEUR_DE_MARQUE_PAR_DEFAUT = '#1f5fbf';

/** Ce qu'il faut savoir pour habiller chaque diapositive d'un deck. */
export interface ApparenceDuDeck {
  readonly theme: ThemeDuDeck;
  /** La couleur du prospect, déjà rendue lisible sur fond blanc par le domaine. */
  readonly couleurDuProspect: string | undefined;
}

export const APPARENCE_PAR_DEFAUT: ApparenceDuDeck = {
  theme: 'atlas',
  couleurDuProspect: undefined,
};

/** Huit couleurs validées pour le daltonisme : au-delà, gris, jamais une couleur recyclée. */
export const PROCESSUS_EN_COULEUR = 8;

/**
 * La classe qui donne à un processus sa couleur et celle du chiffre posé dessus, d'après son
 * numéro dans le diagnostic : la même d'une diapositive à l'autre.
 */
export const classeDuProcessus = (numero: number): string =>
  numero >= 1 && numero <= PROCESSUS_EN_COULEUR ? `p-${String(numero)}` : 'p-autre';
