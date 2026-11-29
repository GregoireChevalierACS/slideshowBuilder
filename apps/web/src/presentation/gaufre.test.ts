import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { disposerLaGaufre } from './gaufre.js';

const HEURE = 3_600;
const TEMPS_PLEIN = 1_607;

/** Le temps de `semaines` semaines d'un temps plein, en secondes. */
const semaines = (nombre: number) => ((nombre * TEMPS_PLEIN) / 52) * HEURE;

const compter = (cases: readonly (number | undefined)[], numero: number | undefined) =>
  cases.filter((c) => c === numero).length;

describe('disposerLaGaufre', () => {
  it('une personne : 13 colonnes sur 4 lignes, une case par semaine occupée', () => {
    const gaufre = disposerLaGaufre(
      [
        { numero: 1, secondes: semaines(10) },
        { numero: 2, secondes: semaines(3) },
      ],
      TEMPS_PLEIN,
    );

    expect(gaufre).toMatchObject({ colonnes: 13, lignes: 4, semainesParCase: 1 });
    expect(gaufre.semaines).toBeCloseTo(13);
    expect(gaufre.cases).toHaveLength(52);
    // Dans l'ordre du diagnostic : d'abord le processus 1, puis le 2, puis les semaines libres.
    expect(gaufre.cases.slice(0, 14)).toStrictEqual([
      ...Array<number>(10).fill(1),
      2,
      2,
      2,
      undefined,
    ]);
    expect(compter(gaufre.cases, undefined)).toBe(39);
  });

  it('arrondit chaque part en gardant le total : les plus grands restes l’emportent', () => {
    // 1,4 + 1,3 + 1,3 = 4 : les entiers font 3, la case qui manque va au plus grand reste.
    const gaufre = disposerLaGaufre(
      [
        { numero: 1, secondes: semaines(1.4) },
        { numero: 2, secondes: semaines(1.3) },
        { numero: 3, secondes: semaines(1.3) },
      ],
      TEMPS_PLEIN,
    );

    expect([1, 2, 3].map((n) => compter(gaufre.cases, n))).toStrictEqual([2, 1, 1]);
  });

  it('à reste égal, le premier processus du diagnostic l’emporte', () => {
    const gaufre = disposerLaGaufre(
      [
        { numero: 4, secondes: semaines(1.5) },
        { numero: 7, secondes: semaines(1.5) },
      ],
      TEMPS_PLEIN,
    );

    expect([4, 7].map((n) => compter(gaufre.cases, n))).toStrictEqual([2, 1]);
  });

  it('sans aucun temps : une année vide', () => {
    const gaufre = disposerLaGaufre([], TEMPS_PLEIN);

    expect(gaufre).toMatchObject({ colonnes: 13, lignes: 4, semaines: 0 });
    expect(compter(gaufre.cases, undefined)).toBe(52);
  });

  it('plusieurs personnes : deux lignes de 26 semaines par personne', () => {
    const gaufre = disposerLaGaufre([{ numero: 1, secondes: semaines(120) }], TEMPS_PLEIN);

    expect(gaufre).toMatchObject({ colonnes: 26, lignes: 6, semainesParCase: 1 });
    expect(compter(gaufre.cases, 1)).toBe(120);
  });

  it('au-delà de six personnes, une case vaut plusieurs semaines', () => {
    // 10 temps pleins : deux semaines par case, 5 « personnes » de deux lignes.
    const gaufre = disposerLaGaufre([{ numero: 1, secondes: semaines(520) }], TEMPS_PLEIN);

    expect(gaufre).toMatchObject({ colonnes: 26, lignes: 10, semainesParCase: 2 });
    expect(compter(gaufre.cases, 1)).toBe(260);
  });

  it('propriété : chaque semaine occupée a sa case, et toutes tiennent dans la gaufre', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 400 * HEURE }), { maxLength: 12 }),
        (durees) => {
          const gaufre = disposerLaGaufre(
            durees.map((secondes, i) => ({ numero: i + 1, secondes })),
            TEMPS_PLEIN,
          );
          const remplies = gaufre.cases.filter((c) => c !== undefined).length;
          return (
            gaufre.cases.length === gaufre.colonnes * gaufre.lignes &&
            remplies === Math.round(gaufre.semaines / gaufre.semainesParCase) &&
            gaufre.cases.every(
              (c, k) => k === 0 || c === undefined || (gaufre.cases[k - 1] ?? 0) <= c,
            )
          );
        },
      ),
    );
  });
});
