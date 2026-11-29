import {
  lireLaSaisie,
  type SaisieDeDiagnostic,
  type SaisieDeProcessus,
  type SaisieDOption,
} from '@slideshow/application';
import { uneSaisieDeDiagnostic, uneSaisieDeProcessus } from '@slideshow/application/testing';
import {
  construireDeck,
  type Diapositive,
  type DiapositiveRentabilite,
  type ParametresDuDeck,
} from '@slideshow/domain';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DiapositiveAffichee } from './Diapositive.js';
import { pasRond } from './diapositivesDesGains.js';
import { LIGNES_PAR_PAGE, pagesDuDeck, type Page } from './pages.js';
import type { ApparenceDuDeck, ThemeDuDeck } from './themes.js';

const lisible = (texte: string | null) => (texte ?? '').replace(/\s/g, ' ');

const TECHNIQUE: ParametresDuDeck = { public: 'technique', duree: 'complete' };

/** Les relances : une tâche complète, de Pennylane vers Outlook, coût déduit d'un salaire. */
const desRelances = (surcharges: Partial<SaisieDeProcessus> = {}) =>
  uneSaisieDeProcessus({
    nom: 'Relances',
    dureeUnitaireEnSecondes: 600,
    frequence: { nombre: 15, periode: 'semaine' },
    personnes: 1,
    tauxBas: 60,
    tauxHaut: 85,
    coutHoraire: {
      kind: 'DepuisSalaireBrutAnnuel',
      brutAnnuelEnCentimes: 4_000_000,
      coefficientDeCharges: 145,
    },
    profil: {
      nature: 'relance',
      source: { nom: 'Pennylane', categorie: 'comptabilite', acces: 'api' },
      cible: { nom: 'Outlook', categorie: 'messagerie', acces: 'email' },
      donnees: 'structurees',
      decisionHumaine: 'aucune',
    },
    ...surcharges,
  });

const pagesDe = (
  surcharges: Partial<SaisieDeDiagnostic> = {},
  parametres: ParametresDuDeck = TECHNIQUE,
) => {
  const lu = lireLaSaisie(
    uneSaisieDeDiagnostic({
      processus: [uneSaisieDeProcessus({ nom: 'Saisie des factures' }), desRelances()],
      ...surcharges,
    }),
    3,
  );
  if (!lu.ok) throw new Error(`saisie de test invalide : ${JSON.stringify(lu.error)}`);
  return pagesDuDeck(construireDeck(lu.value, parametres));
};

/** Un diagnostic de `nombre` processus, tous faits aujourd'hui. */
const avecProcessus = (nombre: number, surcharges: Partial<SaisieDeProcessus> = {}) =>
  Array.from({ length: nombre }, (_, i) =>
    uneSaisieDeProcessus({ nom: `Tâche ${String(i + 1)}`, ...surcharges }),
  );

const page = (pages: readonly Page[], kind: Diapositive['kind'], numero = 0): Page => {
  const trouvee = pages.filter((p) => p.diapositive.kind === kind)[numero];
  if (trouvee === undefined) throw new Error(`page ${kind} absente`);
  return trouvee;
};

const estDuGenre = <K extends Diapositive['kind']>(
  d: Diapositive,
  kind: K,
): d is Extract<Diapositive, { kind: K }> => d.kind === kind;

const diapositiveDe = <K extends Diapositive['kind']>(p: Page, kind: K) => {
  const d = p.diapositive;
  if (!estDuGenre(d, kind)) throw new Error('diapositive inattendue');
  return d;
};

const apparence = (theme: ThemeDuDeck, couleurDuProspect?: string): ApparenceDuDeck => ({
  theme,
  couleurDuProspect,
});

/** Le texte de la diapositive, lu dans son propre rendu. */
const texte = (p: Page, a?: ApparenceDuDeck) =>
  lisible(
    render(
      a === undefined ? (
        <DiapositiveAffichee page={p} />
      ) : (
        <DiapositiveAffichee page={p} apparence={a} />
      ),
    ).container.textContent,
  );

const BUREAU: SaisieDOption = {
  nom: 'Au bureau',
  miseEnPlaceEnCentimes: 200_000,
  materielEnCentimes: 80_000,
  fraisMensuelsBasEnCentimes: 3_000,
  fraisMensuelsHautEnCentimes: 5_000,
  inclus: ['Serveur dans vos locaux'],
  limites: ['Dépend de votre connexion'],
};
const CLOUD: SaisieDOption = {
  nom: 'Dans le cloud',
  miseEnPlaceEnCentimes: 100_000,
  materielEnCentimes: 0,
  fraisMensuelsBasEnCentimes: 8_000,
  fraisMensuelsHautEnCentimes: 12_000,
  inclus: ['Hébergé pour vous'],
  limites: ['Abonnement mensuel'],
};
const OPTIONS: readonly SaisieDOption[] = [BUREAU, CLOUD];

describe('DiapositiveAffichee : cadre et thèmes', () => {
  it('annonce la rubrique au-dessus du titre, et numérote la diapositive en présentation', () => {
    render(
      <DiapositiveAffichee
        page={page(pagesDe(), 'TableauDesProcessus')}
        pied={{ prospect: 'Négoce Durand', numero: 4, total: 9 }}
      />,
    );

    expect(screen.getByText('Le constat')).toHaveClass('rubrique');
    expect(screen.getByRole('contentinfo')).toHaveTextContent(
      'Négoce Durand · Diagnostic d’automatisation4 / 9',
    );
  });

  it('n’a pas de pied de page sur la page de titre, ni dans un aperçu isolé', () => {
    render(
      <DiapositiveAffichee
        page={page(pagesDe(), 'Titre')}
        pied={{ prospect: 'Négoce Durand', numero: 1, total: 9 }}
      />,
    );
    render(<DiapositiveAffichee page={page(pagesDe(), 'CoutCache')} />);

    expect(screen.queryByRole('contentinfo')).not.toBeInTheDocument();
  });

  it.each(['atlas', 'nuit', 'marque'] as const)('habille la diapositive du thème %s', (theme) => {
    const { container } = render(
      <DiapositiveAffichee page={page(pagesDe(), 'CoutCache')} apparence={apparence(theme)} />,
    );

    expect(container.querySelector('.diapositive')).toHaveClass(`theme-${theme}`);
  });

  it('Atlas par défaut, sans couleur de marque', () => {
    const { container } = render(<DiapositiveAffichee page={page(pagesDe(), 'CoutCache')} />);
    const diapositive = container.querySelector<HTMLElement>('.diapositive');

    expect(diapositive).toHaveClass('theme-atlas');
    expect(diapositive?.getAttribute('style')).toBeNull();
  });

  it('Marque : la couleur du prospect, ou à défaut le bleu de l’application', () => {
    const { container } = render(
      <>
        <DiapositiveAffichee
          page={page(pagesDe(), 'CoutCache')}
          apparence={apparence('marque', '#0b6e4f')}
        />
        <DiapositiveAffichee page={page(pagesDe(), 'CoutCache')} apparence={apparence('marque')} />
      </>,
    );
    const [avec, sans] = [...container.querySelectorAll<HTMLElement>('.diapositive')];

    expect(avec?.style.getPropertyValue('--marque')).toBe('#0b6e4f');
    expect(sans?.style.getPropertyValue('--marque')).toBe('#1f5fbf');
  });

  it('chaque processus garde sa couleur et son numéro ; au-delà de huit, gris', () => {
    const pages = pagesDe({ processus: avecProcessus(10) });
    const { container } = render(<DiapositiveAffichee page={page(pages, 'Observation')} />);
    const numeros = [...container.querySelectorAll('.liste-de-processus .numero')];

    expect(numeros.map((n) => [n.textContent, n.className])).toStrictEqual([
      ...Array.from({ length: 8 }, (_, i) => [String(i + 1), `numero p-${String(i + 1)}`]),
      ['9', 'numero p-autre'],
      ['10', 'numero p-autre'],
    ]);
  });
});

describe('DiapositiveAffichee : page de titre', () => {
  const titre = (theme: SaisieDeDiagnostic['theme'] = {}, processus?: SaisieDeProcessus[]) =>
    page(pagesDe({ theme, ...(processus === undefined ? {} : { processus }) }, TECHNIQUE), 'Titre');

  it('Atlas : la promesse, le prospect à sa couleur, et la part de chaque processus', () => {
    const { container } = render(<DiapositiveAffichee page={titre({ couleur: '#0b6e4f' })} />);

    expect(lisible(container.textContent)).toBe(
      'Diagnostic d’automatisationAutomatiser vos tâches répétitivesNégoce Durand27 octobre 20261Saisie des factures2Relances',
    );
    expect(screen.getByText('Négoce Durand')).toHaveStyle({ color: '#0b6e4f' });
    expect(
      screen.getByRole('img', { name: 'Part de chaque processus dans le temps passé' }),
    ).toBeInTheDocument();
    // 608 h de saisie, 114 h de relances : la première barre est plus de cinq fois la seconde.
    const [saisie, relances] = [...container.querySelectorAll('rect')].map((r) =>
      Number(r.getAttribute('width')),
    );
    expect((saisie ?? 0) / (relances ?? 1)).toBeCloseTo(608 / 114, 1);
  });

  it('Atlas : regroupe en gris les processus au-delà du huitième dans la légende', () => {
    expect(texte(titre({}, avecProcessus(9)))).toContain('processus 9');
    expect(texte(titre({}, avecProcessus(11)))).toContain('processus 9 à 11');
  });

  it('Atlas : sans tâche faite aujourd’hui, pas de barre', () => {
    const { container } = render(
      <DiapositiveAffichee page={titre({}, [desRelances({ abandonne: true })])} />,
    );

    expect(container.querySelector('svg')).toBeNull();
  });

  it('affiche le logo du prospect, et s’en passe', () => {
    render(<DiapositiveAffichee page={titre({ logo: 'data:image/png;base64,AAAA' })} />);
    expect(screen.getByRole('img', { name: 'Logo de Négoce Durand' })).toHaveAttribute(
      'src',
      'data:image/png;base64,AAAA',
    );

    const { container } = render(<DiapositiveAffichee page={titre()} />);
    expect(container.querySelector('.logo-du-prospect')).toBeNull();
    expect(within(container).getByText('Négoce Durand').getAttribute('style')).toBeNull();
  });

  it('Nuit : le potentiel annoncé d’entrée', () => {
    // 608 h × 35 € × 90 % = 19 152 €, plus 114 h des relances à 36,09 €/h × 85 % = 3 497 €.
    expect(texte(titre(), apparence('nuit'))).toContain(
      'Potentiel identifiéjusqu’à 22 649 €par an, sur 2 processus',
    );
    expect(texte(titre({}, [desRelances({ abandonne: true })]), apparence('nuit'))).not.toContain(
      'Potentiel',
    );
  });

  it('Marque : le bloc aux couleurs du prospect, avec son logo s’il en a un', () => {
    const { container } = render(
      <DiapositiveAffichee
        page={titre({ logo: 'data:image/png;base64,AAAA' })}
        apparence={apparence('marque')}
      />,
    );

    expect(container.querySelector('.bloc .logo-du-prospect')).not.toBeNull();
    expect(lisible(container.textContent)).toContain(
      '2 processus chiffrés, une architecture proposée et les gains attendus.',
    );
    expect(texte(titre(), apparence('marque'))).not.toContain('Logo');
    expect(document.querySelectorAll('.cadre-du-logo')).toHaveLength(1);
  });
});

describe('DiapositiveAffichee : le constat', () => {
  it('observation : les chiffres, les outils avec leur catégorie et les processus numérotés', () => {
    render(<DiapositiveAffichee page={page(pagesDe(), 'Observation')} />);

    expect(screen.getByText('25 salariés')).toBeInTheDocument();
    expect(screen.getByText('Négoce de matériaux')).toBeInTheDocument();
    expect(screen.getByText('2 outils')).toBeInTheDocument();
    expect(
      within(screen.getByRole('list', { name: 'Outils en place' }))
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toStrictEqual(['Outlook Messagerie', 'Pennylane Comptabilité']);
    expect(
      within(screen.getByRole('list', { name: 'Processus relevés' }))
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toStrictEqual(['1Saisie des factures', '2Relances']);
  });

  it('observation : un salarié, un outil, une tâche qui n’est plus faite', () => {
    const contenu = texte(
      page(
        pagesDe({
          prospect: { nom: 'Négoce Durand', effectifTotal: 1 },
          processus: [
            desRelances({
              abandonne: true,
              profil: { ...desRelances().profil, cible: desRelances().profil.source },
            }),
          ],
        }),
        'Observation',
      ),
    );

    expect(contenu).toContain('1 salariédans l’entreprise');
    expect(contenu).toContain('1 outilau quotidien');
    expect(contenu).toContain('Relances · plus faite aujourd’hui');
  });

  it('observation : sans effectif, le secteur rejoint les outils ; sans rien, les outils seuls', () => {
    expect(
      texte(
        page(pagesDe({ prospect: { nom: 'Négoce Durand', secteur: 'Négoce' } }), 'Observation'),
      ),
    ).toContain('2 outilsau quotidien · Négoce');
    const seuls = texte(page(pagesDe({ prospect: { nom: 'Négoce Durand' } }), 'Observation'));
    expect(seuls).toContain('2 outilsau quotidienLes outils');
    expect(seuls).not.toContain('salarié');
  });

  it('coût caché : le temps, l’argent, les ETP et l’année d’une personne en 52 semaines', () => {
    const { container } = render(<DiapositiveAffichee page={page(pagesDe(), 'CoutCache')} />);
    const contenu = lisible(container.textContent);

    // 608 h (factures) + 114 h (relances) = 722 h, soit 722 ÷ 1 607 × 52 = 23,4 semaines.
    expect(contenu).toContain('722 hpar an, passées à la main sur 2 processus');
    expect(contenu).toContain('soit 0,45 ETP');
    expect(contenu).toContain('L’équivalent de 23 semaines et demie du temps plein d’une personne');
    const cases = [...container.querySelectorAll('rect')];
    expect(cases).toHaveLength(52);
    expect(cases.filter((c) => c.classList.contains('p-1'))).toHaveLength(19);
    expect(cases.filter((c) => c.classList.contains('p-2'))).toHaveLength(4);
    expect(cases.filter((c) => c.classList.contains('vide'))).toHaveLength(29);
  });

  it.each([
    [60, 'L’équivalent de moins d’une demi-semaine'],
    [1_200, 'L’équivalent d’une demi-semaine'],
    [2_450, 'L’équivalent de 1 semaine du'],
    [3_650, 'L’équivalent de 1 semaine et demie'],
  ])('coût caché : %i s par semaine, « %s »', (secondes, phrase) => {
    const processus = [
      uneSaisieDeProcessus({
        dureeUnitaireEnSecondes: secondes,
        frequence: { nombre: 1, periode: 'semaine' },
        personnes: 1,
      }),
    ];

    expect(texte(page(pagesDe({ processus }), 'CoutCache'))).toContain(phrase);
  });

  it('coût caché : plusieurs temps pleins, deux lignes par personne', () => {
    // 8 h par jour à 3 personnes : 5 472 h, 3,4 temps pleins.
    const processus = [
      uneSaisieDeProcessus({
        dureeUnitaireEnSecondes: 8 * 3_600,
        frequence: { nombre: 1, periode: 'jour' },
        personnes: 3,
      }),
    ];
    const { container } = render(
      <DiapositiveAffichee page={page(pagesDe({ processus }), 'CoutCache')} />,
    );

    expect(lisible(container.textContent)).toContain('L’équivalent de 3,4 temps pleins');
    expect(lisible(container.textContent)).toContain('deux lignes : l’année d’une personne');
    expect(container.querySelectorAll('rect')).toHaveLength(4 * 2 * 26);
  });

  it('coût caché : au-delà de six temps pleins, une case vaut plusieurs semaines', () => {
    const processus = [
      uneSaisieDeProcessus({
        dureeUnitaireEnSecondes: 8 * 3_600,
        frequence: { nombre: 1, periode: 'jour' },
        personnes: 10,
      }),
    ];

    expect(texte(page(pagesDe({ processus }), 'CoutCache'))).toContain('une case : 2 semaines');
  });

  it('coût caché, thème Marque : une seule teinte, et la légende le dit', () => {
    expect(texte(page(pagesDe(), 'CoutCache'), apparence('marque'))).toContain(
      'semaines occupées par ces tâches',
    );
  });

  it('tableau : une ligne numérotée par processus, une barre du temps, et le total', () => {
    const { container } = render(
      <DiapositiveAffichee page={page(pagesDe(), 'TableauDesProcessus')} />,
    );
    const lignes = screen.getAllByRole('row').map((ligne) => lisible(ligne.textContent));

    expect(lignes).toStrictEqual([
      'ProcessusTemps passéAujourd’huiCoût actuelGain par an',
      '1Saisie des factures608 h21 280 €14 896 € à 19 152 €',
      expect.stringMatching(/^2Relances114 h/),
      expect.stringMatching(/^Total722 h/),
    ]);
    const barres = [...container.querySelectorAll<HTMLElement>('.rail > span')];
    expect(barres.map((b) => b.style.width)).toStrictEqual([
      '100%',
      `${String((100 * 114) / 608)}%`,
    ]);
  });

  it('tableau réparti : le numéro de page, le total sur la dernière, la même échelle partout', () => {
    const pages = pagesDe({ processus: avecProcessus(LIGNES_PAR_PAGE + 1) });
    const premiere = page(pages, 'TableauDesProcessus', 0);
    const derniere = page(pages, 'TableauDesProcessus', 1);

    expect(texte(premiere)).toContain('Processus par processus · 1/2');
    expect(texte(premiere)).not.toContain('Total');
    expect(texte(derniere)).toContain('Total');
  });
});

describe('DiapositiveAffichee : la solution', () => {
  it('architecture : les outils, les familles et, pour un public technique, chaque brique', () => {
    render(<DiapositiveAffichee page={page(pagesDe(), 'Architecture')} />);
    const schema = screen.getByRole('figure', { name: 'Schéma de l’architecture proposée' });

    expect(within(schema).getByText('Vos outils')).toBeInTheDocument();
    expect(within(schema).getByText('Déclencheurs')).toBeInTheDocument();
    // La notification ne sert qu'aux relances, le journal aux deux processus.
    expect(within(schema).getAllByLabelText('Processus 2').length).toBeGreaterThan(0);
    expect(within(schema).getAllByLabelText('Processus 1, 2').length).toBeGreaterThan(0);
    expect(schema.querySelector('.brique.ia')).toHaveTextContent('Extraction de documents');
    expect(
      screen.getByText('brique qui fait appel à l’intelligence artificielle'),
    ).toBeInTheDocument();
  });

  it('architecture pour un dirigeant : les processus cités par famille', () => {
    const { container } = render(
      <DiapositiveAffichee
        page={page(pagesDe({}, { public: 'dirigeant', duree: 'complete' }), 'Architecture')}
      />,
    );

    expect(container.querySelectorAll('.famille > .qui').length).toBeGreaterThan(0);
    expect(container.querySelectorAll('.brique .qui')).toHaveLength(0);
  });

  it('architecture : sans mention de l’IA quand aucune brique n’y fait appel', () => {
    const p = page(pagesDe(), 'Architecture');
    const d = diapositiveDe(p, 'Architecture');
    render(<DiapositiveAffichee page={{ ...p, diapositive: { ...d, utiliseIA: false } }} />);

    expect(screen.queryByText(/intelligence artificielle/)).not.toBeInTheDocument();
  });

  it('solution : le parcours de la donnée, les taux retenus et leurs raisons', () => {
    const contenu = texte(page(pagesDe(), 'SolutionDUnProcessus', 1));

    expect(contenu).toContain('2Relances');
    expect(contenu).toContain(
      'Pennylaneoutil sourcePlanificateurdéclencheurConnecteur APIconnecteurConnecteur de messagerieconnecteurGénération de documentstraitementOutlookoutil cible',
    );
    // Les taux saisis (60 à 85 %), pas ceux que la conception suggérait (70 à 90 %).
    expect(contenu).toContain('60 à 85 %du temps gagné · automatisation complète');
    expect(contenu).toContain('soit 68 h à 97 h rendues par an, sur 114 h');
    expect(contenu).toContain('Contrôle : notification, journal et reprise sur erreur.');
  });

  it('solution : la jauge suit les taux retenus', () => {
    const { container } = render(
      <DiapositiveAffichee page={page(pagesDe(), 'SolutionDUnProcessus', 1)} />,
    );
    const [, optimiste, prudente] = [...container.querySelectorAll('.jauge rect')];

    expect(optimiste?.getAttribute('width')).toBe(String((420 * 85) / 100));
    expect(prudente?.getAttribute('width')).toBe(String((420 * 60) / 100));
  });

  it('solution d’une tâche abandonnée : le travail rattrapé, et sans brique de contrôle', () => {
    const p = page(
      pagesDe({ processus: [desRelances({ abandonne: true })] }),
      'SolutionDUnProcessus',
    );
    const d = diapositiveDe(p, 'SolutionDUnProcessus');
    const sansControle = {
      ...d,
      solution: {
        ...d.solution,
        briques: d.solution.briques.filter((b) => b.famille !== 'controle'),
      },
    };
    const contenu = texte({ ...p, diapositive: sansControle });

    expect(contenu).toContain('rattrapées par an, sur 114 h qui ne sont plus faites');
    expect(contenu).not.toContain('Contrôle');
  });
});

describe('DiapositiveAffichee : les gains', () => {
  it('gains attendus : la fourchette, les ETP et une barre par processus à la même échelle', () => {
    const { container } = render(<DiapositiveAffichee page={page(pagesDe(), 'GainsAttendus')} />);

    expect(lisible(container.textContent)).toMatch(/par an, soit 0,\d\d ETP à 0,\d\d ETP libérés/);
    const prudentes = [
      ...screen
        .getByRole('list', { name: 'Gain par processus' })
        .querySelectorAll<HTMLElement>('.a-barre:not(.optimiste)'),
    ];
    expect(prudentes).toHaveLength(2);
    expect(Number.parseFloat(prudentes[0]?.style.width ?? '')).toBeCloseTo((100 * 14_896) / 19_152);
    expect(Number.parseFloat(prudentes[0]?.style.width ?? '')).toBeGreaterThan(
      Number.parseFloat(prudentes[1]?.style.width ?? ''),
    );
  });

  it('travail rattrapé : à part, hors gain, avec le numéro de chaque tâche', () => {
    const contenu = texte(
      page(
        pagesDe({
          processus: [
            uneSaisieDeProcessus(),
            desRelances({ abandonne: true, tauxBas: 80, tauxHaut: 95 }),
            desRelances({ nom: 'Autre relance', abandonne: true }),
          ],
        }),
        'GainsAttendus',
      ),
    );

    expect(contenu).toContain(
      'En plus, du travail rattrapé (hors gain), sur des tâches qui ne sont plus faites : 291 h à 108 h par an sur 114 h · 368 h à 97 h par an sur 114 h',
    );
  });

  it('travail rattrapé : seulement sur la dernière page des gains', () => {
    const pages = pagesDe({
      processus: [...avecProcessus(LIGNES_PAR_PAGE + 1), desRelances({ abandonne: true })],
    }).filter((p) => p.diapositive.kind === 'GainsAttendus');

    expect(pages.map((p) => texte(p).includes('travail rattrapé'))).toStrictEqual([false, true]);
  });

  const options = (liste: readonly SaisieDOption[], processus: Partial<SaisieDeProcessus> = {}) =>
    pagesDe(
      { processus: [uneSaisieDeProcessus(processus)], options: liste },
      { public: 'dirigeant', duree: 'courte' },
    );

  it('options : chacune sur une même échelle de coût par heure rendue, puis ce qu’elle comprend', () => {
    // 608 h/an à 70-90 % : 425,6 à 547,2 h gagnées par an, 1 276,8 à 1 641,6 h sur 3 ans.
    // Au bureau : 3 880 € / 1 641,6 h = 2,36 €/h ; 4 600 € / 1 276,8 h = 3,60 €/h.
    const p = page(options(OPTIONS), 'Options');
    const { container } = render(<DiapositiveAffichee page={p} />);
    const contenu = lisible(container.textContent);

    expect(contenu).toContain('Deux façons de l’héberger');
    expect(contenu).toContain(
      'Ce que coûte chaque heure rendue à l’équipe sur 3 ans, pour 426 h à 547 h gagnées par an',
    );
    expect(contenu).toContain('Au bureau2,36 €/h à 3,60 €/h');
    expect(contenu).toContain('Sur 3 ans : 3 880 € à 4 600 €');
    expect(contenu).toContain('Serveur dans vos locauxDépend de votre connexion');
    // L'échelle va de 0 au premier pas rond au-delà de la borne la plus haute.
    expect(lisible(container.querySelector('.graduations')?.textContent ?? '')).toMatch(/^0 €\/h/);
    const [plage] = [...container.querySelectorAll<HTMLElement>('.plage')];
    expect(Number.parseFloat(plage?.style.left ?? '')).toBeGreaterThan(0);
  });

  it.each([
    [1, 'Comment l’héberger'],
    [3, 'Trois façons de l’héberger'],
  ])('options : s’intitule selon leur nombre (%i)', (nombre, titre) => {
    const liste = ['A', 'B', 'C'].slice(0, nombre).map((nom) => ({ ...BUREAU, nom }));

    expect(texte(page(options(liste), 'Options'))).toContain(titre);
  });

  it('options : borne le coût quand l’hypothèse prudente ne gagne aucune heure', () => {
    const p = page(options([BUREAU], { tauxBas: 0 }), 'Options');
    const { container } = render(<DiapositiveAffichee page={p} />);

    expect(lisible(container.textContent)).toContain('dès 2,36 €/h');
    // La plage court jusqu'au bout de l'échelle.
    const plage = container.querySelector<HTMLElement>('.plage');
    expect(
      Number.parseFloat(plage?.style.left ?? '') + Number.parseFloat(plage?.style.width ?? ''),
    ).toBeCloseTo(100);
  });

  it('options : le dit quand aucune heure n’est gagnée, sans plage', () => {
    const p = page(options([BUREAU], { tauxBas: 0, tauxHaut: 0 }), 'Options');
    const { container } = render(<DiapositiveAffichee page={p} />);

    expect(lisible(container.textContent)).toContain('aucune heure gagnée');
    expect(container.querySelector('.plage')).toBeNull();
  });

  it('pas rond : 1, 1,5, 2… × 10ⁿ, et la puissance suivante au-delà de 8', () => {
    expect(pasRond(4, 4)).toBe(1);
    expect(pasRond(5.5, 4)).toBe(1.5);
    expect(pasRond(30, 4)).toBe(8);
    expect(pasRond(34, 4)).toBe(10);
    expect(pasRond(0, 5)).toBe(0.2);
  });

  const rentabilite = (
    liste: readonly SaisieDOption[],
    processus: Partial<SaisieDeProcessus> = {},
  ) => page(options(liste, processus), 'Rentabilite');

  it('rentabilité : remboursé en quelques mois, le solde de l’année, la courbe et sa légende', () => {
    // Gain prudent : 14 896 € par an, 1 241 € par mois. Le cloud : 1 000 € ÷ (1 241 − 120) €
    // = 0,9 mois ; le bureau : 2 800 € ÷ (1 241 − 50) € = 2,4 mois.
    const { container } = render(<DiapositiveAffichee page={rentabilite(OPTIONS)} />);
    const contenu = lisible(container.textContent);

    expect(contenu).toContain('Remboursé en un mois');
    expect(contenu).toContain('1 moispour que les gains couvrent l’option « Dans le cloud »');
    // 14 896 − 1 000 − 12 × 120 = 12 456 €
    expect(contenu).toContain('12 456 €de gain net la première année, en estimation prudente');
    expect(contenu).toContain(
      'Valeur du temps libéré, en estimation prudente, comptée dès la mise en service.',
    );
    expect(contenu).toContain('coût « Au bureau » (2 800 € au départ)');
    expect(screen.getByRole('img', { name: /sur 6 mois/ })).toBeInTheDocument();
    expect(container.querySelector('.rembourse')).not.toBeNull();
    expect(container.querySelectorAll('line.cout')).toHaveLength(2);
    expect(contenu).toContain('k€');
  });

  it('rentabilité : remboursé en plus de douze mois, en chiffres', () => {
    // 14 896 € par an : 1 241 € par mois moins 50 € de frais, contre 18 000 € au départ.
    const cher = { ...BUREAU, miseEnPlaceEnCentimes: 1_720_000 };

    expect(texte(rentabilite([cher]))).toContain('Remboursé en 16 mois');
  });

  it('rentabilité : jamais remboursé, le coût net de la première année', () => {
    // 10 % de 608 h : 2 128 € par an, 177 € par mois, sous les 500 € de frais.
    const ruineux = {
      ...BUREAU,
      fraisMensuelsBasEnCentimes: 50_000,
      fraisMensuelsHautEnCentimes: 50_000,
    };
    const { container } = render(
      <DiapositiveAffichee page={rentabilite([ruineux], { tauxBas: 10, tauxHaut: 20 })} />,
    );
    const contenu = lisible(container.textContent);

    expect(contenu).toContain('Rentabilité sur trois ans');
    expect(contenu).toContain('Plus de 3 ansavant que les gains prudents couvrent le coût');
    // 2 128 − 2 800 − 12 × 500 = −6 672 €
    expect(contenu).toContain(
      '−6 672 €de coût net la première année, en estimation prudente (« Au bureau »)',
    );
    expect(container.querySelector('.rembourse')).toBeNull();
  });

  it('rentabilité : de petits montants s’affichent en euros, et sans option rien à comparer', () => {
    const gratuite = {
      ...BUREAU,
      miseEnPlaceEnCentimes: 10_000,
      materielEnCentimes: 0,
      fraisMensuelsBasEnCentimes: 0,
      fraisMensuelsHautEnCentimes: 0,
    };
    const p = rentabilite([gratuite], {
      dureeUnitaireEnSecondes: 60,
      frequence: { nombre: 1, periode: 'semaine' },
      personnes: 1,
    });
    expect(texte(p)).not.toContain('k€');

    const d = diapositiveDe(p, 'Rentabilite');
    const vide: DiapositiveRentabilite = { ...d, options: [], laPlusRapide: undefined };
    expect(texte({ ...p, diapositive: vide })).not.toContain('net la première année');
  });
});

describe('DiapositiveAffichee : la suite', () => {
  it('feuille de route : chaque étape s’ajoute aux précédentes', () => {
    const { container } = render(<DiapositiveAffichee page={page(pagesDe(), 'FeuilleDeRoute')} />);
    const contenu = lisible(container.textContent);

    expect(contenu).toMatch(
      /2Étape 1 · Relancesautomatisation complète · \+3 497 € par an.*3 497 €1Étape 2 · Saisie des facturesautomatisation assistée · \+19 152 € par an.*22 649 €/,
    );
    expect(container.querySelectorAll('.piste > .acquis')).toHaveLength(1);
  });

  it('feuille de route : une tâche abandonnée est du travail rattrapé', () => {
    expect(
      texte(page(pagesDe({ processus: [desRelances({ abandonne: true })] }), 'FeuilleDeRoute')),
    ).toContain('automatisation complète · travail rattrapé');
  });

  it('par où commencer : le premier chantier, sa part du potentiel, et les trois étapes', () => {
    const contenu = texte(page(pagesDe(), 'ParOuCommencer'));

    // 3 497 € sur 22 649 € : 15 %.
    expect(contenu).toContain('2 Relances : jusqu’à 3 497 € par an, 15 % du potentiel.');
    expect(contenu).toContain('Mettre en service l’étape 1Relances, en automatisation complète.');
    expect(contenu).toContain('au bout d’un mois, avant l’étape 2.');
  });

  it('par où commencer : un seul chantier, et un nom long en plus petit', () => {
    const nom = 'Relance des clients qui n’ont pas encore réglé leurs factures';
    const { container } = render(
      <DiapositiveAffichee
        page={page(pagesDe({ processus: [desRelances({ nom })] }), 'ParOuCommencer')}
      />,
    );

    expect(container.querySelector('.grand')).toHaveClass('long');
    expect(lisible(container.textContent)).toContain('au bout d’un mois.');
    expect(lisible(container.textContent)).not.toContain('étape 2');
  });

  it('hypothèses : le calendrier, et de quoi refaire chaque calcul à la main', () => {
    const contenu = texte(page(pagesDe(), 'Hypotheses'));

    expect(contenu).toContain('228 jourstravaillés par an1 607 hpour un temps plein');
    expect(contenu).toContain('1Saisie des factures4 min20 par jour travaillé270 à 90 %35,00 €/h');
    expect(contenu).toContain(
      '2Relances10 min15 par semaine160 à 85 %36,09 €/h40 000 € brut × 1,45 / 1 607 h',
    );
  });

  it('hypothèses : les semaines de pointe et une fréquence saisonnière', () => {
    const saisonnier = pagesDe({
      hypotheses: {
        joursTravaillesParAn: 228,
        heuresAnnuellesTempsPlein: 1_607,
        semainesDePointe: 13,
      },
      processus: [
        uneSaisieDeProcessus({
          dureeUnitaireEnSecondes: 5_400,
          frequence: { enSaison: 4, horsSaison: 1.5, periode: 'semaine' },
        }),
      ],
    });

    const contenu = texte(page(saisonnier, 'Hypotheses'));
    expect(contenu).toContain('13 semainesde pointe : 65 jours en saison, 163 hors saison');
    expect(contenu).toContain('1 h 304 en saison, 1,5 hors saison, par semaine');
    expect(texte(page(pagesDe(), 'Hypotheses'))).not.toContain('de pointe');
  });

  it('se rend pour un dirigeant en version courte', () => {
    const pages = pagesDe({}, { public: 'dirigeant', duree: 'courte' });

    expect(pages.map((p) => p.diapositive.kind)).toStrictEqual([
      'Titre',
      'CoutCache',
      'Architecture',
      'GainsAttendus',
      'FeuilleDeRoute',
      'ParOuCommencer',
    ]);
  });
});
