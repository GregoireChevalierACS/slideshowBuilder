import type {
  DiapositiveCoutCache,
  DiapositiveObservation,
  DiapositiveTableauDesProcessus,
  DiapositiveTitre,
} from '@slideshow/domain';
import { enDecimal, enEtp, enEuros, enHeures, fourchette } from '../entretien/affichage.js';
import { LIBELLES_DES_CATEGORIES } from '../entretien/libelles.js';
import {
  Cadre,
  estLaDerniere,
  LegendeDesProcessus,
  NomDeProcessus,
  variables,
  type Partie,
} from './elementsDuDeck.js';
import { disposerLaGaufre } from './gaufre.js';
import { classeDuProcessus, type ThemeDuDeck } from './themes.js';

const SURTITRE = 'Diagnostic d’automatisation';

/** La part de chaque tâche dans le temps passé : la signature de la page de titre Atlas. */
const BarreDuTemps = ({ d }: { readonly d: DiapositiveTitre }) => {
  // Au moins une seconde : des tâches toutes à zéro ne font pas de division par zéro.
  const total = Math.max(
    1,
    d.repartition.reduce((somme, p) => somme + p.tempsActuelParAn.enSecondes, 0),
  );
  const ESPACE = 4;
  const largeurUtile = 1_000 - ESPACE * (d.repartition.length - 1);
  const segments = d.repartition.map((p, i) => {
    const largeur = (largeurUtile * p.tempsActuelParAn.enSecondes) / total;
    const x =
      d.repartition
        .slice(0, i)
        .reduce(
          (somme, avant) => somme + (largeurUtile * avant.tempsActuelParAn.enSecondes) / total,
          0,
        ) +
      ESPACE * i;
    return { ...p, x, largeur };
  });
  return (
    <div className="signature">
      <svg
        viewBox="0 0 1000 14"
        role="img"
        aria-label="Part de chaque processus dans le temps passé"
      >
        {segments.map(({ numero, x, largeur }, i) => (
          <rect
            key={numero}
            className={`a-barre ${classeDuProcessus(numero)}`}
            style={variables({ '--i': i })}
            x={x}
            y={0}
            width={Math.max(largeur, 2)}
            height={14}
            rx={2}
          />
        ))}
      </svg>
      <LegendeDesProcessus processus={d.repartition} />
    </div>
  );
};

const Logo = ({ d }: { readonly d: DiapositiveTitre }) =>
  d.logo === undefined ? null : (
    <img className="logo-du-prospect" src={d.logo} alt={`Logo de ${d.prospect}`} />
  );

export const Titre = ({
  d,
  theme,
}: {
  readonly d: DiapositiveTitre;
  readonly theme: ThemeDuDeck;
}) => {
  switch (theme) {
    case 'nuit':
      return (
        <div className="titre-nuit">
          <Logo d={d} />
          <div className="a-bloc">
            <p className="surtitre">{SURTITRE}</p>
            <h1>{d.titre}</h1>
          </div>
          <div className="bas a-bloc" style={variables({ '--i': 2 })}>
            <div>
              <p className="prospect">
                <i style={{ backgroundColor: d.couleur }} />
                {d.prospect}
              </p>
              <p className="date">{d.date}</p>
            </div>
            {d.repartition.length > 0 && (
              <p className="potentiel">
                <span>Potentiel identifié</span>
                <b>jusqu’à {enEuros(d.potentielParAn.enCentimes)}</b>
                <span>par an, sur {d.repartition.length} processus</span>
              </p>
            )}
          </div>
        </div>
      );
    case 'marque':
      return (
        <div className="titre-marque">
          <div className="bloc">
            {d.logo !== undefined && (
              <span className="cadre-du-logo">
                <Logo d={d} />
              </span>
            )}
            <div>
              <p className="prospect">{d.prospect}</p>
              <p className="date">{d.date}</p>
            </div>
          </div>
          <div className="texte a-bloc" style={variables({ '--i': 1 })}>
            <p className="surtitre">{SURTITRE}</p>
            <h1>{d.titre}</h1>
            <p className="resume">
              {d.repartition.length} processus chiffrés, une architecture proposée et les gains
              attendus.
            </p>
          </div>
        </div>
      );
    case 'atlas':
      return (
        <div className="titre-atlas">
          <Logo d={d} />
          <p className="surtitre">{SURTITRE}</p>
          <h1>{d.titre}</h1>
          {/* La couleur du prospect, déjà rendue lisible par le domaine. */}
          <p className="prospect" style={{ color: d.couleur }}>
            {d.prospect}
          </p>
          <p className="date">{d.date}</p>
          {d.repartition.length > 0 && <BarreDuTemps d={d} />}
        </div>
      );
  }
};

const enSalaries = (effectif: number) =>
  `${String(effectif)} ${effectif === 1 ? 'salarié' : 'salariés'}`;

export const Observation = ({
  d,
  partie,
}: {
  readonly d: DiapositiveObservation;
  readonly partie: Partie;
}) => (
  <Cadre rubrique="Le constat" titre="Ce que nous avons observé" partie={partie}>
    <div className="observation">
      <div className="colonne">
        <div className="chiffres">
          {d.effectifTotal !== undefined && (
            <p className="a-bloc">
              <span className="chiffre petit">{enSalaries(d.effectifTotal)}</span>
              <span className="legende-du-chiffre">{d.secteur ?? 'dans l’entreprise'}</span>
            </p>
          )}
          <p className="a-bloc" style={variables({ '--i': 1 })}>
            <span className="chiffre petit">
              {d.outils.length} {d.outils.length === 1 ? 'outil' : 'outils'}
            </span>
            <span className="legende-du-chiffre">
              {d.effectifTotal === undefined && d.secteur !== undefined
                ? `au quotidien · ${d.secteur}`
                : 'au quotidien'}
            </span>
          </p>
        </div>
        <div>
          <h3 className="intitule">Les outils de l’équipe</h3>
          <ul className="outils" aria-label="Outils en place">
            {d.outils.map((outil, i) => (
              <li key={outil.nom} className="a-bloc" style={variables({ '--i': i + 2 })}>
                <b>{outil.nom}</b> <span>{LIBELLES_DES_CATEGORIES[outil.categorie]}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="colonne">
        <h3 className="intitule">Les tâches répétitives relevées</h3>
        <ol
          className="liste-de-processus"
          aria-label="Processus relevés"
          style={variables({ '--n': Math.max(d.processus.length, 2) })}
        >
          {d.processus.map(({ numero, nom, abandonne }, i) => (
            <li key={numero} className="a-bloc" style={variables({ '--i': i + 2 })}>
              <NomDeProcessus numero={numero} nom={nom}>
                {abandonne && <small> · plus faite aujourd’hui</small>}
              </NomDeProcessus>
            </li>
          ))}
        </ol>
      </div>
    </div>
  </Cadre>
);

/** « de 9 semaines et demie », « d’une demi-semaine »… au demi près. */
const enSemaines = (semaines: number): string => {
  const demis = Math.round(semaines * 2);
  const entieres = Math.floor(demis / 2);
  const etDemie = demis % 2 === 1;
  if (entieres === 0) return etDemie ? 'd’une demi-semaine' : 'de moins d’une demi-semaine';
  const mot = entieres === 1 ? 'semaine' : 'semaines';
  return `de ${String(entieres)} ${mot}${etDemie ? ' et demie' : ''}`;
};

/** L'année d'une personne en 52 semaines, chaque semaine occupée colorée par son processus. */
const Gaufre = ({ d }: { readonly d: DiapositiveCoutCache }) => {
  const gaufre = disposerLaGaufre(
    d.repartition.map(({ numero, tempsActuelParAn }) => ({
      numero,
      secondes: tempsActuelParAn.enSecondes,
    })),
    d.heuresAnnuellesTempsPlein,
  );
  const unePersonne = gaufre.colonnes === 13;
  const pas = unePersonne ? 62 : 32;
  const taille = unePersonne ? 56 : 27;
  // Plusieurs personnes : un écart de plus entre l'année de l'une et celle de la suivante.
  const ecart = unePersonne ? 0 : 14;
  const y = (ligne: number) => ligne * pas + Math.floor(ligne / 2) * ecart;
  const phrase = unePersonne
    ? `L’équivalent ${enSemaines(gaufre.semaines)} du temps plein d’une personne`
    : `L’équivalent de ${enDecimal(d.equivalentsTempsPleinActuels / 100)} temps pleins`;
  return (
    <div className="gaufre">
      <p className="phrase">{phrase}</p>
      <svg
        viewBox={`0 0 ${String(gaufre.colonnes * pas - (pas - taille))} ${String(y(gaufre.lignes - 1) + taille)}`}
        role="img"
        aria-label={`${phrase}, semaine par semaine`}
      >
        {gaufre.cases.map((numero, k) => (
          <rect
            key={k}
            className={`a-case ${numero === undefined ? 'vide' : classeDuProcessus(numero)}`}
            style={variables({ '--i': k % 52 })}
            x={(k % gaufre.colonnes) * pas}
            y={y(Math.floor(k / gaufre.colonnes))}
            width={taille}
            height={taille}
            rx={unePersonne ? 6 : 3}
          />
        ))}
      </svg>
      <LegendeDesProcessus processus={d.repartition}>
        {/* Le thème Marque n'a qu'une teinte : la légende dit ce qu'elle désigne. */}
        <span className="entree une-teinte">
          <i className="carre p-1" />
          <span className="nom entier">semaines occupées par ces tâches</span>
        </span>
        <span className="entree">
          <i className="carre vide" />
          <span className="nom entier">
            {unePersonne ? 'le reste de l’année' : 'deux lignes : l’année d’une personne'}
            {gaufre.semainesParCase > 1 &&
              ` · une case : ${String(gaufre.semainesParCase)} semaines`}
          </span>
        </span>
      </LegendeDesProcessus>
    </div>
  );
};

export const CoutCache = ({ d }: { readonly d: DiapositiveCoutCache }) => (
  <Cadre rubrique="Le constat" titre="Le coût caché" partie={undefined}>
    <div className="cout-cache">
      <div className="colonne">
        <p className="a-bloc">
          <span className="chiffre">{enHeures(d.tempsActuelParAn.enSecondes)}</span>
          <span className="legende-du-chiffre">
            par an, passées à la main sur {d.nombreDeProcessus} processus
          </span>
        </p>
        <p className="a-bloc" style={variables({ '--i': 1 })}>
          <span className="chiffre moyen">{enEuros(d.valeurActuelleParAn.enCentimes)}</span>
          <span className="legende-du-chiffre">
            de temps de travail chaque année, soit{' '}
            <span className="sans-coupure">{enEtp(d.equivalentsTempsPleinActuels)}</span>
          </span>
        </p>
      </div>
      <Gaufre d={d} />
    </div>
  </Cadre>
);

export const Tableau = ({
  d,
  partie,
  echelle,
}: {
  readonly d: DiapositiveTableauDesProcessus;
  readonly partie: Partie;
  readonly echelle: number;
}) => (
  <Cadre rubrique="Le constat" titre="Processus par processus" partie={partie}>
    <table
      className="tableau tableau-chiffre"
      style={variables({ '--n': Math.max(d.lignes.length, 2) })}
    >
      <thead>
        <tr>
          <th scope="col">Processus</th>
          <th scope="col" className="colonne-barre">
            Temps passé
          </th>
          <th scope="col">Aujourd’hui</th>
          <th scope="col">Coût actuel</th>
          <th scope="col">Gain par an</th>
        </tr>
      </thead>
      <tbody>
        {d.lignes.map((ligne, i) => (
          <tr key={ligne.numero}>
            <th scope="row">
              <NomDeProcessus numero={ligne.numero} nom={ligne.processus.nom} />
            </th>
            <td className="colonne-barre" aria-hidden="true">
              <span className="rail">
                <span
                  className={`a-barre ${classeDuProcessus(ligne.numero)}`}
                  style={{
                    ...variables({ '--i': i }),
                    width: `${String((100 * ligne.tempsActuelParAn.enSecondes) / echelle)}%`,
                  }}
                />
              </span>
            </td>
            <td>{enHeures(ligne.tempsActuelParAn.enSecondes)}</td>
            <td>{enEuros(ligne.valeurActuelleParAn.enCentimes)}</td>
            <td className="gain">
              {fourchette(
                ligne.valeurGagneeParAn.bas.enCentimes,
                ligne.valeurGagneeParAn.haut.enCentimes,
                enEuros,
              )}
            </td>
          </tr>
        ))}
      </tbody>
      {estLaDerniere(partie) && (
        <tfoot>
          <tr>
            <th scope="row">Total</th>
            <td className="colonne-barre" />
            <td>{enHeures(d.total.tempsActuelParAn.enSecondes)}</td>
            <td>{enEuros(d.total.valeurActuelleParAn.enCentimes)}</td>
            <td>
              {fourchette(
                d.total.valeurGagneeParAn.bas.enCentimes,
                d.total.valeurGagneeParAn.haut.enCentimes,
                enEuros,
              )}
            </td>
          </tr>
        </tfoot>
      )}
    </table>
  </Cadre>
);
