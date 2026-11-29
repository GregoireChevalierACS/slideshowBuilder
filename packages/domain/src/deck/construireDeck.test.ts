import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  unDiagnostic,
  uneCouleur,
  unLogo,
  uneOption,
  unOutil,
  unProcessusDuDiagnostic,
  unEffectif,
  valeurDe,
} from '../testing/fabriques.js';
import { calculerLaRentabilite } from '../solution/calculerLaRentabilite.js';
import { apparier } from './apparier.js';
import {
  construireDeck,
  NOTE_DE_LA_RENTABILITE,
  NOTE_DU_COUT_PAR_HEURE,
} from './construireDeck.js';
import type {
  Diapositive,
  DureeDePresentation,
  GenreDeDiapositive,
  ParametresDuDeck,
  PublicVise,
} from './Diapositive.js';

const HEURE = 3_600;

const genres = (deck: readonly Diapositive[]): GenreDeDiapositive[] => deck.map((d) => d.kind);

const diapositive = <K extends GenreDeDiapositive>(
  deck: readonly Diapositive[],
  kind: K,
): Extract<Diapositive, { kind: K }> => {
  const trouvee = deck.find((d): d is Extract<Diapositive, { kind: K }> => d.kind === kind);
  if (trouvee === undefined) throw new Error(`diapositive ${kind} absente`);
  return trouvee;
};

const deuxProcessus = () =>
  unDiagnostic([
    unProcessusDuDiagnostic(
      { nom: 'Relances', dureeEnSecondes: 600, frequence: [15, 'semaine'], personnes: 1 },
      { nature: 'relance' },
    ),
    unProcessusDuDiagnostic({ nom: 'Saisie des factures' }, { donnees: 'documents' }),
  ]);

const parametresDuDeck = () =>
  fc.record({
    public: fc.constantFrom<PublicVise>('dirigeant', 'technique'),
    duree: fc.constantFrom<DureeDePresentation>('courte', 'complete'),
  });

const complet = (publicVise: PublicVise): ParametresDuDeck => ({
  public: publicVise,
  duree: 'complete',
});

/** Les mêmes processus, avec deux façons de les héberger à comparer. */
const avecDesOptions = () =>
  unDiagnostic(deuxProcessus().processus, { nom: 'Négoce Durand' }, [
    uneOption({ nom: 'Au bureau' }),
    uneOption({ nom: 'Dans le cloud', materiel: 0, fraisMensuels: [80, 120] }),
  ]);

describe('construireDeck', () => {
  describe('tâches abandonnées', () => {
    const avecUneRelanceAbandonnee = () =>
      unDiagnostic([
        unProcessusDuDiagnostic({ nom: 'Saisie des factures' }, { donnees: 'documents' }),
        unProcessusDuDiagnostic(
          {
            nom: 'Relance des devis',
            dureeEnSecondes: 600,
            frequence: [15, 'semaine'],
            personnes: 1,
            abandonne: true,
          },
          { nature: 'relance' },
        ),
      ]);

    it('ne comptent pas dans le coût caché', () => {
      const deck = construireDeck(avecUneRelanceAbandonnee(), complet('dirigeant'));

      expect(diapositive(deck, 'CoutCache').nombreDeProcessus).toBe(1);
      expect(diapositive(deck, 'CoutCache').repartition.map((p) => p.nom)).toStrictEqual([
        'Saisie des factures',
      ]);
      expect(diapositive(deck, 'Observation').processus).toStrictEqual([
        { numero: 1, nom: 'Saisie des factures', abandonne: false },
        { numero: 2, nom: 'Relance des devis', abandonne: true },
      ]);
    });

    it('ont leur solution, chiffrée sur le temps qu’il faudrait y passer et le travail rattrapé', () => {
      const diagnostic = avecUneRelanceAbandonnee();
      const [, relance] = construireDeck(diagnostic, complet('technique')).filter(
        (d) => d.kind === 'SolutionDUnProcessus',
      );
      const [rattrape] = diagnostic.estimation.travailRattrape.parProcessus;

      expect(relance).toMatchObject({
        processus: 'Relance des devis',
        numero: 2,
        abandonne: true,
        tempsActuelParAn: rattrape?.tempsActuelParAn,
        tempsGagneParAn: rattrape?.tempsGagneParAn,
      });
    });

    it('apparaissent à part sur la diapositive des gains, avec une note sur l’effet commercial', () => {
      const diagnostic = avecUneRelanceAbandonnee();
      const gains = diapositive(construireDeck(diagnostic, complet('dirigeant')), 'GainsAttendus');
      const [relance] = diagnostic.estimation.travailRattrape.parProcessus;

      expect(gains.parProcessus.map((p) => p.processus)).toStrictEqual(['Saisie des factures']);
      expect(gains.travailRattrape).toStrictEqual([
        {
          numero: 2,
          processus: 'Relance des devis',
          tempsNecessaireParAn: relance?.tempsActuelParAn,
          tempsRattrapeParAn: relance?.tempsGagneParAn,
        },
      ]);
      expect(gains.notes).toHaveLength(1);
      expect(gains.notes[0]).toContain('« Relance des devis » n’est plus fait aujourd’hui');
      expect(gains.notes[0]).toContain('effet commercial');
    });

    it('restent des chantiers de la feuille de route, valorisés par ce qu’elles rattrapent', () => {
      const diagnostic = avecUneRelanceAbandonnee();
      const { chantiers } = diapositive(
        construireDeck(diagnostic, complet('dirigeant')),
        'FeuilleDeRoute',
      );
      const relance = chantiers.find((c) => c.nom === 'Relance des devis');

      expect(chantiers).toHaveLength(2);
      expect(relance?.valeurGagneeParAn).toStrictEqual(
        diagnostic.estimation.travailRattrape.parProcessus[0]?.valeurGagneeParAn,
      );
      expect(relance).toMatchObject({ numero: 2, abandonne: true });
    });

    it('n’ajoutent aucune note sans tâche abandonnée', () => {
      expect(
        diapositive(construireDeck(deuxProcessus(), complet('dirigeant')), 'GainsAttendus'),
      ).toMatchObject({
        travailRattrape: [],
        notes: [],
      });
    });
  });

  describe('options d’hébergement', () => {
    it.each([
      ['dirigeant', 'courte'],
      ['dirigeant', 'complete'],
      ['technique', 'courte'],
      ['technique', 'complete'],
    ] as const)('les compare juste après les gains (%s, %s)', (publicVise, duree) => {
      const deck = genres(construireDeck(avecDesOptions(), { public: publicVise, duree }));

      expect(deck[deck.indexOf('GainsAttendus') + 1]).toBe('Options');
      expect(deck[deck.indexOf('GainsAttendus') + 2]).toBe('Rentabilite');
      expect(deck.filter((g) => g === 'Options')).toHaveLength(1);
      expect(deck.filter((g) => g === 'Rentabilite')).toHaveLength(1);
    });

    it('n’ont pas de diapositive quand aucune n’est saisie, ni de rentabilité', () => {
      const deck = genres(construireDeck(deuxProcessus(), complet('technique')));

      expect(deck).not.toContain('Options');
      expect(deck).not.toContain('Rentabilite');
    });

    it('rentabilité : le gain annuel face au coût de chaque option, méthode dans les notes', () => {
      const diagnostic = avecDesOptions();
      const rentabilite = diapositive(
        construireDeck(diagnostic, complet('dirigeant')),
        'Rentabilite',
      );
      const { valeurGagneeParAn } = diagnostic.estimation.total;

      expect(rentabilite).toStrictEqual({
        kind: 'Rentabilite',
        ...calculerLaRentabilite(diagnostic.options, valeurGagneeParAn),
        notes: [NOTE_DE_LA_RENTABILITE],
      });
      expect(rentabilite.gainAnnuel).toStrictEqual(valeurGagneeParAn);
      expect(rentabilite.options.map((o) => o.nom)).toStrictEqual(['Au bureau', 'Dans le cloud']);
      // Les gains sont la valeur du temps libéré : le présentateur doit pouvoir le préciser.
      expect(NOTE_DE_LA_RENTABILITE).toContain('valeur du temps libéré');
      expect(NOTE_DE_LA_RENTABILITE).toContain('pas une économie de trésorerie');
      expect(NOTE_DE_LA_RENTABILITE).toContain('dès la mise en service');
    });

    it('sont chiffrées face au temps gagné, avec la méthode dans les notes du présentateur', () => {
      const diagnostic = avecDesOptions();
      const options = diapositive(construireDeck(diagnostic, complet('dirigeant')), 'Options');

      expect(options).toStrictEqual({
        kind: 'Options',
        tempsGagneParAn: diagnostic.estimation.total.tempsGagneParAn,
        options: diagnostic.coutDesOptions,
        notes: [NOTE_DU_COUT_PAR_HEURE],
      });
      // La note explique la formule : de quoi répondre à « d'où vient ce chiffre ? ».
      expect(NOTE_DU_COUT_PAR_HEURE).toContain(
        '(mise en place + matériel + 36 mois de frais) ÷ heures gagnées sur 3 ans',
      );
    });
  });

  describe('sélection et ordre des diapositives', () => {
    it('version complète pour un public technique : une diapositive par processus', () => {
      expect(genres(construireDeck(deuxProcessus(), complet('technique')))).toStrictEqual([
        'Titre',
        'Observation',
        'CoutCache',
        'TableauDesProcessus',
        'Architecture',
        'SolutionDUnProcessus',
        'SolutionDUnProcessus',
        'GainsAttendus',
        'FeuilleDeRoute',
        'ParOuCommencer',
        'Hypotheses',
      ]);
    });

    it('version complète pour un dirigeant : sans le détail par processus', () => {
      expect(genres(construireDeck(deuxProcessus(), complet('dirigeant')))).toStrictEqual([
        'Titre',
        'Observation',
        'CoutCache',
        'TableauDesProcessus',
        'Architecture',
        'GainsAttendus',
        'FeuilleDeRoute',
        'ParOuCommencer',
        'Hypotheses',
      ]);
    });

    it.each(['dirigeant', 'technique'] as const)(
      'version courte pour un public « %s »',
      (publicVise) => {
        expect(
          genres(construireDeck(deuxProcessus(), { public: publicVise, duree: 'courte' })),
        ).toStrictEqual([
          'Titre',
          'CoutCache',
          'Architecture',
          'GainsAttendus',
          'FeuilleDeRoute',
          'ParOuCommencer',
        ]);
      },
    );

    it('sans aucun processus, pas de diapositive « par où commencer »', () => {
      expect(genres(construireDeck(unDiagnostic([]), complet('technique')))).not.toContain(
        'ParOuCommencer',
      );
    });
  });

  describe('contenu', () => {
    it('titre : prospect, date en toutes lettres, version, potentiel et répartition du temps', () => {
      const v2 = valeurDe(deuxProcessus().reviser({}));
      const { total, parProcessus } = v2.estimation;

      expect(diapositive(construireDeck(v2, complet('dirigeant')), 'Titre')).toStrictEqual({
        kind: 'Titre',
        titre: 'Automatiser vos tâches répétitives',
        prospect: 'Négoce Durand',
        date: '26 octobre 2026',
        version: 2,
        couleur: undefined,
        logo: undefined,
        potentielParAn: total.valeurGagneeParAn.haut,
        repartition: [
          {
            numero: 1,
            nom: 'Relances',
            tempsActuelParAn: parProcessus[0]?.tempsActuelParAn,
          },
          {
            numero: 2,
            nom: 'Saisie des factures',
            tempsActuelParAn: parProcessus[1]?.tempsActuelParAn,
          },
        ],
        notes: [],
      });
    });

    it('titre : la couleur et le logo du prospect', () => {
      const diagnostic = unDiagnostic(deuxProcessus().processus, { nom: 'Négoce Durand' }, [], {
        couleur: uneCouleur('#1f5fbf'),
        logo: unLogo(),
      });

      expect(diapositive(construireDeck(diagnostic, complet('dirigeant')), 'Titre')).toMatchObject({
        couleur: '#1f5fbf',
        logo: unLogo().urlDeDonnees,
        notes: [],
      });
    });

    it('titre : une couleur trop claire est assombrie, et le présentateur en est prévenu', () => {
      const diagnostic = unDiagnostic(deuxProcessus().processus, { nom: 'Négoce Durand' }, [], {
        couleur: uneCouleur('#ffd400'),
      });
      const titre = diapositive(construireDeck(diagnostic, complet('dirigeant')), 'Titre');
      const lisible = uneCouleur('#ffd400').lisibleSurBlanc().hex;

      expect(titre.couleur).toBe(lisible);
      expect(titre.notes).toStrictEqual([
        `La couleur du prospect (#ffd400) a été assombrie en ${lisible} pour rester lisible sur fond blanc.`,
      ]);
    });

    it('observation : secteur, effectif, outils et processus relevés, numérotés', () => {
      const diagnostic = unDiagnostic(
        [
          unProcessusDuDiagnostic(
            { nom: 'Relances' },
            {
              source: unOutil('api', 'comptabilite', 'Pennylane'),
              cible: unOutil('email', 'messagerie', 'Outlook'),
            },
          ),
        ],
        { nom: 'Négoce Durand', secteur: 'Négoce', effectifTotal: unEffectif(25) },
      );

      expect(
        diapositive(construireDeck(diagnostic, complet('dirigeant')), 'Observation'),
      ).toMatchObject({
        secteur: 'Négoce',
        effectifTotal: 25,
        outils: [{ nom: 'Pennylane' }, { nom: 'Outlook' }],
        processus: [{ numero: 1, nom: 'Relances', abandonne: false }],
      });
    });

    it('observation : sans effectif connu', () => {
      expect(
        diapositive(construireDeck(deuxProcessus(), complet('dirigeant')), 'Observation'),
      ).toMatchObject({
        secteur: undefined,
        effectifTotal: undefined,
      });
    });

    it('coût caché : le temps et l’argent dépensés aujourd’hui, processus par processus', () => {
      const diagnostic = deuxProcessus();
      const { total, parProcessus } = diagnostic.estimation;

      expect(
        diapositive(construireDeck(diagnostic, complet('dirigeant')), 'CoutCache'),
      ).toStrictEqual({
        kind: 'CoutCache',
        tempsActuelParAn: total.tempsActuelParAn,
        valeurActuelleParAn: total.valeurActuelleParAn,
        equivalentsTempsPleinActuels: total.equivalentsTempsPleinActuels,
        nombreDeProcessus: 2,
        repartition: [
          { numero: 1, nom: 'Relances', tempsActuelParAn: parProcessus[0]?.tempsActuelParAn },
          {
            numero: 2,
            nom: 'Saisie des factures',
            tempsActuelParAn: parProcessus[1]?.tempsActuelParAn,
          },
        ],
        heuresAnnuellesTempsPlein: 1_607,
        notes: [],
      });
      // 600 s × 15 × 45,6 semaines = 114 h, plus la saisie de référence : 608 h
      expect(total.tempsActuelParAn.enSecondes).toBe(722 * HEURE);
      expect(parProcessus[0]?.tempsActuelParAn.enSecondes).toBe(114 * HEURE);
    });

    it('tableau des processus : les lignes numérotées et le total de l’estimation', () => {
      const diagnostic = deuxProcessus();

      expect(
        diapositive(construireDeck(diagnostic, complet('dirigeant')), 'TableauDesProcessus'),
      ).toStrictEqual({
        kind: 'TableauDesProcessus',
        lignes: diagnostic.estimation.parProcessus.map((ligne, i) => ({ ...ligne, numero: i + 1 })),
        total: diagnostic.estimation.total,
        notes: [],
      });
    });

    it.each([
      ['dirigeant', 'familles'],
      ['technique', 'briques'],
    ] as const)('architecture pour un public « %s » : détail par %s', (publicVise, detail) => {
      const diagnostic = deuxProcessus();
      const { architecture } = diagnostic;
      const numeros = { Relances: 1, 'Saisie des factures': 2 } as const;

      expect(
        diapositive(construireDeck(diagnostic, complet(publicVise)), 'Architecture'),
      ).toStrictEqual({
        kind: 'Architecture',
        detail,
        outils: architecture.outils,
        briques: architecture.briques.map(({ brique, processus }) => ({
          brique,
          processus: processus.map((nom) => ({
            numero: nom === 'Relances' ? numeros.Relances : numeros['Saisie des factures'],
            nom,
          })),
        })),
        utiliseIA: true,
        processus: [
          { numero: 1, nom: 'Relances' },
          { numero: 2, nom: 'Saisie des factures' },
        ],
        notes: [],
      });
    });

    it('architecture : chaque brique cite les processus qui s’en servent, par leur numéro', () => {
      const { briques } = diapositive(
        construireDeck(deuxProcessus(), complet('dirigeant')),
        'Architecture',
      );
      const qui = (id: string) =>
        briques.find(({ brique }) => brique.id === id)?.processus.map((p) => p.numero);

      // La notification ne sert qu'aux relances, l'extraction de documents qu'aux factures, le
      // journal aux deux.
      expect(qui('notification')).toStrictEqual([1]);
      expect(qui('extraction-documents')).toStrictEqual([2]);
      expect(qui('journal-reprise')).toStrictEqual([1, 2]);
    });

    it('solution de chaque processus, dans l’ordre de saisie, avec ses outils et ses taux retenus', () => {
      const diagnostic = deuxProcessus();
      const solutions = construireDeck(diagnostic, complet('technique')).filter(
        (d) => d.kind === 'SolutionDUnProcessus',
      );

      expect(solutions).toStrictEqual(
        apparier(diagnostic.architecture.solutions, diagnostic.processus).map(
          ([{ nom, solution }, { processus, profil }], i) => ({
            kind: 'SolutionDUnProcessus',
            processus: nom,
            numero: i + 1,
            solution,
            source: profil.source,
            cible: profil.cible,
            abandonne: false,
            tempsActuelParAn: diagnostic.estimation.parProcessus[i]?.tempsActuelParAn,
            taux: { bas: processus.tauxBas, haut: processus.tauxHaut },
            tempsGagneParAn: diagnostic.estimation.parProcessus[i]?.tempsGagneParAn,
            // Des documents s'automatisent en mode assisté, suggéré à 40-70 % : la saisie a gardé
            // 70-90 %, le présentateur en est prévenu.
            notes:
              i === 0
                ? []
                : [
                    'La conception suggérait 40 à 70 % pour ce niveau d’automatisation ; les taux retenus pendant l’entretien sont 70 à 90 %.',
                  ],
          }),
        ),
      );
    });

    it('solution : quand les taux retenus diffèrent de la suggestion, le présentateur le sait', () => {
      const diagnostic = unDiagnostic([
        unProcessusDuDiagnostic({ nom: 'Relances', tauxBas: 60, tauxHaut: 85 }),
        unProcessusDuDiagnostic({ nom: 'Saisie', tauxBas: 70, tauxHaut: 85 }),
        unProcessusDuDiagnostic({ nom: 'Tri', tauxBas: 60, tauxHaut: 90 }),
      ]);
      const notes = construireDeck(diagnostic, complet('technique'))
        .filter((d) => d.kind === 'SolutionDUnProcessus')
        .map((d) => d.notes);

      // Un transfert entre deux outils à API s'automatise complètement : 70 à 90 % suggérés.
      expect(notes).toStrictEqual([
        [
          'La conception suggérait 70 à 90 % pour ce niveau d’automatisation ; les taux retenus pendant l’entretien sont 60 à 85 %.',
        ],
        [
          'La conception suggérait 70 à 90 % pour ce niveau d’automatisation ; les taux retenus pendant l’entretien sont 70 à 85 %.',
        ],
        [
          'La conception suggérait 70 à 90 % pour ce niveau d’automatisation ; les taux retenus pendant l’entretien sont 60 à 90 %.',
        ],
      ]);
    });

    it('gains attendus : le total et la valeur de chaque processus, numérotés', () => {
      const diagnostic = deuxProcessus();
      const gains = diapositive(construireDeck(diagnostic, complet('dirigeant')), 'GainsAttendus');

      expect(gains.total).toStrictEqual(diagnostic.estimation.total);
      expect(gains.parProcessus).toStrictEqual(
        diagnostic.estimation.parProcessus.map((ligne, i) => ({
          numero: i + 1,
          processus: ligne.processus.nom,
          valeurGagneeParAn: ligne.valeurGagneeParAn,
        })),
      );
    });

    it('feuille de route : les gains rapides d’abord', () => {
      // La relance est complète, la saisie de documents seulement assistée, malgré sa valeur plus élevée.
      const { chantiers } = diapositive(
        construireDeck(deuxProcessus(), complet('dirigeant')),
        'FeuilleDeRoute',
      );

      expect(chantiers.map((c) => [c.rang, c.numero, c.nom, c.niveau])).toStrictEqual([
        [1, 1, 'Relances', 'complete'],
        [2, 2, 'Saisie des factures', 'assistee'],
      ]);
    });

    it('feuille de route : chaque étape s’ajoute aux précédentes, jusqu’au potentiel', () => {
      const diagnostic = deuxProcessus();
      const feuille = diapositive(
        construireDeck(diagnostic, complet('dirigeant')),
        'FeuilleDeRoute',
      );
      const [relances, saisie] = diagnostic.estimation.parProcessus.map(
        (ligne) => ligne.valeurGagneeParAn.haut.enCentimes,
      );

      expect(feuille.chantiers.map((c) => c.cumulAvantParAn.enCentimes)).toStrictEqual([
        0,
        relances,
      ]);
      expect(feuille.potentielParAn.enCentimes).toBe((relances ?? 0) + (saisie ?? 0));
    });

    it('par où commencer : le premier chantier, et sa part du potentiel', () => {
      const diagnostic = deuxProcessus();
      const deck = construireDeck(diagnostic, complet('dirigeant'));
      const debut = diapositive(deck, 'ParOuCommencer');
      const [premier] = diapositive(deck, 'FeuilleDeRoute').chantiers;
      const [relances, saisie] = diagnostic.estimation.parProcessus.map(
        (ligne) => ligne.valeurGagneeParAn.haut.enCentimes,
      );

      expect(debut).toMatchObject({
        kind: 'ParOuCommencer',
        chantier: { rang: 1, numero: 1, nom: 'Relances', niveau: 'complete' },
        nombreDeChantiers: 2,
        notes: [],
      });
      expect(debut.chantier.valeurGagneeParAn).toStrictEqual(premier?.valeurGagneeParAn);
      // Relances : 114 h × 35 € × 90 % = 3 591 €, sur 3 591 + 19 152 € de potentiel : 16 %.
      expect(debut.partDuPotentiel).toBe(
        Math.round((100 * (relances ?? 0)) / ((relances ?? 0) + (saisie ?? 0))),
      );
      expect(debut.partDuPotentiel).toBe(16);
    });

    it('par où commencer : un potentiel nul ne fait pas une part infinie', () => {
      const sansGain = unDiagnostic([unProcessusDuDiagnostic({ tauxBas: 0, tauxHaut: 0 })]);

      expect(
        diapositive(construireDeck(sansGain, complet('dirigeant')), 'ParOuCommencer')
          .partDuPotentiel,
      ).toBe(0);
    });

    it('par où commencer : un seul chantier pèse tout le potentiel', () => {
      expect(
        diapositive(construireDeck(unDiagnostic(), complet('dirigeant')), 'ParOuCommencer'),
      ).toMatchObject({ partDuPotentiel: 100, nombreDeChantiers: 1 });
    });

    it('hypothèses : calendrier, et tout ce qui permet de refaire le calcul de chaque processus', () => {
      const diagnostic = deuxProcessus();
      const hypotheses = diapositive(
        construireDeck(diagnostic, complet('dirigeant')),
        'Hypotheses',
      );

      expect(hypotheses.hypotheses).toBe(diagnostic.hypotheses);
      expect(hypotheses.processus).toStrictEqual(
        diagnostic.processus.map(({ processus }, i) => ({ numero: i + 1, processus })),
      );
    });
  });

  describe('numéro des processus', () => {
    /** Une tâche abandonnée au milieu : elle garde sa place, et les suivantes la leur. */
    const avecUnAbandonAuMilieu = () =>
      unDiagnostic([
        unProcessusDuDiagnostic({ nom: 'Saisie des factures' }, { donnees: 'documents' }),
        unProcessusDuDiagnostic(
          { nom: 'Relance des devis', abandonne: true },
          { nature: 'relance' },
        ),
        unProcessusDuDiagnostic(
          { nom: 'Relances', dureeEnSecondes: 600, frequence: [15, 'semaine'], personnes: 1 },
          { nature: 'relance' },
        ),
      ]);

    /** Chaque nom cité sur une diapositive, avec le numéro qu'elle lui donne. */
    const numerosCites = (d: Diapositive): (readonly [string, number])[] => {
      switch (d.kind) {
        case 'Titre':
        case 'CoutCache':
          return d.repartition.map((p) => [p.nom, p.numero]);
        case 'Observation':
          return d.processus.map((p) => [p.nom, p.numero]);
        case 'TableauDesProcessus':
          return d.lignes.map((l) => [l.processus.nom, l.numero]);
        case 'Architecture':
          return [
            ...d.processus.map((p): readonly [string, number] => [p.nom, p.numero]),
            ...d.briques.flatMap((b) =>
              b.processus.map((p): readonly [string, number] => [p.nom, p.numero]),
            ),
          ];
        case 'SolutionDUnProcessus':
          return [[d.processus, d.numero]];
        case 'GainsAttendus':
          return [...d.parProcessus, ...d.travailRattrape].map((p) => [p.processus, p.numero]);
        case 'FeuilleDeRoute':
          return d.chantiers.map((c) => [c.nom, c.numero]);
        case 'ParOuCommencer':
          return [[d.chantier.nom, d.chantier.numero]];
        case 'Hypotheses':
          return d.processus.map((p) => [p.processus.nom, p.numero]);
        case 'Options':
        case 'Rentabilite':
          return [];
      }
    };

    it('est la place du processus dans le diagnostic, la même sur toutes les diapositives', () => {
      const deck = construireDeck(avecUnAbandonAuMilieu(), complet('technique'));
      const cites = deck.flatMap(numerosCites);

      expect(new Set(cites.map(([nom, numero]) => `${String(numero)} ${nom}`))).toStrictEqual(
        new Set(['1 Saisie des factures', '2 Relance des devis', '3 Relances']),
      );
      // Toutes les diapositives qui citent des processus sont vérifiées.
      expect(
        new Set(deck.filter((d) => numerosCites(d).length > 0).map((d) => d.kind)),
      ).toStrictEqual(
        new Set([
          'Titre',
          'Observation',
          'CoutCache',
          'TableauDesProcessus',
          'Architecture',
          'SolutionDUnProcessus',
          'GainsAttendus',
          'FeuilleDeRoute',
          'ParOuCommencer',
          'Hypotheses',
        ]),
      );
    });

    it('les listes de tous les processus suivent l’ordre du diagnostic, abandons compris', () => {
      const deck = construireDeck(avecUnAbandonAuMilieu(), complet('technique'));
      const ordre = ['Saisie des factures', 'Relance des devis', 'Relances'];

      expect(diapositive(deck, 'Observation').processus.map((p) => p.nom)).toStrictEqual(ordre);
      expect(diapositive(deck, 'Architecture').processus.map((p) => p.nom)).toStrictEqual(ordre);
      expect(
        deck.flatMap((d) => (d.kind === 'SolutionDUnProcessus' ? [d.processus] : [])),
      ).toStrictEqual(ordre);
      expect(diapositive(deck, 'Hypotheses').processus.map((p) => p.processus.nom)).toStrictEqual(
        ordre,
      );
    });

    it('propriété : quel que soit l’ordre de saisie, un nom garde partout le même numéro', () => {
      const noms = ['Alpha', 'Bravo', 'Charlie', 'Delta'];
      fc.assert(
        fc.property(
          fc.shuffledSubarray(noms, { minLength: 1 }),
          fc.array(fc.boolean(), { minLength: 4, maxLength: 4 }),
          parametresDuDeck(),
          (ordre, abandons, parametres) => {
            const diagnostic = unDiagnostic(
              ordre.map((nom, i) =>
                unProcessusDuDiagnostic(
                  { nom, abandonne: abandons[i] ?? false, dureeEnSecondes: 60 * (i + 1) },
                  { nature: i % 2 === 0 ? 'relance' : 'saisie' },
                ),
              ),
            );
            return construireDeck(diagnostic, parametres)
              .flatMap(numerosCites)
              .every(([nom, numero]) => ordre.indexOf(nom) + 1 === numero);
          },
        ),
      );
    });
  });

  describe('alertes de cohérence', () => {
    const avecUneAlerte = () =>
      unDiagnostic([
        unProcessusDuDiagnostic({
          nom: 'Tri du courrier',
          dureeEnSecondes: 8 * HEURE,
          frequence: [1, 'jour'],
        }),
      ]);

    it('les signale au présentateur dès la diapositive de titre', () => {
      expect(
        diapositive(construireDeck(avecUneAlerte(), complet('dirigeant')), 'Titre').notes,
      ).toStrictEqual([
        'À vérifier avant de présenter : « Tri du courrier » représenterait 1824 h par personne et par an, plus qu’un temps plein (1607 h). La fréquence a peut-être été saisie pour toute l’équipe au lieu d’une personne.',
      ]);
    });

    it('ne les montre jamais au client', () => {
      const deck = construireDeck(avecUneAlerte(), complet('technique'));
      const visibleParLeClient = JSON.stringify(deck.map((d) => ({ ...d, notes: [] })));

      expect(visibleParLeClient).not.toContain('vérifier');
    });
  });

  describe('propriétés', () => {
    const parametres = () =>
      fc.record({
        public: fc.constantFrom<PublicVise>('dirigeant', 'technique'),
        duree: fc.constantFrom<DureeDePresentation>('courte', 'complete'),
      });

    it('même diagnostic, mêmes options et mêmes paramètres : même deck', () => {
      fc.assert(
        fc.property(parametres(), fc.boolean(), (p, options) => {
          const diagnostic = options ? avecDesOptions : deuxProcessus;
          return (
            JSON.stringify(construireDeck(diagnostic(), p)) ===
            JSON.stringify(construireDeck(diagnostic(), p))
          );
        }),
      );
    });

    it('commence toujours par le titre, et la version courte est extraite de la complète', () => {
      fc.assert(
        fc.property(parametres(), (p) => {
          const deck = genres(construireDeck(deuxProcessus(), p));
          const complete = genres(construireDeck(deuxProcessus(), { ...p, duree: 'complete' }));
          return deck[0] === 'Titre' && deck.every((genre) => complete.includes(genre));
        }),
      );
    });
  });
});
