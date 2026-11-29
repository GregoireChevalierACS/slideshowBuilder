import type { Fourchette } from '../gains/estimerGains.js';
import { Montant } from '../gains/Montant.js';
import type { OptionDeDeploiement } from './OptionDeDeploiement.js';

const MOIS_PAR_AN = 12;

/**
 * Les durées que la courbe peut couvrir, en mois : la plus courte qui montre le remboursement le
 * plus rapide. Au-delà de trois ans, la durée d'un matériel ou d'un engagement, on n'en dit rien.
 */
const HORIZONS_EN_MOIS = [6, 12, 24, 36] as const;
const HORIZON_MAXIMAL = 36;

export interface Remboursement {
  readonly enMois: number;
  readonly moisEntiers: number;
}

export interface RentabiliteDUneOption {
  readonly nom: string;
  /** Mise en place et matériel, payés une fois. */
  readonly depart: Montant;
  /** La courbe et le remboursement prennent les frais hauts : l'hypothèse prudente. */
  readonly fraisMensuels: Fourchette<Montant>;
  /**
   * Le mois où le gain cumulé (prudent) rattrape le coût cumulé (frais hauts) : exact pour placer
   * le point sur la courbe, en mois entiers commencés pour le dire. Absent quand le gain mensuel ne
   * couvre même pas les frais : l'option ne se rembourse jamais.
   */
  readonly remboursement: Remboursement | undefined;
  /**
   * Douze mois de gain prudent, moins la mise en place, le matériel et douze mois de frais hauts,
   * en centimes. Négatif quand l'option coûte plus qu'elle ne rapporte la première année.
   */
  readonly soldeLaPremiereAnnee: number;
}

/** Une option qui se rembourse. */
export type OptionRemboursee = RentabiliteDUneOption & { readonly remboursement: Remboursement };

export interface Rentabilite {
  /** Le gain annuel des tâches faites aujourd'hui. */
  readonly gainAnnuel: Fourchette<Montant>;
  /** Le gain prudent (bas) d'un mois : la pente de la courbe des gains cumulés. */
  readonly gainMensuel: Montant;
  readonly horizonEnMois: number;
  readonly options: readonly RentabiliteDUneOption[];
  /** L'option remboursée la première ; à égalité, la première saisie. Absente si aucune ne l'est. */
  readonly laPlusRapide: OptionRemboursee | undefined;
}

const rentabiliteDe = (
  option: OptionDeDeploiement,
  gainAnnuelPrudent: number,
): RentabiliteDUneOption => {
  const depart = option.miseEnPlace.enCentimes + option.materiel.enCentimes;
  const fraisHauts = option.fraisMensuels.haut.enCentimes;
  const margeMensuelle = gainAnnuelPrudent / MOIS_PAR_AN - fraisHauts;
  const enMois = depart / margeMensuelle;
  return {
    nom: option.nom,
    depart: Montant.arrondi(depart),
    fraisMensuels: option.fraisMensuels,
    remboursement:
      margeMensuelle > 0
        ? // Sans rien à rembourser, on le dit au bout d'un mois, pas « en 0 mois ».
          { enMois, moisEntiers: Math.max(1, Math.ceil(enMois)) }
        : undefined,
    // En centimes entiers : aucun arrondi, donc aucun écart avec les montants affichés à côté.
    soldeLaPremiereAnnee: gainAnnuelPrudent - MOIS_PAR_AN * fraisHauts - depart,
  };
};

/**
 * En combien de mois chaque option est remboursée par le temps qu'elle fait gagner, en hypothèse
 * prudente : le gain bas, face aux frais mensuels hauts.
 */
export const calculerLaRentabilite = (
  options: readonly OptionDeDeploiement[],
  gainAnnuel: Fourchette<Montant>,
): Rentabilite => {
  const rentabilites = options.map((option) => rentabiliteDe(option, gainAnnuel.bas.enCentimes));
  const laPlusRapide = rentabilites
    .filter((r): r is OptionRemboursee => r.remboursement !== undefined)
    .reduce<OptionRemboursee | undefined>(
      (meilleure, candidate) =>
        meilleure === undefined || candidate.remboursement.enMois < meilleure.remboursement.enMois
          ? candidate
          : meilleure,
      undefined,
    );
  const mois = laPlusRapide?.remboursement.moisEntiers ?? Number.POSITIVE_INFINITY;
  return {
    gainAnnuel,
    gainMensuel: Montant.arrondi(gainAnnuel.bas.enCentimes / MOIS_PAR_AN),
    horizonEnMois: HORIZONS_EN_MOIS.find((horizon) => horizon >= mois) ?? HORIZON_MAXIMAL,
    options: rentabilites,
    laPlusRapide,
  };
};
