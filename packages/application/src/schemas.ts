import type { ExportDeDiagnostics } from './echange/FichierDExport.js';
import type { SaisieDeDiagnostic } from './saisie/SaisieDeDiagnostic.js';
import type {
  CategorieDOutil,
  DecisionHumaine,
  DureeDePresentation,
  FormeDesDonnees,
  ModeDAcces,
  NatureDeTache,
  Periode,
  PeriodeSaisonniere,
  PublicVise,
} from '@slideshow/domain';
import { z } from 'zod';

// Validation de structure (types, champs présents, choix fermés) : le premier des trois niveaux.
// Les règles métier (bornes, cohérence) restent au domaine. Partagée par le serveur (requêtes,
// stock) et l'interface (réponses) : c'est le contrat d'échange du format de saisie.

/**
 * Énumération qui doit lister exactement les choix du domaine : une valeur ajoutée au domaine et
 * oubliée ici casse la compilation au lieu de refuser silencieusement une saisie valide.
 */
const choixDuDomaine =
  <T extends string>() =>
  <const V extends readonly [T, ...T[]]>(
    valeurs: V & ([T] extends [V[number]] ? unknown : { erreur: 'choix manquant' }),
  ) =>
    z.enum(valeurs);

const entier = z.number().int();
const texte = z.string().max(200);

const schemaDOutil = z.strictObject({
  nom: texte,
  categorie: choixDuDomaine<CategorieDOutil>()([
    'messagerie',
    'comptabilite',
    'facturation',
    'crm',
    'tableur',
    'stockage',
    'intranet',
    'messagerie-instantanee',
    'agenda',
    'banque',
    'autre',
  ]),
  acces: choixDuDomaine<ModeDAcces>()(['api', 'webhook', 'email', 'export', 'aucun']),
});

const schemaDeCoutHoraire = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('Direct'), centimesParHeure: entier }),
  z.strictObject({
    kind: z.literal('DepuisSalaireBrutAnnuel'),
    brutAnnuelEnCentimes: entier,
    coefficientDeCharges: entier,
  }),
]);

const schemaDeProcessus = z.strictObject({
  nom: texte,
  dureeUnitaireEnSecondes: entier,
  // Le nombre peut porter une décimale (1,5 par semaine) ; le domaine en vérifie la précision.
  frequence: z.union([
    z.strictObject({
      nombre: z.number(),
      periode: choixDuDomaine<Periode>()(['jour', 'semaine', 'mois', 'an']),
    }),
    z.strictObject({
      enSaison: z.number(),
      horsSaison: z.number(),
      periode: choixDuDomaine<PeriodeSaisonniere>()(['jour', 'semaine']),
    }),
  ]),
  personnes: entier,
  tauxBas: entier,
  tauxHaut: entier,
  coutHoraire: schemaDeCoutHoraire,
  abandonne: z.literal(true).exactOptional(),
  profil: z.strictObject({
    nature: choixDuDomaine<NatureDeTache>()([
      'saisie',
      'transfert',
      'generation-de-document',
      'tri',
      'relance',
      'rapprochement',
      'reporting',
      'signature',
      'paiement',
      'prise-de-rendez-vous',
    ]),
    source: schemaDOutil,
    cible: schemaDOutil,
    donnees: choixDuDomaine<FormeDesDonnees>()(['structurees', 'documents']),
    decisionHumaine: choixDuDomaine<DecisionHumaine>()(['aucune', 'ponctuelle', 'systematique']),
  }),
});

const schemaDOption = z.strictObject({
  nom: texte,
  miseEnPlaceEnCentimes: entier,
  materielEnCentimes: entier,
  fraisMensuelsBasEnCentimes: entier,
  fraisMensuelsHautEnCentimes: entier,
  // Le domaine limite le nombre et la longueur des points ; ici, seulement une borne de sécurité.
  inclus: z.array(texte).max(20),
  limites: z.array(texte).max(20),
});

export const schemaDeProspect = z.strictObject({
  nom: texte,
  secteur: texte.exactOptional(),
  effectifTotal: entier.exactOptional(),
});

export const schemaDesModifications = z.strictObject({
  prospect: schemaDeProspect,
  hypotheses: z.strictObject({
    joursTravaillesParAn: entier,
    heuresAnnuellesTempsPlein: entier,
    semainesDePointe: entier.exactOptional(),
  }),
  processus: z.array(schemaDeProcessus).max(100),
  options: z.array(schemaDOption).max(10).exactOptional(),
  theme: z
    .strictObject({
      couleur: z.string().max(20).exactOptional(),
      // Le domaine en vérifie le format et la taille ; ici, une borne de sécurité.
      logo: z.string().max(300_000).exactOptional(),
    })
    .exactOptional(),
});

export const schemaDeSaisieDeDiagnostic = schemaDesModifications.extend({
  dateDEntretien: z.string(),
}) satisfies z.ZodType<SaisieDeDiagnostic>;

export const schemaDeRevision = schemaDesModifications.extend({
  /** La version que l'utilisateur a sous les yeux (concurrence optimiste). */
  versionAttendue: entier,
});

export const schemaDesParametresDuDeck = z.strictObject({
  public: choixDuDomaine<PublicVise>()(['dirigeant', 'technique']),
  duree: choixDuDomaine<DureeDePresentation>()(['courte', 'complete']),
  version: z.coerce.number().int().exactOptional(),
});

export const schemaDeVersion = z.strictObject({
  version: z.coerce.number().int().exactOptional(),
});

/** Reconnaît un fichier exporté par cette application, quelle que soit la version de son format. */
export const FORMAT_D_EXPORT = 'slideshow-builder/diagnostics';
/**
 * 2 : fréquences saisonnières et semaines de pointe. 3 : options d'hébergement. 4 : tâches
 * abandonnées. 5 : thème du prospect. 6 : logos rangés une seule fois. Les fichiers des versions
 * précédentes restent lisibles.
 */
export const VERSION_DU_FORMAT_D_EXPORT = 6;

const cleDeLogo = z.string().min(1).max(100);

/** Un fichier d'export : l'historique complet de chaque diagnostic, version par version. */
export const schemaDExport = z
  .strictObject({
    format: z.literal(FORMAT_D_EXPORT),
    versionDuFormat: z.union([
      z.literal(1),
      z.literal(2),
      z.literal(3),
      z.literal(4),
      z.literal(5),
      z.literal(VERSION_DU_FORMAT_D_EXPORT),
    ]),
    exporteLe: z.string(),
    // Même borne de sécurité qu'un logo dans la saisie ; le domaine en vérifie format et taille.
    logos: z.record(cleDeLogo, z.string().max(300_000)).exactOptional(),
    diagnostics: z
      .array(
        z.strictObject({
          id: z.string(),
          versions: z
            .array(
              z.strictObject({
                version: entier,
                logo: cleDeLogo.exactOptional(),
                saisie: schemaDeSaisieDeDiagnostic,
              }),
            )
            .min(1)
            .max(10_000),
        }),
      )
      .max(1_000),
  })
  // Chaque référence désigne un logo du fichier, et un logo n'est jamais à la fois en ligne et
  // désigné : la version relue est sans ambiguïté.
  .superRefine(({ logos = {}, diagnostics }, contexte) => {
    diagnostics.forEach(({ versions }, d) => {
      versions.forEach(({ logo, saisie }, v) => {
        const chemin = ['diagnostics', d, 'versions', v, 'logo'];
        if (logo === undefined) return;
        if (!Object.hasOwn(logos, logo)) {
          contexte.addIssue({ code: 'custom', path: chemin, message: `Logo « ${logo} » absent` });
        } else if (saisie.theme?.logo !== undefined) {
          contexte.addIssue({
            code: 'custom',
            path: chemin,
            message: 'Logo à la fois dans la saisie et désigné',
          });
        }
      });
    });
  }) satisfies z.ZodType<ExportDeDiagnostics>;

// Réponses de l'API : le client les valide à la réception, les tests du serveur vérifient que
// chaque réponse réelle les respecte.

export const schemaDeResumeDeDiagnostic = z.strictObject({
  id: z.string(),
  prospect: z.string(),
  dateDEntretien: z.string(),
  derniereVersion: entier,
});

export const schemaDeDiagnosticPublie = z.strictObject({
  id: z.string(),
  version: entier,
  saisie: schemaDeSaisieDeDiagnostic,
});

export const schemaDuCompteRenduDImport = z.array(
  z.strictObject({
    id: z.string(),
    prospect: z.string(),
    statut: z.enum(['importe', 'complete', 'aJour', 'divergent']),
    versionsAjoutees: entier,
  }),
);
