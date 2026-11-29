import type { SaisieDeDiagnostic } from '@slideshow/application';
import { uneSaisieDeDiagnostic, uneSaisieDeProcessus } from '@slideshow/application/testing';
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ClientDeLApi, DiagnosticPublie, ErreurDApi } from '../api/clientDeLApi.js';
import type { Result } from '@slideshow/domain';
import { useEntretien } from './useEntretien.js';

const publie = (
  version: number,
  saisie: SaisieDeDiagnostic = uneSaisieDeDiagnostic(),
): DiagnosticPublie => ({
  id: 'd',
  version,
  saisie,
});

type Reponse = Result<DiagnosticPublie, ErreurDApi>;

const unClient = (
  consulter: () => Promise<Reponse> = () => Promise.resolve({ ok: true, value: publie(1) }),
  reviser: ClientDeLApi['reviserUnDiagnostic'] = vi.fn<ClientDeLApi['reviserUnDiagnostic']>(
    (_id, versionAttendue, modifications) =>
      Promise.resolve({
        ok: true as const,
        value: publie(versionAttendue + 1, { ...modifications, dateDEntretien: '2026-10-27' }),
      }),
  ),
): ClientDeLApi => ({
  listerLesDiagnostics: vi.fn(),
  ouvrirUnDiagnostic: vi.fn(),
  consulterUnDiagnostic: vi.fn(consulter),
  importerDesDiagnostics: vi.fn(),
  reviserUnDiagnostic: reviser,
});

const monter = async (client: ClientDeLApi) => {
  const rendu = renderHook(() => useEntretien(client, 'd', { delai: 0 }));
  await waitFor(() => {
    expect(rendu.result.current.chargement).toStrictEqual({ etat: 'pret' });
  });
  return rendu;
};

const conflit: ErreurDApi = {
  kind: 'Probleme',
  probleme: {
    type: '/problemes/version-perimee',
    title: 'Version périmée',
    status: 409,
    versionActuelle: 5,
  },
};

describe('useEntretien', () => {
  it('charge la dernière version du diagnostic', async () => {
    const { result } = await monter(unClient());

    expect(result.current.saisie).toStrictEqual(uneSaisieDeDiagnostic());
    expect(result.current.sauvegarde).toStrictEqual({ etat: 'enregistre', version: 1 });
  });

  it('explique un chargement impossible', async () => {
    const { result } = renderHook(() =>
      useEntretien(
        unClient(() => Promise.resolve({ ok: false, error: { kind: 'Injoignable' } })),
        'd',
      ),
    );

    await waitFor(() => {
      expect(result.current.chargement).toMatchObject({ etat: 'erreur' });
    });
  });

  it('enregistre une modification valide comme version suivante', async () => {
    const client = unClient();
    const { result } = await monter(client);
    const modifiee = { ...uneSaisieDeDiagnostic(), processus: [] };

    act(() => {
      result.current.modifier(modifiee);
    });
    expect(result.current.sauvegarde).toStrictEqual({ etat: 'en-attente' });

    await waitFor(() => {
      expect(result.current.sauvegarde).toStrictEqual({ etat: 'enregistre', version: 2 });
    });
    expect(client.reviserUnDiagnostic).toHaveBeenCalledWith('d', 1, {
      prospect: modifiee.prospect,
      hypotheses: modifiee.hypotheses,
      processus: [],
    });
  });

  it('regroupe les frappes rapprochées en un seul enregistrement, avec la dernière saisie', async () => {
    const client = unClient();
    const { result } = await monter(client);

    act(() => {
      result.current.modifier({ ...uneSaisieDeDiagnostic(), prospect: { nom: 'D' } });
      result.current.modifier({ ...uneSaisieDeDiagnostic(), prospect: { nom: 'Du' } });
      result.current.modifier({ ...uneSaisieDeDiagnostic(), prospect: { nom: 'Durand' } });
    });

    await waitFor(() => {
      expect(result.current.sauvegarde).toMatchObject({ etat: 'enregistre', version: 2 });
    });
    expect(client.reviserUnDiagnostic).toHaveBeenCalledTimes(1);
    expect(vi.mocked(client.reviserUnDiagnostic).mock.calls[0]?.[2].prospect).toStrictEqual({
      nom: 'Durand',
    });
  });

  it('enchaîne les enregistrements avec la dernière version connue', async () => {
    const client = unClient();
    const { result } = await monter(client);

    act(() => {
      result.current.modifier({ ...uneSaisieDeDiagnostic(), prospect: { nom: 'Un' } });
    });
    await waitFor(() => {
      expect(result.current.sauvegarde).toMatchObject({ version: 2 });
    });
    act(() => {
      result.current.modifier({ ...uneSaisieDeDiagnostic(), prospect: { nom: 'Deux' } });
    });
    await waitFor(() => {
      expect(result.current.sauvegarde).toMatchObject({ version: 3 });
    });

    expect(vi.mocked(client.reviserUnDiagnostic).mock.calls.map((appel) => appel[1])).toStrictEqual(
      [1, 2],
    );
  });

  it('n’envoie pas une saisie que le domaine refuse, et désigne le champ à compléter', async () => {
    const client = unClient();
    const { result } = await monter(client);

    act(() => {
      result.current.modifier({
        ...uneSaisieDeDiagnostic(),
        processus: [uneSaisieDeProcessus({ personnes: 0 })],
      });
    });

    expect(result.current.sauvegarde).toMatchObject({
      etat: 'a-completer',
      erreur: { champ: 'processus[0].personnes' },
    });
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(client.reviserUnDiagnostic).not.toHaveBeenCalled();
  });

  it('signale une révision concurrente avec la version actuelle, puis recharge', async () => {
    let versionServeur = 1;
    const client = unClient(
      () => Promise.resolve({ ok: true, value: publie(versionServeur) }),
      vi.fn(() => Promise.resolve({ ok: false as const, error: conflit })),
    );
    const { result } = await monter(client);

    act(() => {
      result.current.modifier({ ...uneSaisieDeDiagnostic(), prospect: { nom: 'Concurrent' } });
    });
    await waitFor(() => {
      expect(result.current.sauvegarde).toStrictEqual({ etat: 'conflit', versionActuelle: 5 });
    });

    versionServeur = 5;
    await act(async () => {
      await result.current.recharger();
    });

    expect(result.current.sauvegarde).toStrictEqual({ etat: 'enregistre', version: 5 });
    expect(result.current.saisie?.prospect.nom).toBe('Négoce Durand');
  });

  it('explique un enregistrement impossible', async () => {
    const { result } = await monter(
      unClient(
        undefined,
        vi.fn(() =>
          Promise.resolve({ ok: false as const, error: { kind: 'Injoignable' as const } }),
        ),
      ),
    );

    act(() => {
      result.current.modifier({ ...uneSaisieDeDiagnostic(), prospect: { nom: 'Hors ligne' } });
    });

    await waitFor(() => {
      expect(result.current.sauvegarde.etat).toBe('echec');
    });
    expect(JSON.stringify(result.current.sauvegarde)).toContain('ne répond pas');
  });

  it('n’annonce pas « enregistré » quand l’utilisateur a continué à taper pendant l’envoi', async () => {
    let repondre: (reponse: Reponse) => void = () => undefined;
    const reviser = vi
      .fn<ClientDeLApi['reviserUnDiagnostic']>()
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            repondre = resolve;
          }),
      )
      .mockImplementation((_id, versionAttendue, modifications) =>
        Promise.resolve({
          ok: true as const,
          value: publie(versionAttendue + 1, { ...modifications, dateDEntretien: '2026-10-27' }),
        }),
      );
    const { result } = await monter(unClient(undefined, reviser));

    act(() => {
      result.current.modifier({ ...uneSaisieDeDiagnostic(), prospect: { nom: 'Premier envoi' } });
    });
    await waitFor(() => {
      expect(result.current.sauvegarde).toStrictEqual({ etat: 'enregistrement' });
    });
    act(() => {
      result.current.modifier({
        ...uneSaisieDeDiagnostic(),
        prospect: { nom: 'Tapé pendant l’envoi' },
      });
    });
    await act(async () => {
      repondre({ ok: true, value: publie(2) });
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(result.current.sauvegarde).toStrictEqual({ etat: 'enregistre', version: 3 });
    });
    expect(reviser.mock.calls.map((appel) => appel[2].prospect.nom)).toStrictEqual([
      'Premier envoi',
      'Tapé pendant l’envoi',
    ]);
  });

  it('explique un enregistrement refusé par le serveur', async () => {
    const refus: ErreurDApi = {
      kind: 'Probleme',
      probleme: {
        type: '/problemes/saisie-invalide',
        title: 'Saisie invalide',
        status: 422,
        detail: 'Refusé.',
      },
    };
    const { result } = await monter(
      unClient(
        undefined,
        vi.fn(() => Promise.resolve({ ok: false as const, error: refus })),
      ),
    );

    act(() => {
      result.current.modifier({ ...uneSaisieDeDiagnostic(), prospect: { nom: 'Refusé' } });
    });

    await waitFor(() => {
      expect(result.current.sauvegarde).toStrictEqual({ etat: 'echec', message: 'Refusé.' });
    });
  });

  describe('en quittant l’écran', () => {
    /** Une minuterie qui ne se déclenche jamais pendant le test : seul un départ la vide. */
    const monterSansMinuterie = async (client: ClientDeLApi) => {
      const rendu = renderHook(({ id }) => useEntretien(client, id, { delai: 60_000 }), {
        initialProps: { id: 'd' },
      });
      await waitFor(() => {
        expect(rendu.result.current.chargement).toStrictEqual({ etat: 'pret' });
      });
      return rendu;
    };
    const renommee = (nom: string) => ({ ...uneSaisieDeDiagnostic(), prospect: { nom } });

    it('enregistre aussitôt la dernière frappe, au lieu de la perdre', async () => {
      const client = unClient();
      const { result, unmount } = await monterSansMinuterie(client);

      act(() => {
        result.current.modifier(renommee('Tapé juste avant de partir'));
      });
      unmount();

      await waitFor(() => {
        expect(client.reviserUnDiagnostic).toHaveBeenCalledTimes(1);
      });
      expect(vi.mocked(client.reviserUnDiagnostic).mock.calls[0]?.[2].prospect.nom).toBe(
        'Tapé juste avant de partir',
      );
    });

    it('dit si la saisie affichée est enregistrée, sans rien renvoyer deux fois', async () => {
      const client = unClient();
      const { result } = await monterSansMinuterie(client);
      expect(await result.current.toutEnregistrer()).toBe(true);

      act(() => {
        result.current.modifier(renommee('À enregistrer'));
      });
      let enregistre = false;
      await act(async () => {
        enregistre = await result.current.toutEnregistrer();
      });

      expect(enregistre).toBe(true);
      expect(result.current.sauvegarde).toStrictEqual({ etat: 'enregistre', version: 2 });
      expect(await result.current.toutEnregistrer()).toBe(true);
      expect(client.reviserUnDiagnostic).toHaveBeenCalledTimes(1);
    });

    it('rend `false` pour une saisie refusée par le domaine, `true` une fois corrigée', async () => {
      const client = unClient();
      const { result } = await monterSansMinuterie(client);

      act(() => {
        result.current.modifier({
          ...uneSaisieDeDiagnostic(),
          processus: [uneSaisieDeProcessus({ personnes: 0 })],
        });
      });
      expect(await result.current.toutEnregistrer()).toBe(false);

      act(() => {
        result.current.modifier(renommee('Corrigé'));
      });
      let enregistre = false;
      await act(async () => {
        enregistre = await result.current.toutEnregistrer();
      });
      expect(enregistre).toBe(true);
    });

    it('rend `false` après un conflit, `true` après rechargement', async () => {
      const client = unClient(
        undefined,
        vi.fn(() => Promise.resolve({ ok: false as const, error: conflit })),
      );
      const { result } = await monterSansMinuterie(client);

      act(() => {
        result.current.modifier(renommee('Concurrent'));
      });
      let enregistre = true;
      await act(async () => {
        enregistre = await result.current.toutEnregistrer();
      });
      expect(enregistre).toBe(false);

      await act(async () => {
        await result.current.recharger();
      });
      expect(await result.current.toutEnregistrer()).toBe(true);
    });

    it('ignore le chargement d’un diagnostic quitté avant sa réponse', async () => {
      let repondreAuPremier: (reponse: Reponse) => void = () => undefined;
      const client = unClient();
      vi.mocked(client.consulterUnDiagnostic)
        .mockImplementationOnce(
          () =>
            new Promise((resolve) => {
              repondreAuPremier = resolve;
            }),
        )
        .mockImplementationOnce(() =>
          Promise.resolve({ ok: true, value: publie(7, renommee('Le second')) }),
        );
      const { result, rerender } = renderHook(({ id }) => useEntretien(client, id), {
        initialProps: { id: 'premier' },
      });

      rerender({ id: 'second' });
      await waitFor(() => {
        expect(result.current.saisie?.prospect.nom).toBe('Le second');
      });
      await act(async () => {
        repondreAuPremier({ ok: true, value: publie(1, renommee('Le premier')) });
        await Promise.resolve();
      });

      expect(result.current.saisie?.prospect.nom).toBe('Le second');
      expect(result.current.sauvegarde).toStrictEqual({ etat: 'enregistre', version: 7 });
    });
  });

  it('demande confirmation avant de quitter la page avec des modifications non enregistrées', async () => {
    const { result, unmount } = await monter(
      unClient(
        undefined,
        vi.fn(() => new Promise<never>(() => undefined)),
      ),
    );
    const quitterSansRien = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(quitterSansRien);
    expect(quitterSansRien.defaultPrevented).toBe(false);

    act(() => {
      result.current.modifier({
        ...uneSaisieDeDiagnostic(),
        prospect: { nom: 'Pas encore enregistré' },
      });
    });
    const quitter = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(quitter);

    expect(quitter.defaultPrevented).toBe(true);
    unmount();
  });
});
