import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  ChampDeChoix,
  ChampDeListe,
  ChampNumerique,
  ChampTexte,
  enPoints,
  lireUnNombre,
  Section,
} from './champs.js';

describe('lireUnNombre', () => {
  it.each([
    ['2,5', 2.5],
    [' 12 ', 12],
    ['3.25', 3.25],
  ])('lit « %s » comme %s', (texte, attendu) => {
    expect(lireUnNombre(texte)).toBe(attendu);
  });

  it.each(['', '  ', 'deux', '1,2,3'])('ne sait pas lire « %s »', (texte) => {
    expect(lireUnNombre(texte)).toBeNaN();
  });
});

describe('ChampNumerique', () => {
  const Controle = ({
    initiale,
    surChangement,
  }: {
    initiale: number;
    surChangement: (v: number) => void;
  }) => {
    const [valeur, setValeur] = useState(initiale);
    return (
      <>
        <ChampNumerique
          libelle="Durée"
          unite="min"
          valeur={valeur}
          modifier={(v) => {
            setValeur(v);
            surChangement(v);
          }}
        />
        <button
          type="button"
          onClick={() => {
            setValeur(15);
          }}
        >
          Appliquer un modèle
        </button>
      </>
    );
  };

  it('affiche la valeur avec une virgule décimale et son unité', () => {
    render(<Controle initiale={2.5} surChangement={vi.fn()} />);

    expect(screen.getByLabelText('Durée')).toHaveValue('2,5');
    expect(screen.getByText('min')).toBeInTheDocument();
  });

  it('garde le texte en cours de frappe et transmet chaque valeur lue', async () => {
    const surChangement = vi.fn();
    render(<Controle initiale={5} surChangement={surChangement} />);
    const champ = screen.getByLabelText('Durée');

    await userEvent.clear(champ);
    await userEvent.type(champ, '2,');

    expect(champ).toHaveValue('2,');
    expect(surChangement).toHaveBeenLastCalledWith(2);
  });

  it('transmet NaN pour un texte illisible, sans effacer ce qui est tapé', async () => {
    const surChangement = vi.fn();
    render(<Controle initiale={5} surChangement={surChangement} />);
    const champ = screen.getByLabelText('Durée');

    await userEvent.clear(champ);
    await userEvent.type(champ, 'abc');

    expect(champ).toHaveValue('abc');
    expect(surChangement).toHaveBeenLastCalledWith(Number.NaN);
  });

  it('se met à jour quand la valeur change ailleurs', async () => {
    render(<Controle initiale={5} surChangement={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Appliquer un modèle' }));

    expect(screen.getByLabelText('Durée')).toHaveValue('15');
  });

  it('affiche une valeur absente comme un champ vide, et son erreur', () => {
    render(
      <ChampNumerique
        libelle="Personnes"
        valeur={Number.NaN}
        modifier={vi.fn()}
        erreur="Au moins une personne."
      />,
    );

    const champ = screen.getByLabelText('Personnes');
    expect(champ).toHaveValue('');
    expect(champ).toHaveAttribute('aria-invalid', 'true');
    expect(champ).toHaveAccessibleDescription('Au moins une personne.');
  });
});

describe('ChampTexte', () => {
  it('transmet la frappe et signale son erreur, sans complétion du navigateur', async () => {
    const modifier = vi.fn();
    render(<ChampTexte libelle="Outil" valeur="" modifier={modifier} erreur="À renseigner." />);
    const champ = screen.getByLabelText('Outil');

    await userEvent.type(champ, 'O');

    expect(modifier).toHaveBeenCalledWith('O');
    expect(champ).toHaveAccessibleDescription('À renseigner.');
    expect(champ).toHaveAttribute('autocomplete', 'off');
  });

  it('fonctionne sans erreur', () => {
    render(<ChampTexte libelle="Nom" valeur="Relances" modifier={vi.fn()} />);

    expect(screen.getByLabelText('Nom')).toHaveValue('Relances');
    expect(screen.getByLabelText('Nom')).not.toHaveAccessibleDescription();
  });
});

describe('ChampDeChoix et Section', () => {
  it('transmet le choix fait dans une section nommée', async () => {
    const modifier = vi.fn();
    render(
      <Section titre="Comment">
        <ChampDeChoix
          libelle="Données"
          valeur="structurees"
          modifier={modifier}
          choix={[
            ['structurees', 'Structurées'],
            ['documents', 'Documents (PDF, scans)'],
          ]}
        />
      </Section>,
    );

    await userEvent.selectOptions(screen.getByLabelText('Données'), 'Documents (PDF, scans)');

    expect(modifier).toHaveBeenCalledWith('documents');
    expect(screen.getByRole('group', { name: 'Comment' })).toBeInTheDocument();
  });

  it('dit ce qu’on demande dans la rubrique, sans changer son nom', () => {
    render(
      <Section titre="Combien" indication="Durée, fréquence et nombre de personnes.">
        <p>Champs</p>
      </Section>,
    );

    expect(screen.getByRole('group', { name: 'Combien' })).toHaveTextContent(
      'Durée, fréquence et nombre de personnes.',
    );
  });
});

describe('enPoints', () => {
  it('lit un point par ligne, sans les lignes vides ni les espaces autour', () => {
    expect(enPoints(' Sauvegardes \n\n  Maintenance\n')).toStrictEqual([
      'Sauvegardes',
      'Maintenance',
    ]);
  });
});

describe('ChampDeListe', () => {
  const Controle = ({ surChangement }: { surChangement: (v: string[]) => void }) => {
    const [valeur, setValeur] = useState<readonly string[]>(['Sauvegardes']);
    return (
      <>
        <ChampDeListe
          libelle="Inclus"
          valeur={valeur}
          modifier={(v) => {
            setValeur(v);
            surChangement(v);
          }}
        />
        <button
          type="button"
          onClick={() => {
            setValeur(['Remplacé ailleurs']);
          }}
        >
          Remplacer
        </button>
      </>
    );
  };

  it('garde la ligne vide en cours de frappe, et transmet les points', async () => {
    const surChangement = vi.fn();
    render(<Controle surChangement={surChangement} />);

    await userEvent.type(screen.getByLabelText('Inclus'), '{Enter}');
    expect(screen.getByLabelText('Inclus')).toHaveValue('Sauvegardes\n');
    await userEvent.type(screen.getByLabelText('Inclus'), 'Maintenance');

    expect(surChangement).toHaveBeenLastCalledWith(['Sauvegardes', 'Maintenance']);
  });

  it('affiche une liste changée ailleurs', async () => {
    render(<Controle surChangement={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Remplacer' }));

    expect(screen.getByLabelText('Inclus')).toHaveValue('Remplacé ailleurs');
  });

  it('relie son erreur au champ', () => {
    render(<ChampDeListe libelle="Limites" valeur={[]} modifier={vi.fn()} erreur="Trop long" />);

    expect(screen.getByLabelText('Limites')).toHaveAccessibleDescription('Trop long');
    expect(screen.getByLabelText('Limites')).toHaveAttribute('aria-invalid', 'true');
  });
});
