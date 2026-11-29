import type { Diapositive } from '@slideshow/domain';

/** Lignes d'une liste qui tiennent dans une diapositive 16:9 sans réduire la police. */
export const LIGNES_PAR_PAGE = 7;
/** Les processus observés : des noms seuls, sur la moitié de la largeur, longs ou non. */
export const NOMS_PAR_PAGE = 10;

/** Une diapositive telle qu'affichée ; `partie` quand une liste longue a été répartie. */
export interface Page {
  readonly diapositive: Diapositive;
  readonly partie: { readonly numero: number; readonly total: number } | undefined;
  /**
   * La plus grande valeur de toute la liste, avant répartition (secondes ou centimes selon la
   * diapositive) : les barres de chaque page se mesurent à la même échelle.
   */
  readonly echelle: number | undefined;
}

/**
 * Des morceaux d'au plus `taille` éléments, aussi égaux que possible (10 lignes en 5 et 5, pas en
 * 7 et 3) : chaque page garde une densité lisible. Toujours au moins un morceau : une liste vide
 * s'affiche quand même, vide.
 */
export const decouper = <T>(liste: readonly T[], taille: number): T[][] => {
  const nombre = Math.max(1, Math.ceil(liste.length / taille));
  const base = Math.floor(liste.length / nombre);
  const plusUn = liste.length % nombre;
  return Array.from({ length: nombre }, (_, i) => {
    const debut = i * base + Math.min(i, plusUn);
    return liste.slice(debut, debut + base + (i < plusUn ? 1 : 0));
  });
};

/** Un plus grand élément nul (ou aucun) donnerait une barre infinie : l'échelle vaut au moins 1. */
const plusGrand = (valeurs: readonly number[]): number => Math.max(1, ...valeurs);

const reparties = <T>(
  liste: readonly T[],
  taille: number,
  diapositive: (morceau: T[]) => Diapositive,
  echelle?: number,
): Page[] => {
  const morceaux = decouper(liste, taille);
  return morceaux.map((morceau, i) => ({
    diapositive: diapositive(morceau),
    partie: morceaux.length === 1 ? undefined : { numero: i + 1, total: morceaux.length },
    echelle,
  }));
};

/**
 * Répartit les listes trop longues sur plusieurs pages, pour qu'aucune ne déborde de la toile.
 * Les données du domaine ne changent pas : seule leur répartition à l'affichage.
 */
export const pagesDuDeck = (deck: readonly Diapositive[]): Page[] =>
  deck.flatMap((d): Page[] => {
    switch (d.kind) {
      case 'Observation':
        return reparties(d.processus, NOMS_PAR_PAGE, (processus) => ({ ...d, processus }));
      case 'TableauDesProcessus':
        return reparties(
          d.lignes,
          LIGNES_PAR_PAGE,
          (lignes) => ({ ...d, lignes }),
          plusGrand(d.lignes.map((l) => l.tempsActuelParAn.enSecondes)),
        );
      case 'GainsAttendus':
        return reparties(
          d.parProcessus,
          LIGNES_PAR_PAGE,
          (parProcessus) => ({ ...d, parProcessus }),
          plusGrand(d.parProcessus.map((p) => p.valeurGagneeParAn.haut.enCentimes)),
        );
      case 'FeuilleDeRoute':
        return reparties(d.chantiers, LIGNES_PAR_PAGE, (chantiers) => ({ ...d, chantiers }));
      case 'Hypotheses':
        return reparties(d.processus, LIGNES_PAR_PAGE, (processus) => ({ ...d, processus }));
      case 'Titre':
      case 'CoutCache':
      case 'Architecture':
      case 'SolutionDUnProcessus':
      case 'Options':
      case 'Rentabilite':
      case 'ParOuCommencer':
        return [{ diapositive: d, partie: undefined, echelle: undefined }];
    }
  });
