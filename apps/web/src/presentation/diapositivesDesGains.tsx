import type {
  DiapositiveGainsAttendus,
  DiapositiveOptions,
  DiapositiveRentabilite,
  RentabiliteDUneOption,
} from '@slideshow/domain';
import {
  enCoutParHeure,
  enEtp,
  enEuros,
  enEurosAuCentime,
  enHeures,
  fourchette,
} from '../entretien/affichage.js';
import {
  Cadre,
  estLaDerniere,
  NomDeProcessus,
  Numero,
  variables,
  type Partie,
} from './elementsDuDeck.js';
import { classeDuProcessus } from './themes.js';

const pourcent = (valeur: number, echelle: number) => `${String((100 * valeur) / echelle)}%`;

export const Gains = ({
  d,
  partie,
  echelle,
}: {
  readonly d: DiapositiveGainsAttendus;
  readonly partie: Partie;
  readonly echelle: number;
}) => (
  <Cadre rubrique="Les gains" titre="Gains attendus" partie={partie}>
    <p className="total-des-gains a-bloc">
      <span className="chiffre gain">
        {fourchette(
          d.total.valeurGagneeParAn.bas.enCentimes,
          d.total.valeurGagneeParAn.haut.enCentimes,
          enEuros,
        )}
      </span>
      <span className="legende-du-chiffre">
        par an, soit{' '}
        {fourchette(
          d.total.equivalentsTempsPleinLiberes.bas,
          d.total.equivalentsTempsPleinLiberes.haut,
          enEtp,
        )}{' '}
        libérés
      </span>
    </p>
    <ul
      className="lignes"
      aria-label="Gain par processus"
      style={variables({ '--n': Math.max(d.parProcessus.length, 2) })}
    >
      {d.parProcessus.map(({ numero, processus, valeurGagneeParAn: { bas, haut } }, i) => (
        <li key={numero} className="ligne">
          <NomDeProcessus numero={numero} nom={processus} />
          <span className="piste" aria-hidden="true">
            <span
              className={`a-barre optimiste ${classeDuProcessus(numero)}`}
              style={{ ...variables({ '--i': i }), width: pourcent(haut.enCentimes, echelle) }}
            />
            <span
              className={`a-barre ${classeDuProcessus(numero)}`}
              style={{ ...variables({ '--i': i }), width: pourcent(bas.enCentimes, echelle) }}
            />
          </span>
          <span className="valeur">{fourchette(bas.enCentimes, haut.enCentimes, enEuros)}</span>
        </li>
      ))}
    </ul>
    <p className="legende">
      <span className="entree">
        <i className="carre prudent" />
        <span className="nom">estimation prudente</span>
      </span>
      <span className="entree">
        <i className="carre optimiste" />
        <span className="nom">jusqu’à l’optimiste</span>
      </span>
    </p>
    {estLaDerniere(partie) && d.travailRattrape.length > 0 && (
      <p className="travail-rattrape">
        <strong>En plus, du travail rattrapé</strong> (hors gain), sur des tâches qui ne sont plus
        faites :{' '}
        {d.travailRattrape.map(
          ({ numero, processus, tempsNecessaireParAn, tempsRattrapeParAn: { bas, haut } }, i) => (
            <span key={numero} title={processus}>
              {i > 0 && ' · '}
              <Numero numero={numero} />
              {fourchette(bas.enSecondes, haut.enSecondes, enHeures)} par an sur{' '}
              {enHeures(tempsNecessaireParAn.enSecondes)}
            </span>
          ),
        )}
      </p>
    )}
  </Cadre>
);

const PAS_RONDS = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8];

/**
 * Un pas d'axe « rond » (1, 1,5, 2, 2,5… × 10ⁿ) qui découpe la valeur en `parts` graduations au
 * plus. Au-delà de 8 × 10ⁿ, la puissance suivante.
 */
export const pasRond = (maximum: number, parts: number): number => {
  const brut = Math.max(maximum, 1) / parts;
  const puissance = 10 ** Math.floor(Math.log10(brut));
  const facteur = brut / puissance;
  return (PAS_RONDS.find((rond) => rond >= facteur) ?? 10) * puissance;
};

/** Selon le nombre d'options comparées (trois au plus). */
const TITRES_DES_OPTIONS: Readonly<Record<number, string>> = {
  2: 'Deux façons de l’héberger',
  3: 'Trois façons de l’héberger',
};

/** Les options sur une même échelle de coût par heure rendue, puis ce que chacune comprend. */
export const Options = ({ d }: { readonly d: DiapositiveOptions }) => {
  const bornes = d.options.flatMap(({ coutParHeureRecuperee: { bas, haut } }) =>
    [bas, haut].flatMap((m) => (m === undefined ? [] : [m.enCentimes])),
  );
  const pas = pasRond(Math.max(0, ...bornes), 5);
  const maximum = pas * Math.ceil(Math.max(1, ...bornes) / pas);
  const graduations = Array.from({ length: maximum / pas + 1 }, (_, k) => k * pas);
  return (
    <Cadre
      rubrique="Les gains"
      titre={TITRES_DES_OPTIONS[d.options.length] ?? 'Comment l’héberger'}
      partie={undefined}
    >
      <p className="contexte">
        Ce que coûte <b>chaque heure rendue</b> à l’équipe sur 3 ans, pour{' '}
        {fourchette(d.tempsGagneParAn.bas.enSecondes, d.tempsGagneParAn.haut.enSecondes, enHeures)}{' '}
        gagnées par an
      </p>
      <ul className="lignes plages" aria-label="Coût par heure récupérée">
        {d.options.map(({ option, coutParHeureRecuperee }, i) => {
          const { bas, haut } = coutParHeureRecuperee;
          return (
            <li key={option.nom} className={`ligne option-${String(i + 1)}`}>
              <span className="nom-d-option">
                <i className="carre" />
                {option.nom}
              </span>
              <span className="piste" aria-hidden="true">
                {bas !== undefined && (
                  <span
                    className="a-barre plage"
                    style={{
                      ...variables({ '--i': i }),
                      left: pourcent(bas.enCentimes, maximum),
                      width: pourcent((haut?.enCentimes ?? maximum) - bas.enCentimes, maximum),
                    }}
                  />
                )}
              </span>
              <span className="valeur">{enCoutParHeure(coutParHeureRecuperee)}</span>
            </li>
          );
        })}
        <li className="ligne axe" aria-hidden="true">
          <span />
          <span className="graduations">
            {graduations.map((valeur) => (
              <span key={valeur} style={{ left: pourcent(valeur, maximum) }}>
                {enEurosAuCentime(valeur).replace(/,00/, '')}/h
              </span>
            ))}
          </span>
          <span />
        </li>
      </ul>
      <ul className="options-d-hebergement">
        {d.options.map(({ option, coutSurTroisAns }, i) => (
          <li
            key={option.nom}
            className={`a-bloc option-${String(i + 1)}`}
            style={variables({ '--i': i + 1 })}
          >
            <h3>
              <i className="carre" />
              {option.nom}
            </h3>
            <p className="sur-trois-ans">
              Sur 3 ans :{' '}
              <b>
                {fourchette(
                  coutSurTroisAns.bas.enCentimes,
                  coutSurTroisAns.haut.enCentimes,
                  enEuros,
                )}
              </b>
            </p>
            <ul className="inclus" aria-label={`Inclus : ${option.nom}`}>
              {option.inclus.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
            <ul className="limites" aria-label={`Limites : ${option.nom}`}>
              {option.limites.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </Cadre>
  );
};

const MOIS_EN_LETTRES = [
  'un',
  'deux',
  'trois',
  'quatre',
  'cinq',
  'six',
  'sept',
  'huit',
  'neuf',
  'dix',
  'onze',
  'douze',
];

/** « deux mois » en toutes lettres jusqu'à douze, en chiffres au-delà. */
export const enMois = (mois: number): string => `${MOIS_EN_LETTRES[mois - 1] ?? String(mois)} mois`;

/** Le remboursement tient dans la courbe (trois ans au plus) : c'est lui qui titre la diapositive. */
const remboursee = (d: DiapositiveRentabilite) => {
  const option = d.laPlusRapide;
  return option === undefined || option.remboursement.moisEntiers > d.horizonEnMois
    ? undefined
    : { option, mois: option.remboursement.moisEntiers, enMois: option.remboursement.enMois };
};

/** Un solde signé : « 8 600 € », « −400 € ». */
const enSolde = (centimes: number) => (centimes < 0 ? `−${enEuros(-centimes)}` : enEuros(centimes));

const L = 720;
const H = 400;
const MARGE_GAUCHE = 70;
const MARGE_DROITE = 150;
const MARGE_HAUTE = 16;
const MARGE_BASSE = 38;
const TIRETS = ['', '9 6', '2 6'];

const Courbes = ({ d }: { readonly d: DiapositiveRentabilite }) => {
  const h = d.horizonEnMois;
  const gain = (mois: number) => d.gainMensuel.enCentimes * mois;
  const cout = (o: RentabiliteDUneOption, mois: number) =>
    o.depart.enCentimes + o.fraisMensuels.haut.enCentimes * mois;
  const plusHaut = Math.max(gain(h), ...d.options.map((o) => cout(o, h)));
  const pas = pasRond(plusHaut, 4);
  const yMax = 4 * pas;
  const X = (mois: number) => MARGE_GAUCHE + (mois / h) * (L - MARGE_GAUCHE - MARGE_DROITE);
  const Y = (centimes: number) =>
    MARGE_HAUTE + (1 - centimes / yMax) * (H - MARGE_HAUTE - MARGE_BASSE);
  const enK = (centimes: number) =>
    pas >= 100_000
      ? `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(centimes / 100_000)} k€`
      : enEuros(centimes);
  const longueur = Math.ceil(Math.hypot(X(h) - X(0), Y(gain(h)) - Y(0)));
  const point = remboursee(d);
  return (
    <svg
      viewBox={`0 0 ${String(L)} ${String(H)}`}
      role="img"
      aria-label={`Gains cumulés et coût cumulé de chaque option sur ${String(h)} mois`}
    >
      {[0, 1, 2, 3, 4].map((k) => (
        <g key={k}>
          <line
            className="grille"
            x1={MARGE_GAUCHE}
            x2={L - MARGE_DROITE}
            y1={Y(k * pas)}
            y2={Y(k * pas)}
          />
          <text className="graduation" x={MARGE_GAUCHE - 10} y={Y(k * pas) + 5} textAnchor="end">
            {k === 0 ? '0' : enK(k * pas)}
          </text>
        </g>
      ))}
      {Array.from({ length: 7 }, (_, k) => (k * h) / 6).map((mois) => (
        <text key={mois} className="graduation" x={X(mois)} y={H - 10} textAnchor="middle">
          {mois === 0 ? 'départ' : `mois ${String(mois)}`}
        </text>
      ))}
      {d.options.map((o, i) => (
        <line
          key={o.nom}
          className={`cout option-${String(i + 1)}`}
          x1={X(0)}
          y1={Y(cout(o, 0))}
          x2={X(h)}
          y2={Y(cout(o, h))}
          strokeDasharray={TIRETS[i]}
        />
      ))}
      <line
        className="gains a-trace"
        style={variables({ '--longueur': longueur })}
        x1={X(0)}
        y1={Y(0)}
        x2={X(h)}
        y2={Y(gain(h))}
      />
      <text className="etiquette" x={X(h) + 10} y={Y(gain(h)) + 5}>
        gains cumulés
      </text>
      <text className="graduation" x={X(h) + 10} y={Y(gain(h)) + 24}>
        {enEuros(gain(h))}
      </text>
      {point !== undefined && (
        <g className="a-bloc" style={variables({ '--i': 6 })}>
          <circle className="rembourse" cx={X(point.enMois)} cy={Y(gain(point.enMois))} r={7} />
          <text
            className="etiquette"
            x={X(point.enMois) - 14}
            y={Y(gain(point.enMois)) - 18}
            textAnchor="end"
          >
            remboursé
          </text>
        </g>
      )}
    </svg>
  );
};

export const Rentabilite = ({ d }: { readonly d: DiapositiveRentabilite }) => {
  const rembourse = remboursee(d);
  const reference = rembourse?.option ?? d.options[0];
  return (
    <Cadre
      rubrique="Les gains"
      titre={
        rembourse === undefined
          ? 'Rentabilité sur trois ans'
          : `Remboursé en ${enMois(rembourse.mois)}`
      }
      partie={undefined}
    >
      <div className="rentabilite">
        <div className="colonne">
          {rembourse === undefined ? (
            <p className="a-bloc">
              <span className="chiffre moyen">Plus de 3 ans</span>
              <span className="legende-du-chiffre">
                avant que les gains prudents couvrent le coût d’une option
              </span>
            </p>
          ) : (
            <p className="a-bloc">
              <span className="chiffre moyen gain">{rembourse.mois} mois</span>
              <span className="legende-du-chiffre">
                pour que les gains couvrent l’option «&nbsp;{rembourse.option.nom}&nbsp;»
              </span>
            </p>
          )}
          {reference !== undefined && (
            <p className="a-bloc" style={variables({ '--i': 1 })}>
              <span className="chiffre moyen">{enSolde(reference.soldeLaPremiereAnnee)}</span>
              <span className="legende-du-chiffre">
                {reference.soldeLaPremiereAnnee < 0 ? 'de coût net' : 'de gain net'} la première
                année, en estimation prudente
                {rembourse === undefined ? ` («\u00a0${reference.nom}\u00a0»)` : ''}
              </span>
            </p>
          )}
          <p className="precision">
            Valeur du temps libéré, en estimation prudente, comptée dès la mise en service.
          </p>
        </div>
        <div className="graphe">
          <Courbes d={d} />
          <p className="legende">
            <span className="entree">
              <i className="carre gains" />
              <span className="nom">gains cumulés (prudents)</span>
            </span>
            {d.options.map((o, i) => (
              <span key={o.nom} className={`entree option-${String(i + 1)}`}>
                <i className="carre" />
                <span className="nom">
                  coût «&nbsp;{o.nom}&nbsp;» ({enEuros(o.depart.enCentimes)} au départ)
                </span>
              </span>
            ))}
          </p>
        </div>
      </div>
    </Cadre>
  );
};
