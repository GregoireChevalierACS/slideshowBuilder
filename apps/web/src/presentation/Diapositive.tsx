import { variables } from './elementsDuDeck.js';
import { Architecture, Solution } from './diapositivesDeLaSolution.js';
import { FeuilleDeRoute, Hypotheses, ParOuCommencer } from './diapositivesDeLaSuite.js';
import { Gains, Options, Rentabilite } from './diapositivesDesGains.js';
import { CoutCache, Observation, Tableau, Titre } from './diapositivesDuConstat.js';
import type { Page } from './pages.js';
import {
  APPARENCE_PAR_DEFAUT,
  COULEUR_DE_MARQUE_PAR_DEFAUT,
  type ApparenceDuDeck,
} from './themes.js';

/** Repère de bas de page : le prospect, le document et la place de la diapositive dans le deck. */
export interface PiedDeDiapositive {
  readonly prospect: string;
  /** À partir de 1. */
  readonly numero: number;
  readonly total: number;
}

/**
 * Une diapositive sur sa toile 16:9. Le même rendu sert à l'aperçu, au plein écran et au PDF. La
 * toile est le conteneur des mesures en `cqw` : la diapositive se met à l'échelle de la place
 * qu'on lui donne, miniature comprise. Le thème ne change que les jetons de couleur (styles.css).
 */
export const DiapositiveAffichee = ({
  page,
  pied,
  apparence = APPARENCE_PAR_DEFAUT,
}: {
  readonly page: Page;
  /** Absent pour un aperçu isolé (la page de titre dans la saisie du thème). */
  readonly pied?: PiedDeDiapositive;
  readonly apparence?: ApparenceDuDeck;
}) => {
  const { diapositive: d, partie, echelle = 1 } = page;
  const contenu = (() => {
    switch (d.kind) {
      case 'Titre':
        return <Titre d={d} theme={apparence.theme} />;
      case 'Observation':
        return <Observation d={d} partie={partie} />;
      case 'CoutCache':
        return <CoutCache d={d} />;
      case 'TableauDesProcessus':
        return <Tableau d={d} partie={partie} echelle={echelle} />;
      case 'Architecture':
        return <Architecture d={d} />;
      case 'SolutionDUnProcessus':
        return <Solution d={d} />;
      case 'GainsAttendus':
        return <Gains d={d} partie={partie} echelle={echelle} />;
      case 'Options':
        return <Options d={d} />;
      case 'Rentabilite':
        return <Rentabilite d={d} />;
      case 'FeuilleDeRoute':
        return <FeuilleDeRoute d={d} partie={partie} />;
      case 'ParOuCommencer':
        return <ParOuCommencer d={d} />;
      case 'Hypotheses':
        return <Hypotheses d={d} partie={partie} />;
    }
  })();
  return (
    <div className="toile">
      <section
        className={`diapositive diapositive-${d.kind} theme-${apparence.theme}`}
        aria-roledescription="diapositive"
        style={
          apparence.theme === 'marque'
            ? variables({ '--marque': apparence.couleurDuProspect ?? COULEUR_DE_MARQUE_PAR_DEFAUT })
            : undefined
        }
      >
        {contenu}
        {pied !== undefined && d.kind !== 'Titre' && (
          <footer className="pied-de-diapositive">
            <span>{pied.prospect} · Diagnostic d’automatisation</span>
            <span>
              {pied.numero} / {pied.total}
            </span>
          </footer>
        )}
      </section>
    </div>
  );
};
