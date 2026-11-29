import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { uneSaisieDeDiagnostic } from '../testing/saisies.js';
import { rattacherLeLogo, separerLeLogo } from './logoAPart.js';
import type { SaisieDeDiagnostic } from './SaisieDeDiagnostic.js';

const LOGO = 'data:image/png;base64,AQID';

describe('logo à part', () => {
  it.each<[string, SaisieDeDiagnostic, SaisieDeDiagnostic, string | undefined]>([
    ['sans thème', uneSaisieDeDiagnostic(), uneSaisieDeDiagnostic(), undefined],
    [
      'avec une couleur seule',
      uneSaisieDeDiagnostic({ theme: { couleur: '#123456' } }),
      uneSaisieDeDiagnostic({ theme: { couleur: '#123456' } }),
      undefined,
    ],
    [
      'avec un logo seul : le thème disparaît avec lui',
      uneSaisieDeDiagnostic({ theme: { logo: LOGO } }),
      uneSaisieDeDiagnostic(),
      LOGO,
    ],
    [
      'avec un logo et une couleur : la couleur reste',
      uneSaisieDeDiagnostic({ theme: { couleur: '#123456', logo: LOGO } }),
      uneSaisieDeDiagnostic({ theme: { couleur: '#123456' } }),
      LOGO,
    ],
  ])('sépare le logo d’une saisie %s', (_, saisie, sansLogo, logo) => {
    expect(separerLeLogo(saisie)).toStrictEqual({ saisie: sansLogo, logo });
  });

  it('rattacher ce qu’on a séparé redonne exactement la saisie de départ', () => {
    fc.assert(
      fc.property(
        fc.option(fc.constantFrom('#123456', '#abcdef'), { nil: undefined }),
        fc.option(fc.constantFrom(LOGO, 'data:image/webp;base64,BAUG'), { nil: undefined }),
        (couleur, logo) => {
          const theme = {
            ...(couleur === undefined ? {} : { couleur }),
            ...(logo === undefined ? {} : { logo }),
          };
          const saisie = uneSaisieDeDiagnostic(Object.keys(theme).length === 0 ? {} : { theme });
          const separee = separerLeLogo(saisie);

          expect(rattacherLeLogo(separee.saisie, separee.logo)).toStrictEqual(saisie);
        },
      ),
    );
  });
});
