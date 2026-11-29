import type {
  BriqueDuDeck,
  DiapositiveArchitecture,
  DiapositiveSolutionDUnProcessus,
  FamilleDeBrique,
  RepereDeProcessus,
} from '@slideshow/domain';
import { enHeures, fourchette } from '../entretien/affichage.js';
import { LIBELLES_DES_NIVEAUX } from '../entretien/libelles.js';
import { Cadre, LegendeDesProcessus, NomDeProcessus, Numero, variables } from './elementsDuDeck.js';
import { classeDuProcessus } from './themes.js';

/** L'ordre du flux : ce qui déclenche, ce qui lit et écrit, ce qui transforme, puis le contrôle. */
const FAMILLES: readonly (readonly [FamilleDeBrique, string])[] = [
  ['declencheur', 'Déclencheurs'],
  ['connecteur', 'Connecteurs'],
  ['traitement', 'Traitements'],
  ['service', 'Services'],
  ['controle', 'Contrôle'],
];

const Qui = ({ processus }: { readonly processus: readonly RepereDeProcessus[] }) => (
  <span className="qui" aria-label={`Processus ${processus.map((p) => p.numero).join(', ')}`}>
    {processus.map(({ numero }) => (
      <Numero key={numero} numero={numero} />
    ))}
  </span>
);

/** Les processus d'une famille, chacun une fois, dans l'ordre du diagnostic. */
const processusDe = (briques: readonly BriqueDuDeck[]): RepereDeProcessus[] =>
  briques
    .flatMap((b) => b.processus)
    .filter((p, i, tous) => tous.findIndex((autre) => autre.numero === p.numero) === i)
    .sort((a, b) => a.numero - b.numero);

/**
 * Les outils du client à gauche, les familles de briques en colonnes dans l'ordre du flux. Chaque
 * brique dit quels processus s'en servent (public technique) ; pour un dirigeant, chaque famille.
 */
export const Architecture = ({ d }: { readonly d: DiapositiveArchitecture }) => {
  const familles = FAMILLES.map(([famille, libelle]) => ({
    famille,
    libelle,
    briques: d.briques.filter(({ brique }) => brique.famille === famille),
  })).filter(({ briques }) => briques.length > 0);
  let rang = 0;
  return (
    <Cadre rubrique="La solution" titre="Architecture cible" partie={undefined}>
      <div className="architecture" role="figure" aria-label="Schéma de l’architecture proposée">
        <div className="famille outils-du-client">
          <h4>Vos outils</h4>
          {d.outils.map((outil, i) => (
            <p key={outil.nom} className="brique outil a-bloc" style={variables({ '--i': i })}>
              {outil.nom}
            </p>
          ))}
        </div>
        <div className="familles">
          {familles.map(({ famille, libelle, briques }) => (
            <div key={famille} className="famille">
              <h4>{libelle}</h4>
              {d.detail === 'familles' && <Qui processus={processusDe(briques)} />}
              {briques.map(({ brique, processus }) => (
                <p
                  key={brique.id}
                  className={`brique a-bloc${brique.utiliseIA ? ' ia' : ''}`}
                  style={variables({ '--i': rang++ })}
                >
                  <span className="nom">{brique.nom}</span>
                  {d.detail === 'briques' && <Qui processus={processus} />}
                </p>
              ))}
            </div>
          ))}
        </div>
      </div>
      <LegendeDesProcessus processus={d.processus}>
        {d.utiliseIA && (
          <span className="entree">
            <i className="carre cadre-ia" />
            <span className="nom">brique qui fait appel à l’intelligence artificielle</span>
          </span>
        )}
      </LegendeDesProcessus>
    </Cadre>
  );
};

const LIBELLE_DE_FAMILLE: Readonly<Record<FamilleDeBrique, string>> = {
  declencheur: 'déclencheur',
  connecteur: 'connecteur',
  traitement: 'traitement',
  service: 'service',
  controle: 'contrôle',
};

/** La jauge du taux : la part prudente pleine, jusqu'à l'optimiste en clair. */
const Jauge = ({ d }: { readonly d: DiapositiveSolutionDUnProcessus }) => (
  <svg viewBox="0 0 420 36" role="img" aria-hidden="true" className="jauge">
    <rect className="piste" x={0} y={0} width={420} height={36} rx={6} />
    <rect
      className={`a-barre optimiste ${classeDuProcessus(d.numero)}`}
      style={variables({ '--i': 1 })}
      x={0}
      y={0}
      width={(420 * d.taux.haut.valeur) / 100}
      height={36}
      rx={6}
    />
    <rect
      className={`a-barre ${classeDuProcessus(d.numero)}`}
      x={0}
      y={0}
      width={(420 * d.taux.bas.valeur) / 100}
      height={36}
      rx={6}
    />
  </svg>
);

/** Le parcours de la donnée : de l'outil source à l'outil cible, par les briques du flux. */
export const Solution = ({ d }: { readonly d: DiapositiveSolutionDUnProcessus }) => {
  const flux = d.solution.briques.filter((b) => b.famille !== 'controle');
  const controle = d.solution.briques.filter((b) => b.famille === 'controle');
  const etapes = [
    { cle: 'source', nom: d.source.nom, detail: 'outil source', bout: true },
    ...flux.map((b) => ({
      cle: b.id,
      nom: b.nom,
      detail: LIBELLE_DE_FAMILLE[b.famille],
      bout: false,
    })),
    { cle: 'cible', nom: d.cible.nom, detail: 'outil cible', bout: true },
  ];
  const taux = fourchette(d.taux.bas.valeur, d.taux.haut.valeur, String);
  const temps = fourchette(
    d.tempsGagneParAn.bas.enSecondes,
    d.tempsGagneParAn.haut.enSecondes,
    enHeures,
  );
  return (
    <Cadre
      rubrique="La solution"
      titre={<NomDeProcessus numero={d.numero} nom={d.processus} />}
      partie={undefined}
    >
      <ol
        className="parcours"
        style={variables({ '--etapes': etapes.length })}
        aria-label="Parcours de la donnée"
      >
        {etapes.map(({ cle, nom, detail, bout }, i) => (
          <li
            key={cle}
            className={`etape a-bloc${bout ? ' bout' : ''}`}
            style={variables({ '--i': i })}
          >
            {nom}
            <small>{detail}</small>
          </li>
        ))}
      </ol>
      <div className="taux-et-raisons">
        <div className="taux">
          <p>
            <span className="chiffre moyen gain">{taux} %</span>
            <span className="legende-du-chiffre">
              du temps gagné · {LIBELLES_DES_NIVEAUX[d.solution.niveau]}
            </span>
          </p>
          <Jauge d={d} />
          <p className="legende-du-chiffre">
            soit {temps} {d.abandonne ? 'rattrapées' : 'rendues'} par an, sur{' '}
            {enHeures(d.tempsActuelParAn.enSecondes)}
            {d.abandonne ? ' qui ne sont plus faites' : ''}
          </p>
        </div>
        <div className="raisons">
          <p>
            <b>Pourquoi ce niveau</b> : {d.solution.raisonDuNiveau}.
          </p>
          {controle.length > 0 && (
            <p>
              <b>Contrôle</b> : {controle.map((b) => b.nom.toLocaleLowerCase('fr')).join(', ')}.
            </p>
          )}
        </div>
      </div>
    </Cadre>
  );
};
