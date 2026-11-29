import type { CSSProperties, ReactNode } from 'react';
import type { Page } from './pages.js';
import { classeDuProcessus, PROCESSUS_EN_COULEUR } from './themes.js';

// Les éléments communs aux diapositives : cadre, numéro de processus, légendes, variables CSS.

export type Partie = Page['partie'];

/** La dernière page d'une liste répartie (ou la seule) porte le total. */
export const estLaDerniere = (partie: Partie) =>
  partie === undefined || partie.numero === partie.total;

/** Le fil du récit : le client sait toujours où il en est. */
type Rubrique = 'Le constat' | 'La solution' | 'Les gains' | 'La suite' | 'Annexe';

/** Des variables CSS en style en ligne : `--n`, `--i`… Les tailles restent dans styles.css. */
export const variables = (valeurs: Readonly<Record<`--${string}`, string | number>>) => {
  const style: CSSProperties = {};
  return Object.assign(style, valeurs);
};

export const Cadre = ({
  rubrique,
  titre,
  partie,
  children,
}: {
  readonly rubrique: Rubrique;
  readonly titre: ReactNode;
  readonly partie: Partie;
  readonly children: ReactNode;
}) => (
  <>
    <header className="entete-de-diapositive">
      <p className="rubrique">{rubrique}</p>
      <h2 className="titre-de-diapositive">
        {titre}
        {partie !== undefined && (
          <span className="partie">
            {' '}
            · {partie.numero}/{partie.total}
          </span>
        )}
      </h2>
    </header>
    <div className="contenu-de-diapositive">{children}</div>
  </>
);

/** Le numéro d'un processus, sur sa couleur : il se suit d'une diapositive à l'autre. */
export const Numero = ({ numero }: { readonly numero: number }) => (
  <span className={`numero ${classeDuProcessus(numero)}`}>{numero}</span>
);

/** Un nom de processus précédé de son numéro, qui revient à la ligne dans sa colonne. */
export const NomDeProcessus = ({
  numero,
  nom,
  children,
}: {
  readonly numero: number;
  readonly nom: string;
  readonly children?: ReactNode;
}) => (
  <span className="nom-de-processus">
    <Numero numero={numero} />
    <span className="libelle">
      {nom}
      {children}
    </span>
  </span>
);

/**
 * La légende des couleurs : un carré par processus en couleur, puis les suivants regroupés en gris
 * (au-delà de huit, une couleur ne se recycle jamais).
 */
export const LegendeDesProcessus = ({
  processus,
  children,
}: {
  readonly processus: readonly { readonly numero: number; readonly nom: string }[];
  readonly children?: ReactNode;
}) => {
  const enCouleur = processus.filter(({ numero }) => numero <= PROCESSUS_EN_COULEUR);
  const enGris = processus
    .filter(({ numero }) => numero > PROCESSUS_EN_COULEUR)
    .map(({ numero }) => numero);
  const [premierGris, dernierGris] = [Math.min(...enGris), Math.max(...enGris)];
  return (
    <p className="legende">
      {enCouleur.map(({ numero, nom }) => (
        <span key={numero} className="entree processus">
          <Numero numero={numero} />
          <span className="nom">{nom}</span>
        </span>
      ))}
      {enGris.length > 0 && (
        <span className="entree processus">
          <i className="carre p-autre" />
          <span className="nom">
            {premierGris === dernierGris
              ? `processus ${String(premierGris)}`
              : `processus ${String(premierGris)} à ${String(dernierGris)}`}
          </span>
        </span>
      )}
      {children}
    </p>
  );
};
