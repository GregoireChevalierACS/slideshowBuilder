import { uneSaisieDeDiagnostic, uneSaisieDeProcessus } from '@slideshow/application/testing';
import { lireLaSaisie } from '@slideshow/application';
import { construireDeck, type Diapositive } from '@slideshow/domain';
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { decouper, LIGNES_PAR_PAGE, NOMS_PAR_PAGE, pagesDuDeck } from './pages.js';

const deckDe = (nombreDeProcessus: number, duree: 'courte' | 'complete' = 'complete') => {
  const lu = lireLaSaisie(
    uneSaisieDeDiagnostic({
      processus: Array.from({ length: nombreDeProcessus }, (_, i) =>
        uneSaisieDeProcessus({ nom: `Processus ${String(i + 1)}` }),
      ),
    }),
    1,
  );
  if (!lu.ok) throw new Error('saisie de test invalide');
  return construireDeck(lu.value, { public: 'technique', duree });
};

const genres = (pages: ReturnType<typeof pagesDuDeck>) =>
  pages.map(
    ({ diapositive, partie }) =>
      `${diapositive.kind}${partie === undefined ? '' : ` ${String(partie.numero)}/${String(partie.total)}`}`,
  );

describe('decouper', () => {
  it('découpe en morceaux de taille donnée', () => {
    expect(decouper([1, 2, 3, 4, 5], 2)).toStrictEqual([[1, 2], [3, 4], [5]]);
  });

  it('équilibre les morceaux : dix lignes en deux pages de cinq, pas sept et trois', () => {
    expect(decouper([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 7)).toStrictEqual([
      [1, 2, 3, 4, 5],
      [6, 7, 8, 9, 10],
    ]);
    expect(decouper([1, 2, 3, 4, 5, 6, 7, 8], 7)).toStrictEqual([
      [1, 2, 3, 4],
      [5, 6, 7, 8],
    ]);
  });

  it('propriété : ni perte ni doublon, au plus `taille` par morceau, écarts d’au plus un', () => {
    fc.assert(
      fc.property(
        fc.array(fc.nat(), { maxLength: 60 }),
        fc.integer({ min: 1, max: 15 }),
        (liste, taille) => {
          const morceaux = decouper(liste, taille);
          const longueurs = morceaux.map((m) => m.length);
          return (
            JSON.stringify(morceaux.flat()) === JSON.stringify(liste) &&
            longueurs.every((l) => l <= taille) &&
            Math.max(...longueurs) - Math.min(...longueurs) <= 1 &&
            morceaux.length === Math.max(1, Math.ceil(liste.length / taille))
          );
        },
      ),
    );
  });

  it('rend toujours au moins un morceau, même vide', () => {
    expect(decouper([], 3)).toStrictEqual([[]]);
  });
});

describe('pagesDuDeck', () => {
  it('garde une diapositive par élément du deck quand tout tient', () => {
    const deck = deckDe(2);

    expect(pagesDuDeck(deck).map((p) => p.diapositive)).toStrictEqual(deck);
    expect(pagesDuDeck(deck).every((p) => p.partie === undefined)).toBe(true);
  });

  it('découpe les listes trop longues en plusieurs pages numérotées', () => {
    const pages = pagesDuDeck(deckDe(LIGNES_PAR_PAGE + 1));

    expect(genres(pages).filter((g) => g.startsWith('TableauDesProcessus'))).toStrictEqual([
      'TableauDesProcessus 1/2',
      'TableauDesProcessus 2/2',
    ]);
    expect(genres(pages).filter((g) => g.startsWith('GainsAttendus'))).toStrictEqual([
      'GainsAttendus 1/2',
      'GainsAttendus 2/2',
    ]);
    expect(genres(pages).filter((g) => g.startsWith('FeuilleDeRoute'))).toStrictEqual([
      'FeuilleDeRoute 1/2',
      'FeuilleDeRoute 2/2',
    ]);
    expect(genres(pages).filter((g) => g.startsWith('Hypotheses'))).toStrictEqual([
      'Hypotheses 1/2',
      'Hypotheses 2/2',
    ]);
    expect(genres(pages).filter((g) => g.startsWith('Observation'))).toStrictEqual(['Observation']);
  });

  it('répartit les lignes sans en perdre ni en dupliquer', () => {
    const pages = pagesDuDeck(deckDe(2 * LIGNES_PAR_PAGE + 3));
    const lignes = pages.flatMap(({ diapositive }) =>
      diapositive.kind === 'TableauDesProcessus'
        ? diapositive.lignes.map((l) => l.processus.nom)
        : [],
    );

    expect(lignes).toStrictEqual(
      Array.from({ length: 2 * LIGNES_PAR_PAGE + 3 }, (_, i) => `Processus ${String(i + 1)}`),
    );
  });

  it('découpe aussi une longue liste de processus observés', () => {
    const pages = pagesDuDeck(deckDe(NOMS_PAR_PAGE + 1));
    const observation = pages.filter((p) => p.diapositive.kind === 'Observation');

    expect(observation.map((p) => p.partie)).toStrictEqual([
      { numero: 1, total: 2 },
      { numero: 2, total: 2 },
    ]);
  });

  it('ne touche pas aux diapositives sans liste', () => {
    const deck = deckDe(LIGNES_PAR_PAGE + 1, 'courte');
    const titre = deck.find(
      (d): d is Extract<Diapositive, { kind: 'Titre' }> => d.kind === 'Titre',
    );

    expect(pagesDuDeck(deck)[0]).toStrictEqual({
      diapositive: titre,
      partie: undefined,
      echelle: undefined,
    });
  });

  it('mesure les barres de chaque page à l’échelle de toute la liste', () => {
    const pages = pagesDuDeck(deckDe(LIGNES_PAR_PAGE + 1));
    const echelles = (kind: Diapositive['kind']) =>
      pages.filter((p) => p.diapositive.kind === kind).map((p) => p.echelle);
    const [tableau] = pages.flatMap((p) =>
      p.diapositive.kind === 'TableauDesProcessus' ? [p.diapositive] : [],
    );
    const plusLong = Math.max(...(tableau?.lignes ?? []).map((l) => l.tempsActuelParAn.enSecondes));

    // Tous les processus de test sont identiques : la même échelle, sur chaque page.
    expect(echelles('TableauDesProcessus')).toStrictEqual([plusLong, plusLong]);
    expect(new Set(echelles('GainsAttendus')).size).toBe(1);
    expect(echelles('FeuilleDeRoute')).toStrictEqual([undefined, undefined]);
  });

  it('une échelle vaut au moins 1 : un gain nul ne fait pas une barre infinie', () => {
    const lu = lireLaSaisie(
      uneSaisieDeDiagnostic({ processus: [uneSaisieDeProcessus({ tauxBas: 0, tauxHaut: 0 })] }),
      1,
    );
    if (!lu.ok) throw new Error('saisie de test invalide');
    const gains = pagesDuDeck(
      construireDeck(lu.value, { public: 'dirigeant', duree: 'courte' }),
    ).find((p) => p.diapositive.kind === 'GainsAttendus');

    expect(gains?.echelle).toBe(1);
  });

  it('garde seules sur leur page les nouvelles diapositives : rentabilité, par où commencer', () => {
    const lu = lireLaSaisie(
      uneSaisieDeDiagnostic({
        options: [
          {
            nom: 'Au bureau',
            miseEnPlaceEnCentimes: 100_000,
            materielEnCentimes: 0,
            fraisMensuelsBasEnCentimes: 1_000,
            fraisMensuelsHautEnCentimes: 2_000,
            inclus: [],
            limites: [],
          },
        ],
      }),
      1,
    );
    if (!lu.ok) throw new Error('saisie de test invalide');

    expect(
      genres(pagesDuDeck(construireDeck(lu.value, { public: 'dirigeant', duree: 'courte' }))),
    ).toStrictEqual([
      'Titre',
      'CoutCache',
      'Architecture',
      'GainsAttendus',
      'Options',
      'Rentabilite',
      'FeuilleDeRoute',
      'ParOuCommencer',
    ]);
  });
});
