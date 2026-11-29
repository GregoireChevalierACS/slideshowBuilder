import type {
  CoutHoraire,
  DiapositiveFeuilleDeRoute,
  DiapositiveHypotheses,
  DiapositiveParOuCommencer,
  Frequence,
  HypothesesDeCalcul,
} from '@slideshow/domain';
import {
  enDecimal,
  enDureeCourte,
  enEntier,
  enEuros,
  enEurosAuCentime,
  fourchette,
} from '../entretien/affichage.js';
import { LIBELLES_DES_NIVEAUX, LIBELLES_DES_PERIODES } from '../entretien/libelles.js';
import { Cadre, NomDeProcessus, Numero, variables, type Partie } from './elementsDuDeck.js';
import { classeDuProcessus } from './themes.js';

const pourcent = (valeur: number, total: number) => `${String((100 * valeur) / total)}%`;

/** Chaque étape s'ajoute aux précédentes : la piste montre ce qui est déjà acquis, puis l'apport. */
export const FeuilleDeRoute = ({
  d,
  partie,
}: {
  readonly d: DiapositiveFeuilleDeRoute;
  readonly partie: Partie;
}) => {
  // Au moins un centime : un potentiel nul ne donne pas une barre infinie.
  const total = Math.max(1, d.potentielParAn.enCentimes);
  return (
    <Cadre rubrique="La suite" titre="Feuille de route" partie={partie}>
      <p className="contexte">
        Les gains rapides d’abord. Chaque étape s’ajoute aux précédentes (gains annuels cumulés,
        estimation optimiste).
      </p>
      <ol
        className="lignes"
        aria-label="Chantiers"
        style={variables({ '--n': Math.max(d.chantiers.length, 2) })}
      >
        {d.chantiers.map((c, i) => {
          const avant = c.cumulAvantParAn.enCentimes;
          const apport = c.valeurGagneeParAn.haut.enCentimes;
          return (
            <li key={c.numero} className="ligne">
              <NomDeProcessus numero={c.numero} nom={`Étape ${String(c.rang)} · ${c.nom}`}>
                <small>
                  {LIBELLES_DES_NIVEAUX[c.niveau]}
                  {c.abandonne ? ' · travail rattrapé' : ''} · +{enEuros(apport)} par an
                </small>
              </NomDeProcessus>
              <span className="piste" aria-hidden="true">
                {avant > 0 && <span className="acquis" style={{ width: pourcent(avant, total) }} />}
                <span
                  className={`a-barre ${classeDuProcessus(c.numero)}`}
                  style={{
                    ...variables({ '--i': i }),
                    left: pourcent(avant, total),
                    width: pourcent(apport, total),
                  }}
                />
              </span>
              <span className="valeur">{enEuros(avant + apport)}</span>
            </li>
          );
        })}
      </ol>
      <p className="legende">
        <span className="entree">
          <i className="carre acquis" />
          <span className="nom">déjà acquis par les étapes précédentes</span>
        </span>
      </p>
    </Cadre>
  );
};

/** La conclusion : le premier chantier, ce qu'il pèse, et les trois gestes pour le lancer. */
export const ParOuCommencer = ({ d }: { readonly d: DiapositiveParOuCommencer }) => {
  const { chantier } = d;
  return (
    <Cadre rubrique="La suite" titre="Par où commencer" partie={undefined}>
      <div className="par-ou-commencer">
        <p className={`grand a-bloc${chantier.nom.length > 40 ? ' long' : ''}`}>
          <Numero numero={chantier.numero} /> {chantier.nom} : jusqu’à{' '}
          <span className="gain">{enEuros(chantier.valeurGagneeParAn.haut.enCentimes)}</span> par
          an, {d.partDuPotentiel} % du potentiel.
        </p>
        <ol className="trois-etapes">
          <li className="a-bloc" style={variables({ '--i': 1 })}>
            <b>Valider les chiffres</b>
            Relire ensemble les hypothèses et les temps relevés.
          </li>
          <li className="a-bloc" style={variables({ '--i': 2 })}>
            <b>Mettre en service l’étape 1</b>
            {chantier.nom}, en {LIBELLES_DES_NIVEAUX[chantier.niveau]}.
          </li>
          <li className="a-bloc" style={variables({ '--i': 3 })}>
            <b>Mesurer, puis poursuivre</b>
            {d.nombreDeChantiers > 1
              ? 'Comparer les heures gagnées au bout d’un mois, avant l’étape 2.'
              : 'Comparer les heures gagnées au bout d’un mois.'}
          </li>
        </ol>
      </div>
    </Cadre>
  );
};

/** La fréquence telle que saisie : « 20 par jour travaillé », « 30 en saison, 5 hors saison… ». */
const enFrequence = ({ repartition }: Frequence): string =>
  repartition.kind === 'Reguliere'
    ? `${enDecimal(repartition.nombre)} ${LIBELLES_DES_PERIODES[repartition.periode]}`
    : `${enDecimal(repartition.enSaison)} en saison, ${enDecimal(repartition.horsSaison)} hors saison, ${LIBELLES_DES_PERIODES[repartition.periode]}`;

/** Le coût d'une heure, puis d'où il vient quand il est déduit d'un salaire. */
const CoutDUneHeure = ({
  cout,
  hypotheses,
}: {
  readonly cout: CoutHoraire;
  readonly hypotheses: HypothesesDeCalcul;
}) => {
  const parHeure = `${enEurosAuCentime(cout.centimesParHeure(hypotheses))}/h`;
  if (cout.kind === 'Direct') return <>{parHeure}</>;
  const coefficient = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2 }).format(
    cout.coefficientDeCharges / 100,
  );
  return (
    <>
      {parHeure}
      <small>
        {enEuros(cout.brutAnnuel.enCentimes)} brut × {coefficient} /{' '}
        {enEntier(hypotheses.heuresAnnuellesTempsPlein)} h
      </small>
    </>
  );
};

/** Tout ce qu'il faut pour refaire chaque calcul à la main. */
export const Hypotheses = ({
  d,
  partie,
}: {
  readonly d: DiapositiveHypotheses;
  readonly partie: Partie;
}) => {
  const { hypotheses } = d;
  return (
    <Cadre rubrique="Annexe" titre="Hypothèses de calcul" partie={partie}>
      <div className="calendrier">
        <p>
          <span className="chiffre petit">{enEntier(hypotheses.joursTravaillesParAn)} jours</span>
          <span className="legende-du-chiffre">travaillés par an</span>
        </p>
        <p>
          <span className="chiffre petit">{enEntier(hypotheses.heuresAnnuellesTempsPlein)} h</span>
          <span className="legende-du-chiffre">pour un temps plein</span>
        </p>
        {hypotheses.semainesDePointe > 0 && (
          <p>
            <span className="chiffre petit">{hypotheses.semainesDePointe} semaines</span>
            <span className="legende-du-chiffre">
              de pointe : {hypotheses.joursEnSaison} jours en saison, {hypotheses.joursHorsSaison}{' '}
              hors saison
            </span>
          </p>
        )}
      </div>
      <table className="tableau" style={variables({ '--n': Math.max(d.processus.length, 2) })}>
        <thead>
          <tr>
            <th scope="col">Processus</th>
            <th scope="col">Une fois</th>
            <th scope="col">Fréquence, par personne</th>
            <th scope="col">Personnes</th>
            <th scope="col">Taux retenus</th>
            <th scope="col">Coût d’une heure</th>
          </tr>
        </thead>
        <tbody>
          {d.processus.map(({ numero, processus }) => (
            <tr key={numero}>
              <th scope="row">
                <NomDeProcessus numero={numero} nom={processus.nom} />
              </th>
              <td>{enDureeCourte(processus.dureeUnitaire.enSecondes)}</td>
              <td>{enFrequence(processus.frequence)}</td>
              <td>{processus.effectif.personnes}</td>
              <td>{fourchette(processus.tauxBas.valeur, processus.tauxHaut.valeur, String)} %</td>
              <td className="cout-horaire">
                <CoutDUneHeure cout={processus.coutHoraire} hypotheses={hypotheses} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Cadre>
  );
};
