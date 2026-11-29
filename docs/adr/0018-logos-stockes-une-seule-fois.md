# 0018 — Logos stockés une seule fois

- **Date :** 2026-11-29
- **Statut :** acceptée
- **Complète :** [ADR 0011](0011-export-et-import-des-diagnostics.md) et [ADR 0016](0016-theme-du-prospect.md)

## Contexte

Le logo du prospect (ADR 0016) est une URL de données d'au plus 200 Ko, enregistrée dans la saisie. Or la sauvegarde automatique crée une version à chaque pause de frappe, et chaque version recopiait le logo :

- un entretien d'une heure compte plusieurs centaines de versions, soit plusieurs dizaines de Mo de logo identique, dans la base comme dans l'export ;
- **Tout exporter** dépassait vite la limite de 64 Mio de l'import : la sauvegarde ne pouvait plus être relue.

Relever la limite aurait déplacé le problème sans le résoudre.

L'ADR 0016 avait écarté le stockage à part pour deux raisons, que cette décision lève :

- **« Une ancienne version n'aurait plus le logo de l'époque »** : chaque version désigne _son_ logo par son contenu. Changer de logo crée une nouvelle entrée, et les versions précédentes gardent l'ancien.
- **« Un second stockage à sauvegarder »** : les logos sont dans la même base et dans le même fichier d'export que les versions.

## Décision

Un logo est rangé **une seule fois**, à part, et chaque version le désigne. La saisie de chaque version reste une photographie complète : le logo y est rattaché à la lecture, et le domaine le valide comme avant.

- **Dans la base (migration 2)** :
  - une table `logos`, adressée par le contenu : la clé est l'empreinte SHA-256 de l'URL de données ;
  - une colonne `diagnostic_versions.logo`, clé étrangère vers `logos`, vérifiée par SQLite (`PRAGMA foreign_keys = ON`) ;
  - écrire un logo déjà connu n'écrit rien, et une version refusée ne laisse pas son logo derrière elle (transaction) ;
  - la migration sort les logos des versions existantes ; sa descente les y remet, par une fusion RFC 7396 (`json_patch`), et reconstruit la table selon la procédure documentée de SQLite.
- **Dans le fichier d'export (format 6)** :
  - un champ `logos` liste chaque logo une fois, sous une clé (`logo-1`, `logo-2`…) attribuée dans l'ordre d'apparition, ce qui rend le fichier déterministe ;
  - chaque version qui en porte un le désigne par `logo` ;
  - à la lecture, une clé absente de `logos`, ou un logo à la fois dans la saisie et désigné, refuse le fichier entier en désignant la version ;
  - les fichiers des formats 1 à 5, logo recopié dans la saisie, restent lisibles.
- **Le partage est fait à un seul endroit** : `separerLeLogo` et `rattacherLeLogo` (couche application) sont l'aller et le retour, testés par propriété, et servent à la base comme à l'export.
- **L'API et l'interface ne changent pas** : une version lue porte toujours son logo dans sa saisie.

## Alternatives écartées

- **Relever la limite de l'import** : un pansement, et la base continue de grossir.
- **Créer moins de versions** (une par minute, une par changement d'écran) : change la promesse de l'historique, qui garde chaque état présenté.
- **Compresser l'export** : gzip ne voit que 32 Kio en arrière et ne retrouve donc pas un logo de 200 Ko répété. Le fichier cesserait aussi d'être lisible tel quel.
- **Stocker le logo en binaire (BLOB)** : un tiers plus léger, mais le réencodage en base 64 doit redonner exactement l'URL d'origine pour qu'une version relue reste identique à celle écrite. Le gain ne vaut pas ce risque.
- **Des empreintes SHA-256 comme clés du fichier d'export** : la couche application devrait dépendre d'une fonction de hachage. Dans un fichier autonome, des clés locales suffisent.

## Conséquences

- ✅ Un entretien de 300 versions avec un logo de 200 Ko s'exporte en moins de 1 Mio, contre plus de 60 Mo avant, et se réimporte (test de l'API).
- ✅ La base ne grossit plus avec le logo, et SQLite garantit qu'aucune version ne désigne un logo absent.
- ❌ Un fichier au format 6 n'est pas lisible par une version antérieure de l'application, qui le refuse avec un message explicite (`FormatTropRecent`).
- ❌ Une migration ne tient plus en SQL seul : le calcul de l'empreinte est fait en TypeScript, dans la même transaction.
