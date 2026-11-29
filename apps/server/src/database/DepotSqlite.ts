import {
  decrireLeDiagnostic,
  lireLaSaisie,
  lireUnIdDeDiagnostic,
  rattacherLeLogo,
  schemaDeSaisieDeDiagnostic,
  separerLeLogo,
  type DepotDeDiagnostics,
  type DiagnosticDejaPresent,
  type IdDeDiagnostic,
  type ResumeDeDiagnostic,
  type VersionDejaEnregistree,
} from '@slideshow/application';
import { err, ok, type Diagnostic, type Result } from '@slideshow/domain';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { empreinteDuLogo } from './empreinte.js';

// Les lignes renvoyées par node:sqlite ne sont pas typées : elles sont validées avant usage.
const ligneDeVersion = z.object({
  version: z.number().int(),
  saisie: z.string(),
  logo: z.string().nullable(),
});
const ligneDeResume = ligneDeVersion.extend({ id: z.string() });

/** Chaque version, avec son logo rangé à part (migration 2). */
const VERSIONS_ET_LOGOS = `diagnostic_versions AS v LEFT JOIN logos AS l ON l.empreinte = v.logo`;
const COLONNES = 'v.version, v.saisie, l.url_de_donnees AS logo';

const INSERTION = 'INSERT INTO diagnostic_versions (id, version, saisie, logo) VALUES (?, ?, ?, ?)';

/** Adapter SQLite du dépôt, tenu par le même contrat que le Fake en mémoire. */
export class DepotSqlite implements DepotDeDiagnostics {
  constructor(private readonly db: DatabaseSync) {}

  enregistrer(id: IdDeDiagnostic, diagnostic: Diagnostic): Result<void, VersionDejaEnregistree> {
    // La clé primaire (id, version) garantit qu'une version n'est jamais écrasée, même par deux
    // écritures concurrentes : la seconde n'insère rien, et son logo éventuel n'est pas gardé.
    return this.enTransaction(() =>
      this.ecrire(id, diagnostic, `${INSERTION} ON CONFLICT DO NOTHING`)
        ? ok(undefined)
        : err({ kind: 'VersionDejaEnregistree', id, version: diagnostic.version }),
    );
  }

  derniereVersion(id: IdDeDiagnostic): Diagnostic | undefined {
    const ligne = this.db
      .prepare(
        `SELECT ${COLONNES} FROM ${VERSIONS_ET_LOGOS} WHERE v.id = ? ORDER BY v.version DESC LIMIT 1`,
      )
      .get(id);
    return ligne === undefined ? undefined : this.relire(id, ligneDeVersion.parse(ligne));
  }

  version(id: IdDeDiagnostic, numero: number): Diagnostic | undefined {
    const ligne = this.db
      .prepare(`SELECT ${COLONNES} FROM ${VERSIONS_ET_LOGOS} WHERE v.id = ? AND v.version = ?`)
      .get(id, numero);
    return ligne === undefined ? undefined : this.relire(id, ligneDeVersion.parse(ligne));
  }

  historique(id: IdDeDiagnostic): readonly Diagnostic[] {
    return this.db
      .prepare(`SELECT ${COLONNES} FROM ${VERSIONS_ET_LOGOS} WHERE v.id = ? ORDER BY v.version`)
      .all(id)
      .map((ligne) => this.relire(id, ligneDeVersion.parse(ligne)));
  }

  importer(
    id: IdDeDiagnostic,
    historique: readonly Diagnostic[],
  ): Result<void, DiagnosticDejaPresent> {
    // Une transaction : un import interrompu ne laisse jamais un historique à moitié écrit.
    return this.enTransaction(() => {
      if (this.db.prepare('SELECT 1 FROM diagnostic_versions WHERE id = ?').get(id) !== undefined) {
        return err({ kind: 'DiagnosticDejaPresent', id });
      }
      for (const diagnostic of historique) this.ecrire(id, diagnostic, INSERTION);
      return ok(undefined);
    });
  }

  lister(): readonly ResumeDeDiagnostic[] {
    return (
      this.db
        .prepare(
          `SELECT v.id, ${COLONNES} FROM ${VERSIONS_ET_LOGOS}
         WHERE v.version = (SELECT MAX(version) FROM diagnostic_versions WHERE id = v.id)`,
        )
        .all()
        .map((brute) => {
          const ligne = ligneDeResume.parse(brute);
          const id = lireUnIdDeDiagnostic(ligne.id);
          if (!id.ok) throw new Error(`Stock corrompu : identifiant « ${ligne.id} »`);
          const diagnostic = this.relire(id.value, ligne);
          return {
            id: id.value,
            prospect: diagnostic.prospect.nom,
            dateDEntretien: diagnostic.dateDEntretien.iso,
            derniereVersion: diagnostic.version,
          };
        })
        // Même ordre que le Fake (comparaison française des noms), garanti par le contrat.
        .sort(
          (a, b) =>
            b.dateDEntretien.localeCompare(a.dateDEntretien) ||
            a.prospect.localeCompare(b.prospect, 'fr'),
        )
    );
  }

  /** Tout ou rien : validé si le travail réussit, annulé s'il échoue ou lève une exception. */
  private enTransaction<E>(travail: () => Result<void, E>): Result<void, E> {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const resultat = travail();
      this.db.exec(resultat.ok ? 'COMMIT' : 'ROLLBACK');
      return resultat;
    } catch (erreur) {
      this.db.exec('ROLLBACK');
      throw erreur;
    }
  }

  /**
   * Écrit une version, son logo rangé à part sous son empreinte : un logo déjà connu n'est pas
   * réécrit. Rend `false` si la version existait déjà et que l'insertion l'a ignorée.
   */
  private ecrire(id: IdDeDiagnostic, diagnostic: Diagnostic, insertion: string): boolean {
    const { saisie, logo } = separerLeLogo(decrireLeDiagnostic(diagnostic));
    const empreinte = logo === undefined ? null : empreinteDuLogo(logo);
    if (logo !== undefined) {
      this.db
        .prepare(
          'INSERT INTO logos (empreinte, url_de_donnees) VALUES (?, ?) ON CONFLICT DO NOTHING',
        )
        .run(empreinte, logo);
    }
    const { changes } = this.db
      .prepare(insertion)
      .run(id, diagnostic.version, JSON.stringify(saisie), empreinte);
    return changes > 0;
  }

  /**
   * Le stock repasse par la validation de structure puis par les règles du domaine : une ligne
   * modifiée à la main ou écrite par une version incompatible est une panne, jamais acceptée.
   */
  private relire(
    id: IdDeDiagnostic,
    ligne: { version: number; saisie: string; logo: string | null },
  ): Diagnostic {
    const corrompu = (raison: string) =>
      new Error(`Stock corrompu (${id}, version ${String(ligne.version)}) : ${raison}`);
    const saisie = schemaDeSaisieDeDiagnostic.safeParse(JSON.parse(ligne.saisie));
    if (!saisie.success) throw corrompu(saisie.error.message);
    const diagnostic = lireLaSaisie(
      rattacherLeLogo(saisie.data, ligne.logo ?? undefined),
      ligne.version,
    );
    if (!diagnostic.ok) throw corrompu(JSON.stringify(diagnostic.error));
    return diagnostic.value;
  }
}
