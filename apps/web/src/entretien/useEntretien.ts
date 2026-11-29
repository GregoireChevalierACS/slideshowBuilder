import { lireLaSaisie, type SaisieDeDiagnostic, type SaisieInvalide } from '@slideshow/application';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ClientDeLApi } from '../api/clientDeLApi.js';
import { messageDErreur } from '../api/messageDErreur.js';

export type Chargement =
  | { readonly etat: 'chargement' }
  | { readonly etat: 'pret' }
  | { readonly etat: 'erreur'; readonly message: string };

/** Chaque état est affiché : l'utilisateur sait toujours si sa saisie est en sécurité. */
export type EtatDeSauvegarde =
  | { readonly etat: 'enregistre'; readonly version: number }
  | { readonly etat: 'en-attente' }
  | { readonly etat: 'enregistrement' }
  /** Refusée par le domaine : rien n'est envoyé tant que le champ n'est pas corrigé. */
  | { readonly etat: 'a-completer'; readonly erreur: SaisieInvalide }
  /** Un autre onglet a enregistré entre-temps (409). */
  | { readonly etat: 'conflit'; readonly versionActuelle: number | undefined }
  | { readonly etat: 'echec'; readonly message: string };

/**
 * L'entretien en cours : la saisie locale, et sa sauvegarde automatique un court instant après la
 * dernière frappe. Les enregistrements sont sérialisés et partent toujours de la dernière version
 * connue du serveur (concurrence optimiste).
 */
export const useEntretien = (
  client: ClientDeLApi,
  id: string,
  { delai = 1_000 }: { readonly delai?: number } = {},
) => {
  const [chargement, setChargement] = useState<Chargement>({ etat: 'chargement' });
  const [saisie, setSaisie] = useState<SaisieDeDiagnostic>();
  const [sauvegarde, setSauvegarde] = useState<EtatDeSauvegarde>({
    etat: 'enregistre',
    version: 0,
  });

  const version = useRef(0);
  const derniere = useRef<SaisieDeDiagnostic>(undefined);
  const minuterie = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** La saisie valide dont l'enregistrement attend la fin de la minuterie. */
  const enAttente = useRef<SaisieDeDiagnostic>(undefined);
  /** Les enregistrements, un à la fois ; vaut `true` si la saisie affichée est enregistrée. */
  const file = useRef<Promise<boolean>>(Promise.resolve(true));

  const appliquer = useCallback(
    (charge: Awaited<ReturnType<ClientDeLApi['consulterUnDiagnostic']>>) => {
      if (!charge.ok) {
        setChargement({ etat: 'erreur', message: messageDErreur(charge.error) });
        return;
      }
      version.current = charge.value.version;
      derniere.current = charge.value.saisie;
      setSaisie(charge.value.saisie);
      setSauvegarde({ etat: 'enregistre', version: charge.value.version });
      setChargement({ etat: 'pret' });
    },
    [],
  );

  const recharger = useCallback(async () => {
    clearTimeout(minuterie.current);
    enAttente.current = undefined;
    const charge = await client.consulterUnDiagnostic(id);
    appliquer(charge);
    file.current = file.current.then(() => charge.ok);
  }, [appliquer, client, id]);

  useEffect(() => {
    let actif = true;
    void client.consulterUnDiagnostic(id).then((charge) => {
      // Un autre diagnostic a été ouvert pendant le chargement : cette réponse ne compte plus.
      if (actif) appliquer(charge);
    });
    return () => {
      actif = false;
    };
  }, [appliquer, client, id]);

  const enregistrer = useCallback(
    async (envoyee: SaisieDeDiagnostic): Promise<boolean> => {
      setSauvegarde({ etat: 'enregistrement' });
      // Tout sauf la date de l'entretien, qui ne se révise pas ; les options seulement s'il y en a.
      const { prospect, hypotheses, processus, options, theme } = envoyee;
      const revise = await client.reviserUnDiagnostic(id, version.current, {
        prospect,
        hypotheses,
        processus,
        ...(options === undefined ? {} : { options }),
        ...(theme === undefined ? {} : { theme }),
      });

      if (revise.ok) {
        version.current = revise.value.version;
        // Si l'utilisateur a continué à taper, un autre enregistrement est déjà planifié.
        if (derniere.current === envoyee) {
          setSauvegarde({ etat: 'enregistre', version: revise.value.version });
        }
        return true;
      }
      if (revise.error.kind === 'Probleme' && revise.error.probleme.status === 409) {
        setSauvegarde({ etat: 'conflit', versionActuelle: revise.error.probleme.versionActuelle });
      } else {
        setSauvegarde({ etat: 'echec', message: messageDErreur(revise.error) });
      }
      return false;
    },
    [client, id],
  );

  /**
   * Enregistre sans attendre la minuterie, puis rend `true` si la saisie affichée est enregistrée.
   * Appelée avant de quitter l'écran : la navigation par l'ancre ne déclenche pas `beforeunload`.
   */
  const toutEnregistrer = useCallback((): Promise<boolean> => {
    const aEnvoyer = enAttente.current;
    if (aEnvoyer !== undefined) {
      clearTimeout(minuterie.current);
      enAttente.current = undefined;
      file.current = file.current.then(() => enregistrer(aEnvoyer));
    }
    return file.current;
  }, [enregistrer]);

  // Quitter l'écran pendant la minuterie enregistre aussitôt la dernière frappe, au lieu de la perdre.
  useEffect(
    () => () => {
      void toutEnregistrer();
    },
    [toutEnregistrer],
  );

  const modifier = useCallback(
    (nouvelle: SaisieDeDiagnostic) => {
      derniere.current = nouvelle;
      setSaisie(nouvelle);
      clearTimeout(minuterie.current);
      enAttente.current = undefined;

      const lue = lireLaSaisie(nouvelle, 1);
      if (!lue.ok) {
        setSauvegarde({ etat: 'a-completer', erreur: lue.error });
        // Rien ne part tant que le champ n'est pas corrigé : la saisie affichée n'est pas enregistrée.
        file.current = file.current.then(() => false);
        return;
      }
      setSauvegarde({ etat: 'en-attente' });
      enAttente.current = nouvelle;
      // La minuterie repart à chaque frappe : seule la dernière saisie est envoyée.
      minuterie.current = setTimeout(() => {
        void toutEnregistrer();
      }, delai);
    },
    [delai, toutEnregistrer],
  );

  const nonEnregistre = sauvegarde.etat !== 'enregistre';
  useEffect(() => {
    if (!nonEnregistre) return;
    const retenir = (evenement: BeforeUnloadEvent) => {
      evenement.preventDefault();
    };
    window.addEventListener('beforeunload', retenir);
    return () => {
      window.removeEventListener('beforeunload', retenir);
    };
  }, [nonEnregistre]);

  return { chargement, saisie, sauvegarde, modifier, recharger, toutEnregistrer };
};
