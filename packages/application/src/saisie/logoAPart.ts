import type { SaisieDeDiagnostic } from './SaisieDeDiagnostic.js';

// Un logo pèse jusqu'à 200 Ko et ne change presque jamais, alors que chaque pause de frappe crée une
// version. Le stock et le fichier d'export le rangent donc à part, une seule fois, et chaque version
// le désigne. Ces deux fonctions sont l'aller et le retour : rattacher ce qu'on a séparé redonne
// exactement la saisie de départ.

export interface SaisieEtLogo {
  /** La saisie sans logo ; un thème qui ne portait que le logo disparaît avec lui. */
  readonly saisie: SaisieDeDiagnostic;
  readonly logo: string | undefined;
}

export const separerLeLogo = (saisie: SaisieDeDiagnostic): SaisieEtLogo => {
  const { theme, ...sansTheme } = saisie;
  if (theme?.logo === undefined) return { saisie, logo: undefined };
  return {
    saisie:
      theme.couleur === undefined ? sansTheme : { ...sansTheme, theme: { couleur: theme.couleur } },
    logo: theme.logo,
  };
};

export const rattacherLeLogo = (
  saisie: SaisieDeDiagnostic,
  logo: string | undefined,
): SaisieDeDiagnostic =>
  logo === undefined ? saisie : { ...saisie, theme: { ...saisie.theme, logo } };
