import { lireLaSaisie, type SaisieDeDiagnostic, type SaisieInvalide } from '@slideshow/application';
import { construireDeck, TAILLE_MAXIMALE_DU_LOGO } from '@slideshow/domain';
import { useMemo, useState } from 'react';
import { DiapositiveAffichee } from '../presentation/Diapositive.js';
import { pagesDuDeck } from '../presentation/pages.js';
import { messageDuChamp } from './affichage.js';
import { Section } from './champs.js';
import { avecLeTheme } from './saisieDeTravail.js';

const COULEUR_PAR_DEFAUT = '#1f5fbf';

/**
 * Le base 64 grossit l'image d'un tiers : au-delà, l'URL de données dépasserait à coup sûr la
 * limite du domaine, qui reste seul juge en deçà.
 */
const OCTETS_MAXIMUM_DU_LOGO = Math.floor((TAILLE_MAXIMALE_DU_LOGO * 3) / 4);

const LOGO_TROP_LOURD: SaisieInvalide = {
  kind: 'SaisieInvalide',
  champ: 'theme.logo',
  erreur: { kind: 'LogoTropLourd' },
};

/** Le fichier en URL de données ; le domaine en vérifie ensuite le format et la taille. */
const enUrlDeDonnees = async (fichier: File): Promise<string> => {
  const octets = new Uint8Array(await fichier.arrayBuffer());
  let binaire = '';
  for (const octet of octets) binaire += String.fromCharCode(octet);
  return `data:${fichier.type};base64,${btoa(binaire)}`;
};

/** La couleur et le logo du prospect, avec un aperçu de la page de titre. */
export const FormulaireDuTheme = ({
  saisie,
  modifier,
  erreur,
}: {
  readonly saisie: SaisieDeDiagnostic;
  readonly modifier: (saisie: SaisieDeDiagnostic) => void;
  readonly erreur: SaisieInvalide | undefined;
}) => {
  const theme = saisie.theme ?? {};
  const changer = (changement: NonNullable<SaisieDeDiagnostic['theme']>) => {
    modifier(avecLeTheme(saisie, changement));
  };
  const sansCouleur = { ...(theme.logo === undefined ? {} : { logo: theme.logo }) };
  const sansLogo = { ...(theme.couleur === undefined ? {} : { couleur: theme.couleur }) };
  // Recalculé à chaque modification seulement, pas à chaque changement d'état de la sauvegarde.
  const { titre, lisible } = useMemo(() => {
    const lu = lireLaSaisie(saisie, 1);
    if (!lu.ok) return { titre: undefined, lisible: undefined };
    // La couleur réellement affichée, si le domaine a dû l'assombrir pour qu'elle reste lisible.
    const couleurLue = lu.value.theme.couleur;
    const affichee = couleurLue?.lisibleSurBlanc().hex;
    return {
      titre: pagesDuDeck(construireDeck(lu.value, { public: 'dirigeant', duree: 'courte' }))[0],
      lisible: affichee === couleurLue?.hex ? undefined : affichee,
    };
  }, [saisie]);
  // Un fichier bien trop lourd est refusé avant d'être lu et encodé en entier.
  const [tropLourd, setTropLourd] = useState(false);
  const erreurDeLogo = tropLourd
    ? messageDuChamp(LOGO_TROP_LOURD, 'theme.logo')
    : messageDuChamp(erreur, 'theme.logo');

  return (
    <form className="formulaire-du-theme" aria-label="Thème de la présentation">
      <Section titre="Thème de la présentation">
        <div className="champ">
          <label htmlFor="couleur-du-prospect">Couleur principale</label>
          <input
            id="couleur-du-prospect"
            type="color"
            value={theme.couleur ?? COULEUR_PAR_DEFAUT}
            onChange={(evenement) => {
              changer({ ...theme, couleur: evenement.target.value });
            }}
          />
          {lisible !== undefined && (
            <p className="aide">Assombrie en {lisible} pour rester lisible sur fond blanc.</p>
          )}
          {theme.couleur !== undefined && (
            <button
              type="button"
              className="petit"
              onClick={() => {
                changer(sansCouleur);
              }}
            >
              Sans couleur
            </button>
          )}
        </div>
        <div className="champ">
          <label htmlFor="logo-du-prospect">Logo (PNG, JPEG ou WebP)</label>
          <input
            id="logo-du-prospect"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            aria-invalid={erreurDeLogo !== undefined}
            onChange={(evenement) => {
              const [fichier] = evenement.target.files ?? [];
              evenement.target.value = '';
              setTropLourd(fichier !== undefined && fichier.size > OCTETS_MAXIMUM_DU_LOGO);
              if (fichier !== undefined && fichier.size <= OCTETS_MAXIMUM_DU_LOGO) {
                void enUrlDeDonnees(fichier).then((logo) => {
                  changer({ ...theme, logo });
                });
              }
            }}
          />
          {erreurDeLogo !== undefined && <p role="alert">{erreurDeLogo}</p>}
          {theme.logo !== undefined && (
            <button
              type="button"
              className="petit"
              onClick={() => {
                changer(sansLogo);
              }}
            >
              Retirer le logo
            </button>
          )}
        </div>
      </Section>
      {titre !== undefined && (
        <div className="apercu-du-titre" aria-label="Aperçu de la page de titre">
          <DiapositiveAffichee page={titre} />
        </div>
      )}
    </form>
  );
};
