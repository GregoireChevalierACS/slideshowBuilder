import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { empreinteDuLogo } from './empreinte.js';
import { MIGRATIONS, migrer, versionDuSchema } from './migrations.js';

const baseVide = () => new DatabaseSync(':memory:');

const colonnes = (db: DatabaseSync, table: string) =>
  db
    .prepare(`SELECT name, type, "notnull" AS obligatoire, pk FROM pragma_table_info(?)`)
    .all(table)
    .map((c) => ({ ...c }));

const tables = (db: DatabaseSync) =>
  db
    .prepare(`SELECT name FROM sqlite_schema WHERE type = 'table' ORDER BY name`)
    .all()
    .map((t) => t['name']);

describe('migrations', () => {
  it('sont numérotées de 1 à n, sans trou', () => {
    expect(MIGRATIONS.map((m) => m.version)).toStrictEqual(MIGRATIONS.map((_, i) => i + 1));
  });

  it('amènent une base vide à la dernière version', () => {
    const db = baseVide();

    migrer(db);

    expect(versionDuSchema(db)).toBe(MIGRATIONS.length);
  });

  it('créent la table des versions de diagnostics', () => {
    const db = baseVide();
    migrer(db);

    expect(tables(db)).toStrictEqual(['diagnostic_versions', 'logos']);
    expect(colonnes(db, 'diagnostic_versions')).toStrictEqual([
      { name: 'id', type: 'TEXT', obligatoire: 1, pk: 1 },
      { name: 'version', type: 'INTEGER', obligatoire: 1, pk: 2 },
      { name: 'saisie', type: 'TEXT', obligatoire: 1, pk: 0 },
      { name: 'logo', type: 'TEXT', obligatoire: 0, pk: 0 },
    ]);
    expect(colonnes(db, 'logos')).toStrictEqual([
      { name: 'empreinte', type: 'TEXT', obligatoire: 1, pk: 1 },
      { name: 'url_de_donnees', type: 'TEXT', obligatoire: 1, pk: 0 },
    ]);
  });

  it('refusent une version inférieure à 1 et une saisie qui n’est pas du JSON', () => {
    const db = baseVide();
    migrer(db);
    const inserer = db.prepare(
      'INSERT INTO diagnostic_versions (id, version, saisie) VALUES (?, ?, ?)',
    );

    expect(() => {
      inserer.run('a', 0, '{}');
    }).toThrow(/CHECK constraint failed/);
    expect(() => {
      inserer.run('a', 1, 'pas du json');
    }).toThrow(/CHECK constraint failed/);
  });

  it('ne refont rien sur une base déjà à jour', () => {
    const db = baseVide();
    migrer(db);
    db.prepare("INSERT INTO diagnostic_versions (id, version, saisie) VALUES ('a', 1, '{}')").run();

    migrer(db);

    expect({ ...db.prepare('SELECT COUNT(*) AS n FROM diagnostic_versions').get() }).toStrictEqual({
      n: 1,
    });
  });

  it('s’annulent puis se réappliquent', () => {
    const db = baseVide();
    migrer(db);

    migrer(db, 0);
    expect(versionDuSchema(db)).toBe(0);
    expect(tables(db)).toStrictEqual([]);

    migrer(db);
    expect(tables(db)).toStrictEqual(['diagnostic_versions', 'logos']);
  });

  it('refusent une version cible inconnue', () => {
    expect(() => {
      migrer(baseVide(), MIGRATIONS.length + 1);
    }).toThrow(new RangeError(`Version de schéma inconnue : ${String(MIGRATIONS.length + 1)}`));
    expect(() => {
      migrer(baseVide(), -1);
    }).toThrow(RangeError);
  });

  it('annulent toute la migration si une étape échoue', () => {
    const db = baseVide();
    db.exec('CREATE TABLE diagnostic_versions (deja TEXT)');

    expect(() => {
      migrer(db);
    }).toThrow();
    expect(versionDuSchema(db)).toBe(0);
  });
});

describe('migration 2 : logos stockés une seule fois', () => {
  const LOGO = 'data:image/png;base64,AQID';
  const AUTRE_LOGO = 'data:image/png;base64,BAUG';
  const saisies = {
    sansTheme: { prospect: { nom: 'A' } },
    couleurSeule: { prospect: { nom: 'B' }, theme: { couleur: '#123456' } },
    logoSeul: { prospect: { nom: 'C' }, theme: { logo: LOGO } },
    logoEtCouleur: { prospect: { nom: 'D' }, theme: { couleur: '#abcdef', logo: LOGO } },
    autreLogo: { prospect: { nom: 'E' }, theme: { logo: AUTRE_LOGO } },
  };

  /** Une base au schéma 1, avec une version par saisie, logos recopiés dans la saisie. */
  const uneBaseAuSchema1 = () => {
    const db = baseVide();
    db.exec('PRAGMA foreign_keys = ON');
    migrer(db, 1);
    const inserer = db.prepare(
      'INSERT INTO diagnostic_versions (id, version, saisie) VALUES (?, 1, ?)',
    );
    for (const [id, saisie] of Object.entries(saisies)) inserer.run(id, JSON.stringify(saisie));
    return db;
  };

  const relire = (texte: unknown): unknown => {
    const valeur: unknown = JSON.parse(String(texte));
    return valeur;
  };
  const lignes = (db: DatabaseSync, colonneLogo = 'logo'): Record<string, unknown> =>
    Object.fromEntries(
      db
        .prepare(`SELECT id, saisie, ${colonneLogo} AS logo FROM diagnostic_versions ORDER BY id`)
        .all()
        .map((l) => [String(l['id']), { saisie: relire(l['saisie']), logo: l['logo'] }]),
    );

  it('sort chaque logo de la saisie, et ne range qu’une fois un logo partagé', () => {
    const db = uneBaseAuSchema1();

    migrer(db);

    expect(
      db
        .prepare('SELECT empreinte, url_de_donnees FROM logos ORDER BY url_de_donnees')
        .all()
        .map((l) => ({ ...l })),
    ).toStrictEqual([
      { empreinte: empreinteDuLogo(LOGO), url_de_donnees: LOGO },
      { empreinte: empreinteDuLogo(AUTRE_LOGO), url_de_donnees: AUTRE_LOGO },
    ]);
    expect(lignes(db)).toStrictEqual({
      sansTheme: { saisie: saisies.sansTheme, logo: null },
      couleurSeule: { saisie: saisies.couleurSeule, logo: null },
      // Un thème qui ne portait que le logo disparaît avec lui.
      logoSeul: { saisie: { prospect: { nom: 'C' } }, logo: empreinteDuLogo(LOGO) },
      logoEtCouleur: {
        saisie: { prospect: { nom: 'D' }, theme: { couleur: '#abcdef' } },
        logo: empreinteDuLogo(LOGO),
      },
      autreLogo: { saisie: { prospect: { nom: 'E' } }, logo: empreinteDuLogo(AUTRE_LOGO) },
    });
  });

  it('remet chaque logo dans sa saisie en redescendant, à l’identique', () => {
    const db = uneBaseAuSchema1();
    migrer(db);

    migrer(db, 1);

    expect(tables(db)).toStrictEqual(['diagnostic_versions']);
    expect(lignes(db, 'NULL')).toStrictEqual(
      Object.fromEntries(
        Object.entries(saisies).map(([id, saisie]) => [id, { saisie, logo: null }]),
      ),
    );
  });

  it('refuse une empreinte qui n’est pas un SHA-256 hexadécimal', () => {
    const db = baseVide();
    migrer(db);

    expect(() => {
      db.prepare("INSERT INTO logos VALUES ('courte', ?)").run(LOGO);
    }).toThrow(/CHECK constraint failed/);
  });
});
