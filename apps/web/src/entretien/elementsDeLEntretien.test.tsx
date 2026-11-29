import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FournisseurDeRaccourcis } from '../raccourcis/ContexteDesRaccourcis.js';
import { IndicateurDeSauvegarde, ListeDesProcessus } from './elementsDeLEntretien.js';

describe('IndicateurDeSauvegarde', () => {
  it('signale un conflit même quand le serveur ne donne pas la version actuelle', () => {
    render(
      <IndicateurDeSauvegarde
        sauvegarde={{ etat: 'conflit', versionActuelle: undefined }}
        recharger={vi.fn()}
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Ce diagnostic a été modifié ailleurs. Vos',
    );
  });

  it('montre qu’un enregistrement est en cours', () => {
    render(<IndicateurDeSauvegarde sauvegarde={{ etat: 'enregistrement' }} recharger={vi.fn()} />);

    expect(screen.getByRole('status')).toHaveTextContent('Enregistrement…');
  });
});

describe('ListeDesProcessus', () => {
  it('donne à chacun des 8 premiers processus sa couleur, et laisse les suivants en gris', () => {
    const noms = Array.from({ length: 9 }, (_, i) => `Processus ${String(i + 1)}`);
    render(
      <FournisseurDeRaccourcis stockage={undefined}>
        <ListeDesProcessus noms={noms} selection={0} choisir={vi.fn()} ajouter={vi.fn()} />
      </FournisseurDeRaccourcis>,
    );

    const couleur = (nom: string) =>
      screen
        .getByRole('button', { name: nom })
        .querySelector('.couleur-du-processus')
        ?.getAttribute('data-couleur');
    expect(couleur('Processus 1')).toBe('1');
    expect(couleur('Processus 8')).toBe('8');
    expect(couleur('Processus 9')).toBeNull();
  });
});
