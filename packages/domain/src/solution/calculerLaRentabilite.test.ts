import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { unMontant, uneOption } from '../testing/fabriques.js';
import { calculerLaRentabilite } from './calculerLaRentabilite.js';

const EURO = 100;

/** Un gain annuel, en euros : bas (prudent) et haut. */
const unGain = (bas: number, haut = bas) => ({
  bas: unMontant(bas * EURO),
  haut: unMontant(haut * EURO),
});

const auBureau = () =>
  uneOption({ nom: 'Au bureau', miseEnPlace: 2_000, materiel: 800, fraisMensuels: [30, 50] });
const dansLeCloud = () =>
  uneOption({ nom: 'Dans le cloud', miseEnPlace: 1_000, materiel: 0, fraisMensuels: [80, 120] });

/** Une option qui se rembourse en `mois` exactement, pour un gain de 1 200 € par mois. */
const remboursableEn = (mois: number, nom = 'Option') =>
  uneOption({ nom, miseEnPlace: mois * 1_000, materiel: 0, fraisMensuels: [0, 200] });

describe('calculerLaRentabilite', () => {
  it('rembourse chaque option par le gain prudent, face aux frais mensuels hauts', () => {
    // 12 000 € par an, soit 1 000 € par mois. Au bureau : 2 800 € au départ, 50 € de frais hauts,
    // 2 800 ÷ (1 000 − 50) = 2,95 mois, donc au bout du troisième mois.
    const rentabilite = calculerLaRentabilite([auBureau()], unGain(12_000, 20_000));
    const [bureau] = rentabilite.options;

    expect(rentabilite.gainAnnuel).toStrictEqual(unGain(12_000, 20_000));
    expect(rentabilite.gainMensuel).toStrictEqual(unMontant(1_000 * EURO));
    expect(bureau?.nom).toBe('Au bureau');
    expect(bureau?.depart).toStrictEqual(unMontant(2_800 * EURO));
    expect(bureau?.fraisMensuels).toStrictEqual(auBureau().fraisMensuels);
    expect(bureau?.remboursement?.enMois).toBeCloseTo(2_800 / 950, 10);
    expect(bureau?.remboursement?.moisEntiers).toBe(3);
  });

  it('chiffre le solde de la première année : 12 mois de gain, moins le départ et 12 mois de frais', () => {
    // 12 000 − 2 800 − 12 × 50 = 8 600 €
    const [bureau] = calculerLaRentabilite([auBureau()], unGain(12_000)).options;

    expect(bureau?.soldeLaPremiereAnnee).toBe(8_600 * EURO);
  });

  it('donne un solde négatif quand l’option coûte plus qu’elle ne rapporte la première année', () => {
    // 3 000 − 2 800 − 600 = −400 €
    const [bureau] = calculerLaRentabilite([auBureau()], unGain(3_000)).options;

    expect(bureau?.soldeLaPremiereAnnee).toBe(-400 * EURO);
  });

  it('retient l’option remboursée la première', () => {
    // Le cloud : 1 000 ÷ (1 000 − 120) = 1,14 mois, avant le bureau (2,95 mois).
    const rentabilite = calculerLaRentabilite([auBureau(), dansLeCloud()], unGain(12_000));

    expect(rentabilite.laPlusRapide?.nom).toBe('Dans le cloud');
    expect(rentabilite.laPlusRapide?.remboursement.moisEntiers).toBe(2);
  });

  it('à égalité, retient la première saisie', () => {
    const rentabilite = calculerLaRentabilite(
      [remboursableEn(3, 'Première'), remboursableEn(3, 'Seconde')],
      unGain(14_400),
    );

    expect(rentabilite.laPlusRapide?.nom).toBe('Première');
  });

  it('ne rembourse jamais une option dont les frais absorbent tout le gain', () => {
    // 600 € par an, soit 50 € par mois : exactement les frais hauts du bureau.
    const rentabilite = calculerLaRentabilite([auBureau()], unGain(600));

    expect(rentabilite.options[0]?.remboursement).toBeUndefined();
    expect(rentabilite.laPlusRapide).toBeUndefined();
    expect(rentabilite.horizonEnMois).toBe(36);
  });

  it('dit « au bout d’un mois » quand il n’y a rien à rembourser', () => {
    const [gratuite] = calculerLaRentabilite(
      [uneOption({ miseEnPlace: 0, materiel: 0, fraisMensuels: [10, 20] })],
      unGain(12_000),
    ).options;

    expect(gratuite?.remboursement).toStrictEqual({ enMois: 0, moisEntiers: 1 });
  });

  it.each([
    [1, 6],
    [6, 6],
    [7, 12],
    [12, 12],
    [13, 24],
    [25, 36],
    [36, 36],
    [40, 36],
  ])('remboursée en %i mois : la courbe couvre %i mois', (mois, horizon) => {
    // 14 400 € par an, soit 1 200 € par mois, moins 200 € de frais : 1 000 € par mois.
    expect(calculerLaRentabilite([remboursableEn(mois)], unGain(14_400)).horizonEnMois).toBe(
      horizon,
    );
  });

  it('sans option, rien à rembourser', () => {
    expect(calculerLaRentabilite([], unGain(12_000))).toMatchObject({
      options: [],
      laPlusRapide: undefined,
      horizonEnMois: 36,
    });
  });

  it('propriété : au mois du remboursement, le gain cumulé couvre le coût cumulé', () => {
    fc.assert(
      fc.property(
        fc.nat(50_000),
        fc.nat(5_000),
        fc.nat(500),
        fc.nat(200_000),
        (miseEnPlace, materiel, frais, gain) => {
          const option = uneOption({ miseEnPlace, materiel, fraisMensuels: [0, frais] });
          const [r] = calculerLaRentabilite([option], unGain(gain)).options;
          const cumul = (mois: number) => ({
            gain: (gain * EURO * mois) / 12,
            cout: (miseEnPlace + materiel) * EURO + frais * EURO * mois,
          });
          if (r?.remboursement === undefined) return gain / 12 <= frais;
          const { moisEntiers } = r.remboursement;
          const avant = cumul(moisEntiers - 1);
          const auMois = cumul(moisEntiers);
          return (
            auMois.gain >= auMois.cout - 1e-6 && (moisEntiers === 1 || avant.gain < avant.cout)
          );
        },
      ),
    );
  });
});
