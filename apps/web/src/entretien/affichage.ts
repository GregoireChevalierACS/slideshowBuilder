import type { ErreurDuDomaine, SaisieInvalide } from '@slideshow/application';
import { CARACTERES_PAR_NOM, CARACTERES_PAR_POINT, POINTS_PAR_LISTE } from '@slideshow/domain';

const SECONDES_PAR_HEURE = 3_600;

const nombre = (fractionMax: number) =>
  new Intl.NumberFormat('fr-FR', { maximumFractionDigits: fractionMax });

const euros = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
});

/** Une décimale sous 10 h (« 2,5 h »), des heures entières au-delà. */
export const enHeures = (secondes: number): string => {
  const heures = secondes / SECONDES_PAR_HEURE;
  return `${nombre(heures < 10 ? 1 : 0).format(heures)} h`;
};

/** Avec le séparateur de milliers : « 1 607 », jamais « 1607 ». */
export const enEntier = (valeur: number): string => nombre(0).format(valeur);

/** Une décimale au plus : « 1,5 », « 20 ». */
export const enDecimal = (valeur: number): string => nombre(1).format(valeur);

/** La durée d'une exécution : « 45 s », « 4 min », « 4 min 30 s », « 2 h », « 1 h 30 ». */
export const enDureeCourte = (secondes: number): string => {
  const heures = Math.floor(secondes / SECONDES_PAR_HEURE);
  const minutes = Math.floor((secondes % SECONDES_PAR_HEURE) / 60);
  const reste = secondes % 60;
  if (heures > 0)
    return minutes === 0
      ? `${String(heures)} h`
      : `${String(heures)} h ${String(minutes).padStart(2, '0')}`;
  if (minutes > 0)
    return reste === 0 ? `${String(minutes)} min` : `${String(minutes)} min ${String(reste)} s`;
  return `${String(reste)} s`;
};

/** À l'euro près : des centimes n'ajoutent rien à une estimation présentée à un dirigeant. */
export const enEuros = (centimes: number): string => euros.format(centimes / 100);

const eurosAuCentime = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });

/** Pour un coût horaire : 36,09 €/h ne se lit pas comme 36 €/h. */
export const enEurosAuCentime = (centimes: number): string => eurosAuCentime.format(centimes / 100);

export const enEtp = (centiemes: number): string =>
  `${new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(centiemes / 100)} ETP`;

/**
 * Un coût par heure récupérée, en fourchette. Sans heure gagnée dans l'hypothèse prudente, il n'a
 * pas de borne haute ; sans heure gagnée du tout, il n'existe pas.
 */
export const enCoutParHeure = ({
  bas,
  haut,
}: {
  readonly bas: { readonly enCentimes: number } | undefined;
  readonly haut: { readonly enCentimes: number } | undefined;
}): string => {
  if (bas === undefined) return 'aucune heure gagnée';
  const parHeure = (centimes: number) => `${enEurosAuCentime(centimes)}/h`;
  return haut === undefined
    ? `dès ${parHeure(bas.enCentimes)}`
    : fourchette(bas.enCentimes, haut.enCentimes, parHeure);
};

export const fourchette = (
  bas: number,
  haut: number,
  format: (valeur: number) => string,
): string => (bas === haut ? format(bas) : `${format(bas)} à ${format(haut)}`);

// Chaque règle du domaine a son message : une nouvelle règle sans message ne compile pas.
const MESSAGES: Readonly<Record<ErreurDuDomaine['kind'], string>> = {
  CoefficientDeChargesInvalide: 'Coefficient entre 100 et 300 (1,00 à 3,00).',
  DateInvalide: 'Date invalide.',
  NomDeProcessusEnDouble: 'Un autre processus porte déjà ce nom.',
  VersionInvalide: 'Version invalide.',
  DureeNegative: 'La durée ne peut pas être négative.',
  DureeNonEntiere: 'Durée à la seconde près.',
  EffectifInferieurAUn: 'Au moins une personne.',
  EffectifNonEntier: 'Un nombre entier de personnes.',
  FrequenceNegative: 'Pas de fréquence négative.',
  FrequenceNulle: 'Au moins une fois sur l’année.',
  FrequenceTropPrecise: 'Une décimale au plus, par exemple 1,5.',
  JoursTravaillesInvalides: 'Entre 1 et 366 jours.',
  HeuresAnnuellesInvalides: 'Entre 1 et 8 784 heures.',
  SemainesDePointeInvalides:
    'Un nombre entier de semaines, sans dépasser les semaines travaillées (jours ÷ 5).',
  MontantNegatif: 'Le montant ne peut pas être négatif.',
  MontantNonEntier: 'Montant au centime près.',
  NomDOutilVide: 'Nom de l’outil à renseigner.',
  PourcentageHorsBornes: 'Entre 0 et 100 %.',
  PourcentageNonEntier: 'Un pourcentage entier.',
  NomDeProcessusVide: 'Nom du processus à renseigner.',
  TauxBasSuperieurAuTauxHaut: 'Le taux bas dépasse le taux haut.',
  NomDeProspectVide: 'Nom du prospect à renseigner.',
  NomDOptionVide: 'Nom de l’option à renseigner.',
  CouleurInvalide: 'Une couleur au format #1f5fbf.',
  FormatDeLogoRefuse: 'Une image PNG, JPEG ou WebP.',
  LogoTropLourd: 'Logo trop lourd : environ 150 Kio au plus.',
  NomDOptionEnDouble: 'Une autre option porte déjà ce nom.',
  TropDOptions: 'Trois options au plus : la diapositive les compare en trois colonnes.',
  FraisMensuelsBasSuperieursAuxHauts: 'Les frais bas dépassent les frais hauts.',
  PointVide: 'Un point vide.',
  TropDePoints: `${String(POINTS_PAR_LISTE)} points au plus : la diapositive les montre en colonnes.`,
  PointTropLong: `${String(CARACTERES_PAR_POINT)} caractères au plus par point.`,
  NomDOptionTropLong: `${String(CARACTERES_PAR_NOM)} caractères au plus.`,
};

/** Le message à afficher sous un champ, s'il est celui que le domaine refuse. */
export const messageDuChamp = (
  erreur: SaisieInvalide | undefined,
  champ: string,
): string | undefined => (erreur?.champ === champ ? MESSAGES[erreur.erreur.kind] : undefined);
