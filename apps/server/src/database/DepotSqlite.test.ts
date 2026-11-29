import { lireLaSaisie, lireUnIdDeDiagnostic } from '@slideshow/application';
import {
  uneSaisieDeDiagnostic,
  verifierLeContratDuDepotDeDiagnostics,
} from '@slideshow/application/testing';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { DepotSqlite } from './DepotSqlite.js';
import { migrer } from './migrations.js';

const uneBaseMigree = () => {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  migrer(db);
  return db;
};

verifierLeContratDuDepotDeDiagnostics('SQLite', () => new DepotSqlite(uneBaseMigree()));

describe('DepotSqlite à l’import', () => {
  it('n’écrit rien quand une écriture échoue en cours d’import', () => {
    const depot = new DepotSqlite(uneBaseMigree());
    const id = lireUnIdDeDiagnostic('a');
    const v1 = lireLaSaisie(uneSaisieDeDiagnostic(), 1);
    if (!id.ok || !v1.ok) throw new Error('données de test invalides');

    // Deux fois la version 1 : la clé primaire refuse la seconde écriture.
    expect(() => depot.importer(id.value, [v1.value, v1.value])).toThrow(/UNIQUE/);
    expect(depot.historique(id.value)).toStrictEqual([]);
  });
});

describe('DepotSqlite et les logos', () => {
  const LOGO = 'data:image/png;base64,AQID';
  const id = () => {
    const lu = lireUnIdDeDiagnostic('a');
    if (!lu.ok) throw new Error('identifiant de test invalide');
    return lu.value;
  };
  const versionAvecLogo = (version: number, logo = LOGO, nom = 'Négoce Durand') => {
    const lu = lireLaSaisie(
      uneSaisieDeDiagnostic({ prospect: { nom }, theme: { couleur: '#1f5fbf', logo } }),
      version,
    );
    if (!lu.ok) throw new Error('saisie de test invalide');
    return lu.value;
  };
  const logosStockes = (db: DatabaseSync) =>
    db
      .prepare('SELECT url_de_donnees FROM logos')
      .all()
      .map((l) => l['url_de_donnees']);

  it('range une seule fois le logo que portent toutes les versions, et le rend à chacune', () => {
    const db = uneBaseMigree();
    const depot = new DepotSqlite(db);

    for (const version of [1, 2, 3]) depot.enregistrer(id(), versionAvecLogo(version));

    expect(logosStockes(db)).toStrictEqual([LOGO]);
    expect({
      ...db
        .prepare('SELECT COUNT(*) AS n FROM diagnostic_versions WHERE saisie LIKE ?')
        .get('%base64%'),
    }).toStrictEqual({ n: 0 });
    expect(depot.historique(id()).map((d) => d.theme.logo?.urlDeDonnees)).toStrictEqual([
      LOGO,
      LOGO,
      LOGO,
    ]);
    expect(depot.derniereVersion(id())?.theme.couleur?.hex).toBe('#1f5fbf');
    expect(depot.lister()).toMatchObject([{ prospect: 'Négoce Durand', derniereVersion: 3 }]);
  });

  it('ne garde pas le logo d’une version refusée parce que déjà enregistrée', () => {
    const db = uneBaseMigree();
    const depot = new DepotSqlite(db);
    depot.enregistrer(id(), versionAvecLogo(1));

    const refusee = depot.enregistrer(id(), versionAvecLogo(1, 'data:image/png;base64,BAUG'));

    expect(refusee).toStrictEqual({
      ok: false,
      error: { kind: 'VersionDejaEnregistree', id: id(), version: 1 },
    });
    expect(logosStockes(db)).toStrictEqual([LOGO]);
  });

  it('importe un historique et ses logos, rangés une seule fois', () => {
    const db = uneBaseMigree();
    const depot = new DepotSqlite(db);

    depot.importer(id(), [versionAvecLogo(1), versionAvecLogo(2)]);

    expect(logosStockes(db)).toStrictEqual([LOGO]);
    expect(depot.version(id(), 2)?.theme.logo?.urlDeDonnees).toBe(LOGO);
  });
});

describe('DepotSqlite face à un stock corrompu', () => {
  const id = () => {
    const lu = lireUnIdDeDiagnostic('a');
    if (!lu.ok) throw new Error('identifiant de test invalide');
    return lu.value;
  };

  const avecUneLigne = (identifiant: string, saisie: string) => {
    const db = uneBaseMigree();
    db.prepare('INSERT INTO diagnostic_versions (id, version, saisie) VALUES (?, 1, ?)').run(
      identifiant,
      saisie,
    );
    return new DepotSqlite(db);
  };

  it('signale une saisie dont la structure ne correspond plus au format', () => {
    const depot = avecUneLigne('a', JSON.stringify({ prospect: 'pas un objet' }));

    expect(() => depot.derniereVersion(id())).toThrow(/Stock corrompu \(a, version 1\)/);
  });

  it('signale une saisie refusée par les règles du domaine', () => {
    const depot = avecUneLigne(
      'a',
      JSON.stringify(uneSaisieDeDiagnostic({ dateDEntretien: '2026-02-30' })),
    );

    expect(() => depot.version(id(), 1)).toThrow(/Stock corrompu \(a, version 1\).*DateInvalide/);
  });

  it('signale un identifiant stocké invalide', () => {
    const depot = avecUneLigne('pas valide', JSON.stringify(uneSaisieDeDiagnostic()));

    expect(() => depot.lister()).toThrow(/Stock corrompu : identifiant « pas valide »/);
  });
});
