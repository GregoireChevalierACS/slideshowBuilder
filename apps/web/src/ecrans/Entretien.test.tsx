import type { SaisieDeDiagnostic } from '@slideshow/application';
import { uneSaisieDeDiagnostic, uneSaisieDeProcessus } from '@slideshow/application/testing';
import { err, ok } from '@slideshow/domain';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { ClientDeLApi, ErreurDApi } from '../api/clientDeLApi.js';
import { FournisseurDeRaccourcis } from '../raccourcis/ContexteDesRaccourcis.js';
import { Entretien } from './Entretien.js';

/** Un faux serveur qui applique la même règle de version que le vrai (409 si périmée). */
const unFauxServeur = (initiale: SaisieDeDiagnostic = uneSaisieDeDiagnostic()) => {
  const etat = { version: 1, saisie: initiale };
  const conflit: ErreurDApi = {
    kind: 'Probleme',
    probleme: {
      type: '/problemes/version-perimee',
      title: 'Version périmée',
      status: 409,
      versionActuelle: 0,
    },
  };
  const client: ClientDeLApi = {
    listerLesDiagnostics: vi.fn(),
    ouvrirUnDiagnostic: vi.fn(),
    consulterUnDiagnostic: vi.fn(() => Promise.resolve(ok({ id: 'd', ...etat }))),
    importerDesDiagnostics: vi.fn(),
    reviserUnDiagnostic: vi.fn<ClientDeLApi['reviserUnDiagnostic']>(
      (_id, versionAttendue, modifications) => {
        if (versionAttendue !== etat.version) {
          return Promise.resolve(
            err({ ...conflit, probleme: { ...conflit.probleme, versionActuelle: etat.version } }),
          );
        }
        etat.version += 1;
        etat.saisie = { ...modifications, dateDEntretien: etat.saisie.dateDEntretien };
        return Promise.resolve(ok({ id: 'd', ...etat }));
      },
    ),
  };
  return { client, etat };
};

const afficher = async (client: ClientDeLApi) => {
  render(
    <FournisseurDeRaccourcis stockage={undefined}>
      <Entretien client={client} id="d" delai={0} />
    </FournisseurDeRaccourcis>,
  );
  await screen.findByRole('heading', { name: 'Négoce Durand' });
};

const enDirect = () => within(screen.getByRole('complementary', { name: 'En direct' }));
const lisible = (texte: string | null) => (texte ?? '').replace(/\s/g, ' ');
const enregistre = async (version: number) => {
  await waitFor(() => {
    expect(screen.getByRole('status')).toHaveTextContent(`Enregistré · version ${String(version)}`);
  });
};

describe('Entretien', () => {
  it('montre les processus, le formulaire du premier et ses chiffres en direct', async () => {
    await afficher(unFauxServeur().client);

    expect(
      screen.getByRole('button', { name: 'Saisie des factures fournisseurs' }),
    ).toHaveAttribute('aria-current', 'true');
    expect(screen.getByLabelText('Nom du processus')).toHaveValue(
      'Saisie des factures fournisseurs',
    );
    expect(screen.getByLabelText('Durée d’une exécution')).toHaveValue('4');
    // 4 min × 20 × 228 jours × 2 personnes = 608 h, à 35 €/h
    const panneau = lisible(screen.getByRole('complementary', { name: 'En direct' }).textContent);
    expect(panneau).toContain('608 h/an, soit 21 280 €');
    expect(panneau).toContain('Niveau : automatisation assistée');
    expect(enDirect().getByText(/Extraction de documents/)).toHaveTextContent('IA');
    expect(screen.getByRole('status')).toHaveTextContent('Enregistré · version 1');
  });

  it('propose d’exporter ce diagnostic dans un fichier', async () => {
    await afficher(unFauxServeur().client);

    const lien = screen.getByRole('link', { name: 'Exporter' });
    expect(lien).toHaveAttribute('href', '/api/diagnostics/d/export');
    expect(lien).toHaveAttribute('download');
  });

  describe('Présenter', () => {
    const PRESENTATION = '#/diagnostics/d/presentation?public=dirigeant&duree=complete&theme=atlas';
    const presenter = () => screen.getByRole('link', { name: 'Présenter ▸' });
    const afficherSansMinuterie = async (client: ClientDeLApi) => {
      render(
        <FournisseurDeRaccourcis stockage={undefined}>
          <Entretien client={client} id="d" delai={60_000} />
        </FournisseurDeRaccourcis>,
      );
      await screen.findByRole('heading', { name: 'Négoce Durand' });
    };

    it('enregistre la dernière frappe avant d’ouvrir la présentation', async () => {
      window.location.hash = '';
      const { client, etat } = unFauxServeur();
      await afficherSansMinuterie(client);
      expect(presenter()).toHaveAttribute('href', PRESENTATION);

      await userEvent.clear(screen.getByLabelText('Nom du processus'));
      await userEvent.type(screen.getByLabelText('Nom du processus'), 'Relances');
      await userEvent.click(presenter());

      await waitFor(() => {
        expect(window.location.hash).toBe(PRESENTATION);
      });
      expect(etat.saisie.processus[0]?.nom).toBe('Relances');
    });

    it('reste sur l’entretien si la dernière frappe ne peut pas être enregistrée', async () => {
      window.location.hash = '';
      const { client } = unFauxServeur();
      vi.mocked(client.reviserUnDiagnostic).mockResolvedValue(err({ kind: 'Injoignable' }));
      await afficherSansMinuterie(client);

      await userEvent.type(screen.getByLabelText('Nom du processus'), '!');
      await userEvent.click(presenter());

      expect(await screen.findByRole('alert')).toHaveTextContent(/Non enregistré.*ne répond pas/);
      expect(window.location.hash).toBe('');
    });

    it('laisse le navigateur ouvrir la présentation dans un autre onglet', async () => {
      const { client } = unFauxServeur();
      await afficherSansMinuterie(client);

      // `fireEvent` rend `false` si l'action par défaut du navigateur a été empêchée.
      expect(fireEvent.click(presenter(), { ctrlKey: true })).toBe(true);
      expect(fireEvent.click(presenter(), { metaKey: true })).toBe(true);
      expect(fireEvent.click(presenter(), { shiftKey: true })).toBe(true);
      expect(client.reviserUnDiagnostic).not.toHaveBeenCalled();
    });
  });

  it('crée un processus au clavier à partir d’un modèle, puis l’enregistre', async () => {
    const { client, etat } = unFauxServeur();
    await afficher(client);

    await userEvent.keyboard('{Alt>}n{/Alt}');
    const modele = screen.getByLabelText('Partir d’un modèle');
    expect(modele).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Nouveau processus' })).toHaveAttribute(
      'aria-current',
      'true',
    );
    expect(enDirect().getByText(/À compléter : Nom de l’outil à renseigner/)).toBeInTheDocument();

    await userEvent.selectOptions(modele, 'Relances des impayés');
    expect(screen.getByLabelText('Nom du processus')).toHaveValue('Relances des impayés');
    // Outils déjà cités : la catégorie et l'accès sont repris.
    await userEvent.type(screen.getByLabelText('Outil source'), 'Pennylane');
    await userEvent.type(screen.getByLabelText('Outil cible'), 'Outlook');
    expect(screen.getByLabelText('Accès (outil cible)')).toHaveValue('email');

    expect(lisible(screen.getByRole('complementary', { name: 'En direct' }).textContent)).toContain(
      '114 h/an',
    );
    await enregistre(etat.version);
    expect(etat.saisie.processus.map((p) => p.nom)).toStrictEqual([
      'Saisie des factures fournisseurs',
      'Relances des impayés',
    ]);
  });

  it('reprend d’un clic un outil déjà cité, avec sa catégorie et son accès', async () => {
    await afficher(unFauxServeur().client);
    await userEvent.keyboard('{Alt>}n{/Alt}');
    const cites = within(
      screen.getByRole('toolbar', { name: 'Reprendre un outil déjà cité (outil source)' }),
    );
    expect(cites.getAllByRole('button').map((b) => b.textContent)).toStrictEqual([
      'Outlook',
      'Pennylane',
    ]);

    await userEvent.click(cites.getByRole('button', { name: 'Pennylane' }));

    expect(screen.getByLabelText('Outil source')).toHaveValue('Pennylane');
    expect(screen.getByLabelText('Catégorie (outil source)')).toHaveValue('comptabilite');
    expect(screen.getByLabelText('Accès (outil source)')).toHaveValue('api');
    expect(cites.getByRole('button', { name: 'Pennylane' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(cites.getByRole('button', { name: 'Outlook' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('parcourt les outils déjà cités aux flèches, en un seul arrêt de tabulation', async () => {
    await afficher(unFauxServeur().client);
    await userEvent.keyboard('{Alt>}n{/Alt}');
    const barre = screen.getByRole('toolbar', {
      name: 'Reprendre un outil déjà cité (outil cible)',
    });
    const outlook = within(barre).getByRole('button', { name: 'Outlook' });
    const pennylane = within(barre).getByRole('button', { name: 'Pennylane' });
    expect(outlook).toHaveAttribute('tabindex', '0');
    expect(pennylane).toHaveAttribute('tabindex', '-1');

    outlook.focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(pennylane).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}{Home}');
    expect(outlook).toHaveFocus();
    await userEvent.keyboard('{ArrowLeft}{End}');
    expect(pennylane).toHaveFocus();
    expect(pennylane).toHaveAttribute('tabindex', '0');
    await userEvent.keyboard('a{Enter}');

    expect(screen.getByLabelText('Outil cible')).toHaveValue('Pennylane');
  });

  it('ne propose aucun outil tant qu’aucun n’a été cité ailleurs', async () => {
    await afficher(unFauxServeur(uneSaisieDeDiagnostic({ processus: [] })).client);

    await userEvent.keyboard('{Alt>}n{/Alt}');
    await userEvent.type(screen.getByLabelText('Outil source'), 'Sellsy');

    expect(screen.queryByRole('toolbar', { name: /outil source/ })).not.toBeInTheDocument();
    expect(
      within(
        screen.getByRole('toolbar', { name: 'Reprendre un outil déjà cité (outil cible)' }),
      ).getByRole('button', { name: 'Sellsy' }),
    ).toBeInTheDocument();
  });

  it('passe d’un processus à l’autre au clavier', async () => {
    await afficher(
      unFauxServeur(
        uneSaisieDeDiagnostic({
          processus: [
            uneSaisieDeProcessus({ nom: 'Premier' }),
            uneSaisieDeProcessus({ nom: 'Second' }),
          ],
        }),
      ).client,
    );

    await userEvent.keyboard('{Alt>}{ArrowUp}{/Alt}');
    expect(screen.getByLabelText('Nom du processus')).toHaveValue('Premier');
    await userEvent.keyboard('{Alt>}{ArrowDown}{/Alt}');
    expect(screen.getByLabelText('Nom du processus')).toHaveValue('Second');
    await userEvent.keyboard('{Alt>}{ArrowDown}{/Alt}');
    expect(screen.getByLabelText('Nom du processus')).toHaveValue('Second');
    await userEvent.keyboard('{Alt>}{ArrowUp}{/Alt}');
    expect(screen.getByLabelText('Nom du processus')).toHaveValue('Premier');
    await userEvent.click(screen.getByRole('button', { name: 'Second' }));
    await userEvent.click(screen.getByRole('button', { name: 'Premier' }));
    expect(screen.getByLabelText('Nom du processus')).toHaveValue('Premier');
  });

  it('ne fait rien d’Alt+↑ quand les hypothèses sont affichées', async () => {
    await afficher(unFauxServeur().client);

    await userEvent.click(screen.getByRole('button', { name: 'Hypothèses de calcul' }));
    await userEvent.keyboard('{Alt>}{ArrowUp}{/Alt}{Alt>}{ArrowDown}{/Alt}');

    expect(screen.getByLabelText('Jours travaillés par an')).toBeInTheDocument();
  });

  it('ignore Alt+N tant que le diagnostic n’est pas chargé', async () => {
    const client: ClientDeLApi = {
      ...unFauxServeur().client,
      consulterUnDiagnostic: vi.fn(() => new Promise<never>(() => undefined)),
    };
    render(
      <FournisseurDeRaccourcis stockage={undefined}>
        <Entretien client={client} id="d" />
      </FournisseurDeRaccourcis>,
    );

    await userEvent.keyboard('{Alt>}n{/Alt}');

    expect(client.reviserUnDiagnostic).not.toHaveBeenCalled();
  });

  it('ne soumet rien quand on valide un champ avec Entrée', async () => {
    const { client } = unFauxServeur();
    await afficher(client);

    await userEvent.type(screen.getByLabelText('Nom du processus'), '{Enter}');
    await userEvent.click(screen.getByRole('button', { name: 'Hypothèses de calcul' }));
    await userEvent.type(screen.getByLabelText('Jours travaillés par an'), '{Enter}');

    expect(screen.getByLabelText('Jours travaillés par an')).toBeInTheDocument();
    expect(client.reviserUnDiagnostic).not.toHaveBeenCalled();
  });

  it('passe à la section suivante avec Ctrl+Entrée', async () => {
    await afficher(unFauxServeur().client);

    await userEvent.click(screen.getByLabelText('Nom du processus'));
    await userEvent.keyboard('{Control>}{Enter}{/Control}');

    expect(screen.getByLabelText('Durée d’une exécution')).toHaveFocus();
  });

  it('signale sous le champ une valeur refusée, sans rien envoyer', async () => {
    const { client } = unFauxServeur();
    await afficher(client);

    await userEvent.clear(screen.getByLabelText('Personnes concernées'));
    await userEvent.type(screen.getByLabelText('Personnes concernées'), '0');

    expect(screen.getByLabelText('Personnes concernées')).toHaveAccessibleDescription(
      'Au moins une personne.',
    );
    expect(screen.getByRole('status')).toHaveTextContent('Non enregistré : Au moins une personne.');
    expect(client.reviserUnDiagnostic).not.toHaveBeenCalled();
  });

  it('modifie la durée, la fréquence et le profil, et suit la suggestion de taux', async () => {
    const { client, etat } = unFauxServeur();
    await afficher(client);

    await userEvent.clear(screen.getByLabelText('Durée d’une exécution'));
    await userEvent.type(screen.getByLabelText('Durée d’une exécution'), '3');
    await userEvent.clear(screen.getByLabelText('Nombre de fois, par personne'));
    await userEvent.type(screen.getByLabelText('Nombre de fois, par personne'), '10');
    await userEvent.selectOptions(screen.getByLabelText('Période'), 'par semaine');
    await userEvent.selectOptions(screen.getByLabelText('Données'), 'Structurées');
    await userEvent.selectOptions(screen.getByLabelText('Décision humaine'), 'Aucune');
    await userEvent.selectOptions(
      screen.getByLabelText('Nature de la tâche'),
      'Transfert entre outils',
    );
    await userEvent.selectOptions(screen.getByLabelText('Catégorie (outil source)'), 'Tableur');
    await userEvent.selectOptions(screen.getByLabelText('Accès (outil source)'), 'API');

    // Profil devenu entièrement automatisable : les taux suivent la suggestion (70 à 90 %).
    expect(screen.getByLabelText('Taux bas (prudent)')).toHaveValue('70');
    expect(screen.getByLabelText('Taux haut (optimiste)')).toHaveValue('90');
    await waitFor(() => {
      expect(etat.saisie.processus[0]).toMatchObject({
        dureeUnitaireEnSecondes: 180,
        frequence: { nombre: 10, periode: 'semaine' },
        profil: { nature: 'transfert', source: { categorie: 'tableur', acces: 'api' } },
      });
    });
  });

  it('garde des taux ajustés à la main, et réapplique la suggestion sur demande', async () => {
    await afficher(unFauxServeur().client);

    await userEvent.clear(screen.getByLabelText('Taux bas (prudent)'));
    await userEvent.type(screen.getByLabelText('Taux bas (prudent)'), '50');
    await userEvent.clear(screen.getByLabelText('Taux haut (optimiste)'));
    await userEvent.type(screen.getByLabelText('Taux haut (optimiste)'), '60');
    expect(screen.getByText(/Suggéré : automatisation assistée, 40 à 70 %/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Appliquer la suggestion' }));

    expect(screen.getByLabelText('Taux bas (prudent)')).toHaveValue('40');
    expect(
      screen.queryByRole('button', { name: 'Appliquer la suggestion' }),
    ).not.toBeInTheDocument();
  });

  it('déduit le coût horaire du salaire brut, puis revient à un coût saisi', async () => {
    const { client, etat } = unFauxServeur();
    await afficher(client);

    await userEvent.selectOptions(screen.getByLabelText('Coût horaire'), 'Déduit du salaire brut');
    await userEvent.clear(screen.getByLabelText('Salaire brut annuel'));
    await userEvent.type(screen.getByLabelText('Salaire brut annuel'), '45000');
    await userEvent.clear(screen.getByLabelText('Coefficient de charges'));
    await userEvent.type(screen.getByLabelText('Coefficient de charges'), '1,5');
    await waitFor(() => {
      expect(etat.saisie.processus[0]?.coutHoraire).toStrictEqual({
        kind: 'DepuisSalaireBrutAnnuel',
        brutAnnuelEnCentimes: 4_500_000,
        coefficientDeCharges: 150,
      });
    });

    await userEvent.selectOptions(screen.getByLabelText('Coût horaire'), 'Saisi directement');
    await userEvent.clear(screen.getByLabelText('Coût chargé d’une heure'));
    await userEvent.type(screen.getByLabelText('Coût chargé d’une heure'), '42,5');
    await waitFor(() => {
      expect(etat.saisie.processus[0]?.coutHoraire).toStrictEqual({
        kind: 'Direct',
        centimesParHeure: 4_250,
      });
    });
  });

  it('supprime un processus après confirmation', async () => {
    await afficher(unFauxServeur().client);

    await userEvent.click(screen.getByRole('button', { name: 'Supprimer ce processus' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirmer la suppression' }));

    expect(screen.getByText(/Aucun processus pour l’instant/)).toBeInTheDocument();
    expect(screen.queryByRole('section', { name: 'Tout le diagnostic' })).not.toBeInTheDocument();
  });

  it('saisit une activité saisonnière : deux fréquences et des semaines de pointe', async () => {
    const { client, etat } = unFauxServeur();
    await afficher(client);

    await userEvent.click(screen.getByLabelText('Activité saisonnière'));
    // Sans semaine de pointe, la valeur en saison n'a pas encore d'effet : l'interface le dit.
    expect(screen.getByText(/seule la valeur hors saison compte/)).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText('Nombre de fois en saison, par personne'));
    await userEvent.type(screen.getByLabelText('Nombre de fois en saison, par personne'), '30');
    await userEvent.clear(screen.getByLabelText('Nombre de fois hors saison, par personne'));
    await userEvent.type(screen.getByLabelText('Nombre de fois hors saison, par personne'), '8,5');
    await userEvent.selectOptions(screen.getByLabelText('Période'), 'par semaine');
    await waitFor(() => {
      expect(etat.saisie.processus[0]?.frequence).toStrictEqual({
        enSaison: 30,
        horsSaison: 8.5,
        periode: 'semaine',
      });
    });

    await userEvent.click(screen.getByRole('button', { name: 'Hypothèses de calcul' }));
    await userEvent.clear(screen.getByLabelText('Semaines de pointe'));
    await userEvent.type(screen.getByLabelText('Semaines de pointe'), '13');
    await waitFor(() => {
      expect(etat.saisie.hypotheses.semainesDePointe).toBe(13);
    });
  });

  it('revient à une fréquence régulière avec la valeur hors saison', async () => {
    const { client, etat } = unFauxServeur();
    await afficher(client);

    await userEvent.click(screen.getByLabelText('Activité saisonnière'));
    await userEvent.clear(screen.getByLabelText('Nombre de fois hors saison, par personne'));
    await userEvent.type(screen.getByLabelText('Nombre de fois hors saison, par personne'), '12');
    await userEvent.click(screen.getByLabelText('Activité saisonnière'));

    expect(screen.getByLabelText('Nombre de fois, par personne')).toHaveValue('12');
    await waitFor(() => {
      expect(etat.saisie.processus[0]?.frequence).toStrictEqual({ nombre: 12, periode: 'jour' });
    });
  });

  it('signale une fréquence trop précise sous le champ', async () => {
    await afficher(unFauxServeur().client);

    await userEvent.clear(screen.getByLabelText('Nombre de fois, par personne'));
    await userEvent.type(screen.getByLabelText('Nombre de fois, par personne'), '1,25');

    expect(await screen.findByText('Une décimale au plus, par exemple 1,5.')).toBeInTheDocument();
  });

  it('retire les semaines de pointe ramenées à 0, et signale un nombre impossible', async () => {
    const { client, etat } = unFauxServeur(
      uneSaisieDeDiagnostic({
        hypotheses: {
          joursTravaillesParAn: 228,
          heuresAnnuellesTempsPlein: 1_607,
          semainesDePointe: 13,
        },
      }),
    );
    await afficher(client);
    // Avec des semaines de pointe, la valeur en saison compte : pas d'avertissement.
    await userEvent.click(screen.getByLabelText('Activité saisonnière'));
    expect(screen.queryByText(/seule la valeur hors saison compte/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Hypothèses de calcul' }));

    await userEvent.clear(screen.getByLabelText('Semaines de pointe'));
    await userEvent.type(screen.getByLabelText('Semaines de pointe'), '60');
    const formulaire = within(screen.getByRole('form', { name: 'Hypothèses de calcul' }));
    expect(
      await formulaire.findByText(/sans dépasser les semaines travaillées/),
    ).toBeInTheDocument();
    // L'erreur est sous le champ des semaines, pas sous celui des heures.
    expect(formulaire.getByLabelText('Semaines de pointe')).toHaveAttribute('aria-invalid', 'true');
    expect(formulaire.getByLabelText('Heures annuelles d’un temps plein')).toHaveAttribute(
      'aria-invalid',
      'false',
    );

    await userEvent.clear(screen.getByLabelText('Semaines de pointe'));
    await userEvent.type(screen.getByLabelText('Semaines de pointe'), '0');
    await waitFor(() => {
      expect(etat.saisie.hypotheses).toStrictEqual({
        joursTravaillesParAn: 228,
        heuresAnnuellesTempsPlein: 1_607,
      });
    });
  });

  it('marque une tâche qui n’est plus faite : chiffrée à part, hors gain', async () => {
    const { client, etat } = unFauxServeur();
    await afficher(client);

    await userEvent.click(screen.getByLabelText('N’est plus faite aujourd’hui'));

    // 608 h nécessaires par an, dont 70 à 90 % rattrapées : 425,6 h à 547,2 h.
    const panneau = lisible(screen.getByRole('complementary', { name: 'En direct' }).textContent);
    expect(panneau).toContain('N’est plus faite aujourd’hui : il y faudrait 608 h/an');
    expect(panneau).toContain('rattrape 426 h à 547 h, hors gain');
    expect(panneau).toContain('En plus, du travail rattrapé : 426 h à 547 h par an.');
    await waitFor(() => {
      expect(etat.saisie.processus[0]?.abandonne).toBe(true);
    });

    await userEvent.click(screen.getByLabelText('N’est plus faite aujourd’hui'));
    await waitFor(() => {
      expect(etat.saisie.processus[0]).not.toHaveProperty('abandonne');
    });
  });

  it('donne à la page de titre la couleur et le logo du prospect', async () => {
    const { client, etat } = unFauxServeur();
    await afficher(client);
    await userEvent.click(screen.getByRole('button', { name: 'Thème de la présentation' }));
    const formulaire = within(screen.getByRole('form', { name: 'Thème de la présentation' }));

    // Un jaune vif, illisible sur fond blanc : la page de titre l'affiche assombri.
    fireEvent.change(formulaire.getByLabelText('Couleur principale'), {
      target: { value: '#ffd400' },
    });
    expect(
      formulaire.getByText('Assombrie en #8c7500 pour rester lisible sur fond blanc.'),
    ).toBeInTheDocument();
    // Un bleu déjà lisible est gardé tel quel.
    fireEvent.change(formulaire.getByLabelText('Couleur principale'), {
      target: { value: '#1f5fbf' },
    });
    expect(formulaire.queryByText(/Assombrie en/)).not.toBeInTheDocument();
    fireEvent.change(formulaire.getByLabelText('Couleur principale'), {
      target: { value: '#ffd400' },
    });
    await userEvent.upload(
      formulaire.getByLabelText('Logo (PNG, JPEG ou WebP)'),
      new File([new Uint8Array([1, 2, 3])], 'logo.png', { type: 'image/png' }),
    );

    expect(await formulaire.findByRole('img', { name: 'Logo de Négoce Durand' })).toHaveAttribute(
      'src',
      'data:image/png;base64,AQID',
    );
    await waitFor(() => {
      expect(etat.saisie.theme).toStrictEqual({
        couleur: '#ffd400',
        logo: 'data:image/png;base64,AQID',
      });
    });

    await userEvent.click(formulaire.getByRole('button', { name: 'Sans couleur' }));
    await userEvent.click(formulaire.getByRole('button', { name: 'Retirer le logo' }));
    await waitFor(() => {
      expect(etat.saisie).not.toHaveProperty('theme');
    });
  });

  it('refuse un logo dans un autre format, et ignore une sélection annulée', async () => {
    await afficher(unFauxServeur().client);
    await userEvent.click(screen.getByRole('button', { name: 'Thème de la présentation' }));
    const formulaire = within(screen.getByRole('form', { name: 'Thème de la présentation' }));
    const champ = formulaire.getByLabelText('Logo (PNG, JPEG ou WebP)');

    fireEvent.change(champ, { target: { files: null } });
    // Le navigateur filtre par type ; un fichier glissé ou renommé peut quand même passer.
    fireEvent.change(champ, {
      target: { files: [new File(['<svg/>'], 'logo.svg', { type: 'image/svg+xml' })] },
    });

    expect(await formulaire.findByRole('alert')).toHaveTextContent('Une image PNG, JPEG ou WebP.');
    // Pas d'aperçu tant que la saisie est refusée.
    expect(formulaire.queryByRole('img')).not.toBeInTheDocument();
  });

  it('refuse un logo bien trop lourd sans le lire, puis en accepte un autre', async () => {
    const { client, etat } = unFauxServeur();
    await afficher(client);
    await userEvent.click(screen.getByRole('button', { name: 'Thème de la présentation' }));
    const formulaire = within(screen.getByRole('form', { name: 'Thème de la présentation' }));
    const champ = formulaire.getByLabelText('Logo (PNG, JPEG ou WebP)');
    const lourd = new File([new Uint8Array(1)], 'logo.png', { type: 'image/png' });
    Object.defineProperty(lourd, 'size', { value: 10 * 1024 * 1024 });
    const lire = vi.spyOn(lourd, 'arrayBuffer');

    fireEvent.change(champ, { target: { files: [lourd] } });

    expect(await formulaire.findByRole('alert')).toHaveTextContent('Logo trop lourd');
    expect(lire).not.toHaveBeenCalled();

    fireEvent.change(champ, {
      target: { files: [new File([new Uint8Array([1, 2, 3])], 'logo.png', { type: 'image/png' })] },
    });
    await waitFor(() => {
      expect(etat.saisie.theme).toMatchObject({ logo: 'data:image/png;base64,AQID' });
    });
    expect(formulaire.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('compare des options d’hébergement, chiffrées en direct', async () => {
    const { client, etat } = unFauxServeur();
    await afficher(client);

    await userEvent.click(screen.getByRole('button', { name: 'Options d’hébergement' }));
    const formulaire = within(screen.getByRole('form', { name: 'Options d’hébergement' }));
    await userEvent.selectOptions(formulaire.getByLabelText('Ajouter une option'), 'Au bureau');
    const montant = async (libelle: string, euros: string) => {
      await userEvent.clear(formulaire.getByLabelText(libelle));
      await userEvent.type(formulaire.getByLabelText(libelle), euros);
    };
    await montant('Mise en place', '2000');
    await montant('Matériel', '800');
    await montant('Frais mensuels hauts', '50');
    await montant('Frais mensuels bas', '30');

    // 608 h/an à 70-90 % : 3 880 € / 1 641,6 h = 2,36 €/h à 4 600 € / 1 276,8 h = 3,60 €/h.
    expect(formulaire.getByText(/Sur 3 ans/)).toHaveTextContent(
      '3 880 € à 4 600 € · par heure récupérée : 2,36 €/h à 3,60 €/h',
    );
    await waitFor(() => {
      expect(etat.saisie.options?.[0]).toMatchObject({
        nom: 'Au bureau',
        miseEnPlaceEnCentimes: 200_000,
        materielEnCentimes: 80_000,
        fraisMensuelsBasEnCentimes: 3_000,
        fraisMensuelsHautEnCentimes: 5_000,
      });
    });
  });

  it('nomme, complète et retire une option, et signale deux options du même nom', async () => {
    const { client, etat } = unFauxServeur();
    await afficher(client);
    await userEvent.click(screen.getByRole('button', { name: 'Options d’hébergement' }));
    const formulaire = within(screen.getByRole('form', { name: 'Options d’hébergement' }));

    await userEvent.selectOptions(formulaire.getByLabelText('Ajouter une option'), 'Dans le cloud');
    await userEvent.selectOptions(
      formulaire.getByLabelText('Ajouter une option'),
      'Offre type agence',
    );
    await userEvent.type(
      formulaire.getAllByLabelText('Ce qui est inclus (un point par ligne)')[0] ?? document.body,
      '{Enter}Sauvegardes',
    );
    await userEvent.type(
      formulaire.getAllByLabelText('Limites (un point par ligne)')[0] ?? document.body,
      '{Enter}Engagement d’un an',
    );
    await waitFor(() => {
      expect(etat.saisie.options?.[0]?.inclus.at(-1)).toBe('Sauvegardes');
      expect(etat.saisie.options?.[0]?.limites.at(-1)).toBe('Engagement d’un an');
    });

    // Un nom vidé : la section reprend son numéro, et le domaine signale le nom manquant.
    const nom = formulaire.getAllByLabelText('Nom de l’option')[1] ?? document.body;
    await userEvent.clear(nom);
    expect(formulaire.getByRole('group', { name: 'Option 2' })).toBeInTheDocument();
    expect(await formulaire.findByText('Nom de l’option à renseigner.')).toBeInTheDocument();
    // Un nom déjà pris : l'erreur porte sur l'ensemble des options.
    await userEvent.type(nom, 'dans le cloud');
    expect(await formulaire.findByRole('alert')).toHaveTextContent(
      'Une autre option porte déjà ce nom.',
    );

    await userEvent.click(
      formulaire.getAllByRole('button', { name: 'Retirer cette option' })[1] ?? document.body,
    );
    await userEvent.click(formulaire.getByRole('button', { name: 'Retirer cette option' }));
    await waitFor(() => {
      expect(etat.saisie.options).toBeUndefined();
    });
  });

  it('ne propose plus d’option au-delà de trois', async () => {
    const option = {
      nom: 'A',
      miseEnPlaceEnCentimes: 0,
      materielEnCentimes: 0,
      fraisMensuelsBasEnCentimes: 0,
      fraisMensuelsHautEnCentimes: 0,
      inclus: [],
      limites: [],
    };
    await afficher(
      unFauxServeur(
        uneSaisieDeDiagnostic({
          options: ['A', 'B', 'C'].map((nom) => ({ ...option, nom })),
        }),
      ).client,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Options d’hébergement' }));

    expect(screen.queryByLabelText('Ajouter une option')).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Retirer cette option' })).toHaveLength(3);
  });

  it('modifie les hypothèses de calcul', async () => {
    const { client, etat } = unFauxServeur();
    await afficher(client);

    await userEvent.click(screen.getByRole('button', { name: 'Hypothèses de calcul' }));
    await userEvent.clear(screen.getByLabelText('Jours travaillés par an'));
    await userEvent.type(screen.getByLabelText('Jours travaillés par an'), '218');
    await userEvent.clear(screen.getByLabelText('Heures annuelles d’un temps plein'));
    await userEvent.type(screen.getByLabelText('Heures annuelles d’un temps plein'), '1600');

    await waitFor(() => {
      expect(etat.saisie.hypotheses).toStrictEqual({
        joursTravaillesParAn: 218,
        heuresAnnuellesTempsPlein: 1_600,
      });
    });
  });

  it('montre le total du diagnostic et les alertes de cohérence', async () => {
    await afficher(
      unFauxServeur(
        uneSaisieDeDiagnostic({
          processus: [
            uneSaisieDeProcessus({
              nom: 'Tri du courrier',
              dureeUnitaireEnSecondes: 8 * 3_600,
              frequence: { nombre: 1, periode: 'jour' },
            }),
          ],
        }),
      ).client,
    );

    expect(enDirect().getByRole('alert')).toHaveTextContent('1824 h par personne et par an');
    expect(enDirect().getByText(/Total \(1 processus\)/)).toBeInTheDocument();
  });

  it('signale une modification faite ailleurs et recharge la version actuelle', async () => {
    const { client, etat } = unFauxServeur();
    await afficher(client);
    etat.version = 3;
    etat.saisie = uneSaisieDeDiagnostic({ prospect: { nom: 'Négoce Durand' }, processus: [] });

    await userEvent.type(screen.getByLabelText('Nom du processus'), ' bis');
    expect(await screen.findByRole('alert')).toHaveTextContent('modifié ailleurs (version 3)');
    await userEvent.click(screen.getByRole('button', { name: 'Recharger la version actuelle' }));

    await enregistre(3);
    expect(screen.getByText(/Aucun processus pour l’instant/)).toBeInTheDocument();
  });

  it('explique un enregistrement impossible', async () => {
    const { client } = unFauxServeur();
    vi.mocked(client.reviserUnDiagnostic).mockResolvedValue(err({ kind: 'Injoignable' }));
    await afficher(client);

    await userEvent.type(screen.getByLabelText('Nom du processus'), ' bis');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Non enregistré : Le serveur ne répond pas',
    );
  });

  it('explique un diagnostic introuvable', async () => {
    const client: ClientDeLApi = {
      ...unFauxServeur().client,
      consulterUnDiagnostic: vi.fn(() => Promise.resolve(err({ kind: 'Injoignable' as const }))),
    };
    render(<Entretien client={client} id="d" />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Le serveur ne répond pas');
  });
});
