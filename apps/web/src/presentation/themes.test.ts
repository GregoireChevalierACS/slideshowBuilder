import { describe, expect, it } from 'vitest';
import { classeDuProcessus, PROCESSUS_EN_COULEUR, THEMES_DU_DECK } from './themes.js';

describe('thèmes du deck', () => {
  it('propose Atlas, Nuit et la marque du client, Atlas en premier', () => {
    expect(THEMES_DU_DECK.map(([theme]) => theme)).toStrictEqual(['atlas', 'nuit', 'marque']);
  });

  it('donne à chacun des huit premiers processus sa couleur, et le gris aux suivants', () => {
    expect(Array.from({ length: 10 }, (_, i) => classeDuProcessus(i + 1))).toStrictEqual([
      'p-1',
      'p-2',
      'p-3',
      'p-4',
      'p-5',
      'p-6',
      'p-7',
      'p-8',
      'p-autre',
      'p-autre',
    ]);
    expect(PROCESSUS_EN_COULEUR).toBe(8);
  });

  it('un numéro hors du diagnostic n’a pas de couleur', () => {
    expect(classeDuProcessus(0)).toBe('p-autre');
  });
});
