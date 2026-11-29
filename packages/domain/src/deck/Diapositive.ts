import type { Brique } from '../conception/Brique.js';
import type { SolutionProposee } from '../conception/concevoirSolution.js';
import type { Outil } from '../conception/Outil.js';
import type { Duree } from '../gains/Duree.js';
import type { Fourchette, GainDUnProcessus, TotalDesGains } from '../gains/estimerGains.js';
import type { HypothesesDeCalcul } from '../gains/HypothesesDeCalcul.js';
import type { Montant } from '../gains/Montant.js';
import type { Pourcentage } from '../gains/Pourcentage.js';
import type { ProcessusRedondant } from '../gains/ProcessusRedondant.js';
import type { OptionRemboursee, RentabiliteDUneOption } from '../solution/calculerLaRentabilite.js';
import type { CoutDUneOption } from '../solution/chiffrerLesOptions.js';
import type { Chantier } from './ordonnerLesChantiers.js';

export type PublicVise = 'dirigeant' | 'technique';
export type DureeDePresentation = 'courte' | 'complete';

export interface ParametresDuDeck {
  readonly public: PublicVise;
  readonly duree: DureeDePresentation;
}

/**
 * Un processus tel que le deck le cite. Son numéro est sa place dans le diagnostic, à partir de 1,
 * tâches abandonnées comprises : le même sur toutes les diapositives, il donne aussi sa couleur.
 */
export interface RepereDeProcessus {
  readonly numero: number;
  readonly nom: string;
}

/** Le temps qu'une tâche faite aujourd'hui fait passer chaque année : une part du coût caché. */
export interface PartDuTemps extends RepereDeProcessus {
  readonly tempsActuelParAn: Duree;
}

interface AvecNotes {
  /** Pour le présentateur seulement, jamais affichées au client. */
  readonly notes: readonly string[];
}

export interface DiapositiveTitre extends AvecNotes {
  readonly kind: 'Titre';
  readonly titre: string;
  readonly prospect: string;
  readonly date: string;
  readonly version: number;
  /** La couleur du prospect, assombrie s'il le faut pour rester lisible sur fond blanc. */
  readonly couleur: string | undefined;
  /** URL de données de l'image. */
  readonly logo: string | undefined;
  /** Le gain annuel optimiste des tâches faites aujourd'hui : le potentiel annoncé d'entrée. */
  readonly potentielParAn: Montant;
  /** Les tâches faites aujourd'hui, dans l'ordre du diagnostic. */
  readonly repartition: readonly PartDuTemps[];
}

export interface DiapositiveObservation extends AvecNotes {
  readonly kind: 'Observation';
  readonly secteur: string | undefined;
  readonly effectifTotal: number | undefined;
  readonly outils: readonly Outil[];
  readonly processus: readonly (RepereDeProcessus & { readonly abandonne: boolean })[];
}

export interface DiapositiveCoutCache extends AvecNotes {
  readonly kind: 'CoutCache';
  readonly tempsActuelParAn: Duree;
  readonly valeurActuelleParAn: Montant;
  /** En centièmes d'ETP. */
  readonly equivalentsTempsPleinActuels: number;
  readonly nombreDeProcessus: number;
  /** Le temps de chaque tâche faite aujourd'hui : sa part de l'année d'une personne. */
  readonly repartition: readonly PartDuTemps[];
  readonly heuresAnnuellesTempsPlein: number;
}

export interface DiapositiveTableauDesProcessus extends AvecNotes {
  readonly kind: 'TableauDesProcessus';
  readonly lignes: readonly (GainDUnProcessus & { readonly numero: number })[];
  readonly total: TotalDesGains;
}

/** Une brique de l'architecture, et les processus qui s'en servent. */
export interface BriqueDuDeck {
  readonly brique: Brique;
  readonly processus: readonly RepereDeProcessus[];
}

export interface DiapositiveArchitecture extends AvecNotes {
  readonly kind: 'Architecture';
  /** « familles » pour un dirigeant : les processus sont cités par famille, pas par brique. */
  readonly detail: 'familles' | 'briques';
  readonly outils: readonly Outil[];
  readonly briques: readonly BriqueDuDeck[];
  readonly utiliseIA: boolean;
  /** Tous les processus du diagnostic, pour la légende. */
  readonly processus: readonly RepereDeProcessus[];
}

export interface DiapositiveSolutionDUnProcessus extends AvecNotes {
  readonly kind: 'SolutionDUnProcessus';
  readonly processus: string;
  readonly numero: number;
  readonly solution: SolutionProposee;
  /** D'où viennent les données, et où arrive le résultat : les deux bouts du parcours. */
  readonly source: Outil;
  readonly cible: Outil;
  /** Une tâche abandonnée : son temps est celui qu'il faudrait y passer, son gain du rattrapé. */
  readonly abandonne: boolean;
  readonly tempsActuelParAn: Duree;
  /**
   * Les taux retenus pour le processus, ceux du calcul des gains : la suggestion de la conception
   * a pu être corrigée pendant l'entretien.
   */
  readonly taux: Fourchette<Pourcentage>;
  readonly tempsGagneParAn: Fourchette<Duree>;
}

export interface DiapositiveGainsAttendus extends AvecNotes {
  readonly kind: 'GainsAttendus';
  readonly total: TotalDesGains;
  readonly parProcessus: readonly {
    readonly numero: number;
    readonly processus: string;
    readonly valeurGagneeParAn: Fourchette<Montant>;
  }[];
  /** Les tâches abandonnées que l'automatisation remettrait en place, hors du gain. */
  readonly travailRattrape: readonly {
    readonly numero: number;
    readonly processus: string;
    /** Le temps qu'il faudrait y passer chaque année. */
    readonly tempsNecessaireParAn: Duree;
    /** La part que l'automatisation en ferait. */
    readonly tempsRattrapeParAn: Fourchette<Duree>;
  }[];
}

/** Les façons d'héberger la solution, comparées en coût et en coût par heure récupérée. */
export interface DiapositiveOptions extends AvecNotes {
  readonly kind: 'Options';
  readonly tempsGagneParAn: Fourchette<Duree>;
  readonly options: readonly CoutDUneOption[];
}

/**
 * En combien de mois le temps gagné rembourse chaque option, en hypothèse prudente : le gain bas,
 * face aux frais mensuels hauts. Présente seulement quand des options ont été saisies.
 */
export interface DiapositiveRentabilite extends AvecNotes {
  readonly kind: 'Rentabilite';
  readonly gainAnnuel: Fourchette<Montant>;
  /** Le gain prudent d'un mois : la pente des gains cumulés. */
  readonly gainMensuel: Montant;
  /** La durée couverte par la courbe. */
  readonly horizonEnMois: number;
  readonly options: readonly RentabiliteDUneOption[];
  /** L'option remboursée la première, qui donne son titre à la diapositive. */
  readonly laPlusRapide: OptionRemboursee | undefined;
}

/** Un chantier, et ce que les précédents rapportent déjà quand il commence. */
export type EtapeDeLaFeuilleDeRoute = Chantier & {
  /** La somme des valeurs hautes des chantiers précédents. */
  readonly cumulAvantParAn: Montant;
};

export interface DiapositiveFeuilleDeRoute extends AvecNotes {
  readonly kind: 'FeuilleDeRoute';
  readonly chantiers: readonly EtapeDeLaFeuilleDeRoute[];
  /** La somme des valeurs hautes de tous les chantiers : toute la longueur de la piste. */
  readonly potentielParAn: Montant;
}

/** La conclusion : le premier chantier de la feuille de route, et ce qu'il pèse. */
export interface DiapositiveParOuCommencer extends AvecNotes {
  readonly kind: 'ParOuCommencer';
  readonly chantier: Chantier;
  /** Sa valeur haute rapportée au potentiel de toute la feuille de route, en pour cent entiers. */
  readonly partDuPotentiel: number;
  readonly nombreDeChantiers: number;
}

export interface DiapositiveHypotheses extends AvecNotes {
  readonly kind: 'Hypotheses';
  readonly hypotheses: HypothesesDeCalcul;
  /**
   * Chaque processus avec ce qu'il faut pour refaire son calcul à la main : durée, fréquence,
   * personnes, taux retenus et coût horaire.
   */
  readonly processus: readonly {
    readonly numero: number;
    readonly processus: ProcessusRedondant;
  }[];
}

/** Le deck est décrit en données : le rendu (navigateur, PDF) est l'affaire d'un adapter. */
export type Diapositive =
  | DiapositiveTitre
  | DiapositiveObservation
  | DiapositiveCoutCache
  | DiapositiveTableauDesProcessus
  | DiapositiveArchitecture
  | DiapositiveSolutionDUnProcessus
  | DiapositiveOptions
  | DiapositiveRentabilite
  | DiapositiveGainsAttendus
  | DiapositiveFeuilleDeRoute
  | DiapositiveParOuCommencer
  | DiapositiveHypotheses;

export type GenreDeDiapositive = Diapositive['kind'];
