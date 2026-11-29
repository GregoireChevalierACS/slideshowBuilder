import type { SaisieDeDiagnostic, SaisieInvalide } from '@slideshow/application';
import { useRaccourcis } from '../raccourcis/ContexteDesRaccourcis.js';
import { libelle } from '../raccourcis/raccourcis.js';
import { messageDuChamp } from './affichage.js';
import { ChampNumerique, Section } from './champs.js';
import type { EtatDeSauvegarde } from './useEntretien.js';

export type Selection = number | 'hypotheses' | 'options' | 'theme';

export const ListeDesProcessus = ({
  noms,
  selection,
  choisir,
  ajouter,
}: {
  readonly noms: readonly string[];
  readonly selection: Selection;
  readonly choisir: (selection: Selection) => void;
  readonly ajouter: () => void;
}) => {
  const { raccourcis } = useRaccourcis();
  return (
    <nav className="liste-des-processus" aria-label="Processus">
      <p className="titre-de-groupe">Processus</p>
      <ul>
        {noms.map((nom, position) => (
          <li key={position}>
            <button
              type="button"
              aria-current={selection === position}
              onClick={() => {
                choisir(position);
              }}
            >
              <span
                className="couleur-du-processus"
                aria-hidden="true"
                // Huit couleurs au plus : les suivants restent gris, une couleur ne se recycle pas.
                data-couleur={position < 8 ? position + 1 : undefined}
              />
              {nom}
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="ajout" onClick={ajouter}>
        Nouveau processus <kbd>{libelle(raccourcis.nouveauProcessus)}</kbd>
      </button>
      <p className="titre-de-groupe">Diagnostic</p>
      <button
        type="button"
        aria-current={selection === 'hypotheses'}
        onClick={() => {
          choisir('hypotheses');
        }}
      >
        Hypothèses de calcul
      </button>
      <button
        type="button"
        aria-current={selection === 'options'}
        onClick={() => {
          choisir('options');
        }}
      >
        Options d’hébergement
      </button>
      <button
        type="button"
        aria-current={selection === 'theme'}
        onClick={() => {
          choisir('theme');
        }}
      >
        Thème de la présentation
      </button>
    </nav>
  );
};

export const FormulaireDesHypotheses = ({
  hypotheses,
  modifier,
  erreur,
}: {
  readonly hypotheses: SaisieDeDiagnostic['hypotheses'];
  readonly modifier: (hypotheses: SaisieDeDiagnostic['hypotheses']) => void;
  readonly erreur: SaisieInvalide | undefined;
}) => {
  // Le domaine signale toutes les hypothèses sous un même champ : on place l'erreur au bon endroit.
  const surLesSemaines = erreur?.erreur.kind === 'SemainesDePointeInvalides';
  return (
    <form className="formulaire-des-hypotheses" aria-label="Hypothèses de calcul">
      <Section titre="Hypothèses de calcul">
        <ChampNumerique
          libelle="Jours travaillés par an"
          unite="j"
          valeur={hypotheses.joursTravaillesParAn}
          modifier={(joursTravaillesParAn) => {
            modifier({ ...hypotheses, joursTravaillesParAn });
          }}
        />
        <ChampNumerique
          libelle="Heures annuelles d’un temps plein"
          unite="h"
          valeur={hypotheses.heuresAnnuellesTempsPlein}
          erreur={surLesSemaines ? undefined : messageDuChamp(erreur, 'hypotheses')}
          modifier={(heuresAnnuellesTempsPlein) => {
            modifier({ ...hypotheses, heuresAnnuellesTempsPlein });
          }}
        />
        <p className="aide">228 jours et 1 607 h correspondent à un temps plein en France.</p>
        <ChampNumerique
          libelle="Semaines de pointe"
          unite="sem."
          valeur={hypotheses.semainesDePointe ?? 0}
          erreur={surLesSemaines ? messageDuChamp(erreur, 'hypotheses') : undefined}
          modifier={(semainesDePointe) => {
            // 0 semaine : pas de saison, le champ disparaît de la saisie (comme avant la saisonnalité).
            modifier({
              joursTravaillesParAn: hypotheses.joursTravaillesParAn,
              heuresAnnuellesTempsPlein: hypotheses.heuresAnnuellesTempsPlein,
              ...(semainesDePointe === 0 ? {} : { semainesDePointe }),
            });
          }}
        />
        <p className="aide">
          Pour une activité saisonnière : les processus saisonniers y ont leur fréquence « en saison
          ».
        </p>
      </Section>
    </form>
  );
};

export const IndicateurDeSauvegarde = ({
  sauvegarde,
  recharger,
}: {
  readonly sauvegarde: EtatDeSauvegarde;
  readonly recharger: () => void;
}) => {
  switch (sauvegarde.etat) {
    case 'enregistre':
      return (
        <p role="status" className="indicateur">
          Enregistré · version {sauvegarde.version}
        </p>
      );
    case 'en-attente':
    case 'enregistrement':
      return (
        <p role="status" className="indicateur">
          Enregistrement…
        </p>
      );
    case 'a-completer':
      return (
        <p role="status" className="indicateur attention">
          Non enregistré : {messageDuChamp(sauvegarde.erreur, sauvegarde.erreur.champ)}
        </p>
      );
    case 'echec':
      return (
        <p role="alert" className="indicateur">
          Non enregistré : {sauvegarde.message}
        </p>
      );
    case 'conflit':
      return (
        <div role="alert" className="bandeau-de-conflit">
          Ce diagnostic a été modifié ailleurs
          {sauvegarde.versionActuelle === undefined
            ? ''
            : ` (version ${String(sauvegarde.versionActuelle)})`}
          . Vos dernières modifications ne sont pas enregistrées.{' '}
          <button type="button" onClick={recharger}>
            Recharger la version actuelle
          </button>
        </div>
      );
  }
};
