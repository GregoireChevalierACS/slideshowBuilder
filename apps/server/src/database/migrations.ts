import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { empreinteDuLogo } from './empreinte.js';

/** Du SQL, ou du code quand le SQL ne suffit pas (calculer une empreinte). */
type Etape = string | ((db: DatabaseSync) => void);

interface Migration {
  readonly version: number;
  readonly nom: string;
  readonly monter: Etape;
  readonly descendre: Etape;
}

// Les lignes renvoyées par node:sqlite ne sont pas typées : elles sont validées avant usage.
const ligneAvecLogo = z.object({ id: z.string(), version: z.number().int(), logo: z.string() });

/** Sort chaque logo de la saisie pour le ranger, une seule fois, dans la table des logos. */
const sortirLesLogos = (db: DatabaseSync): void => {
  db.exec(`
    CREATE TABLE logos (
      -- NOT NULL explicite : SQLite accepte NULL dans une clé primaire qui n'est pas un entier.
      empreinte TEXT NOT NULL PRIMARY KEY CHECK (length(empreinte) = 64),
      url_de_donnees TEXT NOT NULL
    ) STRICT;
    ALTER TABLE diagnostic_versions ADD COLUMN logo TEXT REFERENCES logos (empreinte);
  `);
  const ranger = db.prepare(
    'INSERT INTO logos (empreinte, url_de_donnees) VALUES (?, ?) ON CONFLICT DO NOTHING',
  );
  // Sans couleur, le thème ne contenait que le logo : il disparaît avec lui, comme à l'écriture.
  const designer = db.prepare(`
    UPDATE diagnostic_versions
    SET logo = ?,
        saisie = CASE WHEN json_extract(saisie, '$.theme.couleur') IS NULL
                      THEN json_remove(saisie, '$.theme')
                      ELSE json_remove(saisie, '$.theme.logo') END
    WHERE id = ? AND version = ?
  `);
  const lignes = db
    .prepare(
      `SELECT id, version, json_extract(saisie, '$.theme.logo') AS logo FROM diagnostic_versions
       WHERE json_extract(saisie, '$.theme.logo') IS NOT NULL`,
    )
    .all()
    .map((ligne) => ligneAvecLogo.parse(ligne));
  for (const { id, version, logo } of lignes) {
    const empreinte = empreinteDuLogo(logo);
    ranger.run(empreinte, logo);
    designer.run(empreinte, id, version);
  }
};

// Migrations versionnées, jamais modifiées une fois livrées : une évolution du schéma en ajoute une.
export const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    nom: 'versions des diagnostics',
    // Chaque version est une ligne : on n'écrase jamais, on ajoute. La saisie est stockée en JSON
    // et relue par les règles du domaine (ADR 0007).
    monter: `
      CREATE TABLE diagnostic_versions (
        id TEXT NOT NULL,
        version INTEGER NOT NULL CHECK (version >= 1),
        saisie TEXT NOT NULL CHECK (json_valid(saisie)),
        PRIMARY KEY (id, version)
      ) STRICT;
    `,
    descendre: 'DROP TABLE diagnostic_versions;',
  },
  {
    version: 2,
    nom: 'logos stockés une seule fois',
    // Un logo pèse jusqu'à 200 Ko et chaque pause de frappe crée une version : recopié dans chaque
    // saisie, il faisait grossir la base et les exports de plusieurs dizaines de Mo par entretien.
    // Il est désormais rangé une fois, sous son empreinte SHA-256, et chaque version le désigne.
    monter: sortirLesLogos,
    // Le logo revient dans la saisie (fusion RFC 7396). SQLite ne sait pas retirer une colonne qui
    // porte une clé étrangère : la table est reconstruite, selon la procédure documentée.
    descendre: `
      UPDATE diagnostic_versions
      SET saisie = json_patch(saisie, json_object('theme', json_object('logo',
        (SELECT url_de_donnees FROM logos WHERE empreinte = diagnostic_versions.logo))))
      WHERE logo IS NOT NULL;
      CREATE TABLE diagnostic_versions_v1 (
        id TEXT NOT NULL,
        version INTEGER NOT NULL CHECK (version >= 1),
        saisie TEXT NOT NULL CHECK (json_valid(saisie)),
        PRIMARY KEY (id, version)
      ) STRICT;
      INSERT INTO diagnostic_versions_v1 (id, version, saisie)
        SELECT id, version, saisie FROM diagnostic_versions;
      DROP TABLE diagnostic_versions;
      ALTER TABLE diagnostic_versions_v1 RENAME TO diagnostic_versions;
      DROP TABLE logos;
    `,
  },
];

export const versionDuSchema = (db: DatabaseSync): number =>
  Number(db.prepare('PRAGMA user_version').get()?.['user_version']);

/** Une migration entière ou rien : le schéma et son numéro changent ensemble. */
const enTransaction = (db: DatabaseSync, etape: Etape, versionApres: number): void => {
  db.exec('BEGIN');
  try {
    if (typeof etape === 'string') db.exec(etape);
    else etape(db);
    db.exec(`PRAGMA user_version = ${String(versionApres)}`);
    db.exec('COMMIT');
  } catch (erreur) {
    db.exec('ROLLBACK');
    throw erreur;
  }
};

/** Monte ou descend le schéma jusqu'à la version cible (la dernière par défaut). */
export const migrer = (db: DatabaseSync, cible: number = MIGRATIONS.length): void => {
  if (!Number.isInteger(cible) || cible < 0 || cible > MIGRATIONS.length) {
    throw new RangeError(`Version de schéma inconnue : ${String(cible)}`);
  }
  const actuelle = versionDuSchema(db);

  MIGRATIONS.filter((m) => m.version > actuelle && m.version <= cible).forEach((m) => {
    enTransaction(db, m.monter, m.version);
  });
  MIGRATIONS.filter((m) => m.version <= actuelle && m.version > cible)
    .reverse()
    .forEach((m) => {
      enTransaction(db, m.descendre, m.version - 1);
    });
};
