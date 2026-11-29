import type { AlerteDeCoherence, GainDUnProcessus } from '../gains/estimerGains.js';
import { Montant } from '../gains/Montant.js';
import type { Diagnostic, ProcessusDuDiagnostic } from '../diagnostic/Diagnostic.js';
import { calculerLaRentabilite } from '../solution/calculerLaRentabilite.js';
import type { SolutionProposee } from '../conception/concevoirSolution.js';
import type { Couleur } from '../theme/Couleur.js';
import { apparier } from './apparier.js';
import type {
  Diapositive,
  EtapeDeLaFeuilleDeRoute,
  ParametresDuDeck,
  RepereDeProcessus,
} from './Diapositive.js';
import { ordonnerLesChantiers, type Chantier } from './ordonnerLesChantiers.js';

interface Section {
  readonly inclure: (parametres: ParametresDuDeck) => boolean;
  readonly diapositives: () => readonly Diapositive[];
}

const toujours = () => true;
const versionComplete = (p: ParametresDuDeck) => p.duree === 'complete';
const detailTechnique = (p: ParametresDuDeck) => versionComplete(p) && p.public === 'technique';

const noteDAlerte = (alerte: AlerteDeCoherence, heuresAnnuellesTempsPlein: number): string =>
  `À vérifier avant de présenter : « ${alerte.processus} » représenterait ${String(alerte.heuresParPersonneParAn)} h par personne et par an, plus qu’un temps plein (${String(heuresAnnuellesTempsPlein)} h). La fréquence a peut-être été saisie pour toute l’équipe au lieu d’une personne.`;

/** La couleur affichée, lisible sur fond blanc, et une note si elle diffère de celle saisie. */
const couleurDuTitre = (
  saisie: Couleur | undefined,
): { readonly hex: string | undefined; readonly notes: readonly string[] } => {
  if (saisie === undefined) return { hex: undefined, notes: [] };
  const lisible = saisie.lisibleSurBlanc();
  return {
    hex: lisible.hex,
    notes:
      lisible.hex === saisie.hex
        ? []
        : [
            `La couleur du prospect (${saisie.hex}) a été assombrie en ${lisible.hex} pour rester lisible sur fond blanc.`,
          ],
  };
};

/** L'effet commercial d'une tâche reprise se dit, il ne se chiffre pas dans le calcul. */
const noteDeTravailRattrape = (processus: string): string =>
  `« ${processus} » n’est plus fait aujourd’hui : son temps n’entre ni dans le coût caché ni dans le gain. L’automatiser le remet en place ; l’effet commercial (devis signés, clients relancés) est à évoquer, il n’est pas chiffré.`;

/** Pour répondre à « d'où vient ce chiffre ? » sans le surcharger à l'écran. */
export const NOTE_DU_COUT_PAR_HEURE =
  'Coût par heure récupérée = (mise en place + matériel + 36 mois de frais) ÷ heures gagnées sur 3 ans. La fourchette va des frais bas avec le gain haut aux frais hauts avec le gain bas. Seules les tâches faites aujourd’hui comptent dans les heures gagnées.';

/** Les gains de la courbe ne sont pas de la trésorerie : le présentateur doit pouvoir le dire. */
export const NOTE_DE_LA_RENTABILITE =
  'Gains cumulés = valeur du temps libéré (heures gagnées × coût horaire chargé), en estimation prudente, comptée en entier dès la mise en service : ce n’est pas une économie de trésorerie. Coût cumulé = mise en place + matériel + frais mensuels hauts × nombre de mois. Remboursé quand les deux se croisent : (mise en place + matériel) ÷ (gain prudent d’un mois − frais mensuels hauts).';

/** La conception propose des taux par niveau ; ceux du calcul ont pu être corrigés en entretien. */
const noteDesTaux = (
  solution: SolutionProposee,
  processus: ProcessusDuDiagnostic['processus'],
): string[] => {
  const { bas, haut } = solution.tauxSuggeres;
  return bas.valeur === processus.tauxBas.valeur && haut.valeur === processus.tauxHaut.valeur
    ? []
    : [
        `La conception suggérait ${String(bas.valeur)} à ${String(haut.valeur)} % pour ce niveau d’automatisation ; les taux retenus pendant l’entretien sont ${String(processus.tauxBas.valeur)} à ${String(processus.tauxHaut.valeur)} %.`,
      ];
};

/** Un processus du diagnostic, avec son numéro, son chiffrage et sa solution. */
interface ProcessusNumerote extends RepereDeProcessus {
  readonly releve: ProcessusDuDiagnostic;
  readonly gain: GainDUnProcessus;
  readonly solution: SolutionProposee;
}

/**
 * Numérote les processus dans l'ordre du diagnostic, et rattache à chacun son chiffrage et sa
 * solution. Gains et solutions sont produits dans l'ordre des processus, les tâches faites et les
 * tâches abandonnées chacune de leur côté : on les apparie dans le même partage, sans recherche par
 * nom. Rendus dans l'ordre des chantiers à ordonner : tâches faites, puis abandonnées.
 */
const numeroter = ({ processus, estimation, architecture }: Diagnostic): ProcessusNumerote[] => {
  const avecSolution = apparier(
    processus.map((releve, i) => ({ numero: i + 1, nom: releve.processus.nom, releve })),
    architecture.solutions,
  );
  const de = (abandonne: boolean) =>
    avecSolution.filter(([{ releve }]) => releve.processus.abandonne === abandonne);
  return [
    ...apparier(de(false), estimation.parProcessus),
    ...apparier(de(true), estimation.travailRattrape.parProcessus),
  ].map(([[{ numero, nom, releve }, { solution }], gain]) => ({
    numero,
    nom,
    releve,
    gain,
    solution,
  }));
};

const repere = ({ numero, nom }: RepereDeProcessus): RepereDeProcessus => ({ numero, nom });

const somme = (montants: readonly Montant[]): number =>
  montants.reduce((total, m) => total + m.enCentimes, 0);

/** Chaque chantier, avec ce que les précédents rapportent déjà (valeurs hautes). */
const enEtapes = (chantiers: readonly Chantier[]): EtapeDeLaFeuilleDeRoute[] =>
  chantiers.map((chantier, i) => ({
    ...chantier,
    cumulAvantParAn: Montant.arrondi(
      somme(chantiers.slice(0, i).map((c) => c.valeurGagneeParAn.haut)),
    ),
  }));

const POURCENT = 100;

/**
 * Construit la liste des diapositives d'un diagnostic, selon le public et la durée visés.
 * Pure et déterministe : même diagnostic, mêmes paramètres, même deck.
 */
export const construireDeck = (
  diagnostic: Diagnostic,
  parametres: ParametresDuDeck,
): Diapositive[] => {
  const { estimation, architecture, hypotheses, prospect, coutDesOptions } = diagnostic;
  const { total } = estimation;
  const sansNotes = { notes: [] } as const;
  const couleur = couleurDuTitre(diagnostic.theme.couleur);

  const numerotes = numeroter(diagnostic);
  const parNumero = [...numerotes].sort((a, b) => a.numero - b.numero);
  const faits = numerotes.filter((p) => !p.releve.processus.abandonne);
  const abandonnes = numerotes.filter((p) => p.releve.processus.abandonne);
  const repartition = faits.map((p) => ({
    ...repere(p),
    tempsActuelParAn: p.gain.tempsActuelParAn,
  }));
  // Toutes les tâches sont des chantiers : une tâche abandonnée vaut ce qu'elle rattrape.
  const chantiers = ordonnerLesChantiers(
    numerotes.map((p) => ({
      numero: p.numero,
      nom: p.nom,
      abandonne: p.releve.processus.abandonne,
      niveau: p.solution.niveau,
      valeurGagneeParAn: p.gain.valeurGagneeParAn,
    })),
  );
  const potentiel = somme(chantiers.map((c) => c.valeurGagneeParAn.haut));

  const sections: readonly Section[] = [
    {
      inclure: toujours,
      diapositives: () => [
        {
          kind: 'Titre',
          titre: 'Automatiser vos tâches répétitives',
          prospect: prospect.nom,
          date: diagnostic.dateDEntretien.enToutesLettres,
          version: diagnostic.version,
          couleur: couleur.hex,
          logo: diagnostic.theme.logo?.urlDeDonnees,
          potentielParAn: total.valeurGagneeParAn.haut,
          repartition,
          // Le présentateur voit les alertes avant de commencer, le client jamais.
          notes: [
            ...estimation.alertes.map((alerte) =>
              noteDAlerte(alerte, hypotheses.heuresAnnuellesTempsPlein),
            ),
            ...couleur.notes,
          ],
        },
      ],
    },
    {
      inclure: versionComplete,
      diapositives: () => [
        {
          kind: 'Observation',
          secteur: prospect.secteur,
          effectifTotal: prospect.effectifTotal?.personnes,
          outils: architecture.outils,
          processus: parNumero.map((p) => ({
            ...repere(p),
            abandonne: p.releve.processus.abandonne,
          })),
          ...sansNotes,
        },
      ],
    },
    {
      inclure: toujours,
      diapositives: () => [
        {
          kind: 'CoutCache',
          tempsActuelParAn: total.tempsActuelParAn,
          valeurActuelleParAn: total.valeurActuelleParAn,
          equivalentsTempsPleinActuels: total.equivalentsTempsPleinActuels,
          // Les tâches abandonnées ne coûtent rien aujourd'hui : elles ne comptent pas ici.
          nombreDeProcessus: estimation.parProcessus.length,
          repartition,
          heuresAnnuellesTempsPlein: hypotheses.heuresAnnuellesTempsPlein,
          ...sansNotes,
        },
      ],
    },
    {
      inclure: versionComplete,
      diapositives: () => [
        {
          kind: 'TableauDesProcessus',
          lignes: faits.map((p) => ({ ...p.gain, numero: p.numero })),
          total,
          ...sansNotes,
        },
      ],
    },
    {
      inclure: toujours,
      diapositives: () => [
        {
          kind: 'Architecture',
          detail: parametres.public === 'dirigeant' ? 'familles' : 'briques',
          outils: architecture.outils,
          briques: architecture.briques.map(({ brique, processus: utilisateurs }) => ({
            brique,
            processus: parNumero.filter((p) => utilisateurs.includes(p.nom)).map(repere),
          })),
          utiliseIA: architecture.utiliseIA,
          processus: parNumero.map(repere),
          ...sansNotes,
        },
      ],
    },
    {
      inclure: detailTechnique,
      diapositives: () =>
        parNumero.map(({ numero, nom, releve: { processus, profil }, gain, solution }) => ({
          kind: 'SolutionDUnProcessus',
          processus: nom,
          numero,
          solution,
          source: profil.source,
          cible: profil.cible,
          abandonne: processus.abandonne,
          tempsActuelParAn: gain.tempsActuelParAn,
          taux: { bas: processus.tauxBas, haut: processus.tauxHaut },
          tempsGagneParAn: gain.tempsGagneParAn,
          notes: noteDesTaux(solution, processus),
        })),
    },
    {
      inclure: toujours,
      diapositives: () => [
        {
          kind: 'GainsAttendus',
          total,
          parProcessus: faits.map((p) => ({
            numero: p.numero,
            processus: p.nom,
            valeurGagneeParAn: p.gain.valeurGagneeParAn,
          })),
          travailRattrape: abandonnes.map((p) => ({
            numero: p.numero,
            processus: p.nom,
            tempsNecessaireParAn: p.gain.tempsActuelParAn,
            tempsRattrapeParAn: p.gain.tempsGagneParAn,
          })),
          notes: abandonnes.map((p) => noteDeTravailRattrape(p.nom)),
        },
      ],
    },
    {
      // Seulement quand des options ont été saisies : sans elles, rien à comparer ni à rembourser.
      inclure: toujours,
      diapositives: () => {
        if (coutDesOptions.length === 0) return [];
        const rentabilite = calculerLaRentabilite(diagnostic.options, total.valeurGagneeParAn);
        return [
          {
            kind: 'Options',
            tempsGagneParAn: total.tempsGagneParAn,
            options: coutDesOptions,
            notes: [NOTE_DU_COUT_PAR_HEURE],
          },
          { kind: 'Rentabilite', ...rentabilite, notes: [NOTE_DE_LA_RENTABILITE] },
        ];
      },
    },
    {
      inclure: toujours,
      diapositives: () => [
        {
          kind: 'FeuilleDeRoute',
          chantiers: enEtapes(chantiers),
          potentielParAn: Montant.arrondi(potentiel),
          ...sansNotes,
        },
      ],
    },
    {
      // La conclusion : présente dès qu'il y a un chantier par lequel commencer.
      inclure: toujours,
      diapositives: () =>
        chantiers.slice(0, 1).map((premier) => ({
          kind: 'ParOuCommencer',
          chantier: premier,
          partDuPotentiel:
            potentiel === 0
              ? 0
              : Math.round((POURCENT * premier.valeurGagneeParAn.haut.enCentimes) / potentiel),
          nombreDeChantiers: chantiers.length,
          ...sansNotes,
        })),
    },
    {
      inclure: versionComplete,
      diapositives: () => [
        {
          kind: 'Hypotheses',
          hypotheses,
          processus: parNumero.map((p) => ({ numero: p.numero, processus: p.releve.processus })),
          ...sansNotes,
        },
      ],
    },
  ];

  return sections
    .filter((section) => section.inclure(parametres))
    .flatMap((section) => section.diapositives());
};
