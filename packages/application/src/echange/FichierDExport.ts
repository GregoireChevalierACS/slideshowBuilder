import type { SaisieDeDiagnostic } from '../saisie/SaisieDeDiagnostic.js';

/** Le contenu d'un fichier d'export : l'historique complet de chaque diagnostic. */
export interface ExportDeDiagnostics {
  readonly format: 'slideshow-builder/diagnostics';
  /** Les versions précédentes restent lisibles ; on écrit toujours la dernière. */
  readonly versionDuFormat: 1 | 2 | 3 | 4 | 5 | 6;
  /** Format ISO. */
  readonly exporteLe: string;
  /**
   * Depuis le format 6 : chaque logo une seule fois (URL de données), sous une clé que les versions
   * désignent. Avant, le logo était recopié dans la saisie de chaque version.
   */
  readonly logos?: Readonly<Record<string, string>>;
  readonly diagnostics: readonly {
    readonly id: string;
    readonly versions: readonly {
      readonly version: number;
      /** La clé du logo de cette version dans `logos`. */
      readonly logo?: string;
      readonly saisie: SaisieDeDiagnostic;
    }[];
  }[];
}
