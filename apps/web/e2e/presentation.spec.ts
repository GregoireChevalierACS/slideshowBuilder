// Critère de fin de la phase 6 : un deck chargé se présente au clavier et s'exporte en PDF, sans
// qu'aucune diapositive ne déborde de son cadre. Vérifié contre le livrable compilé.

import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { z } from 'zod';

/** Une image PNG d'un pixel, en URL de données. */
const LOGO =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

const NATURES = [
  'saisie',
  'relance',
  'tri',
  'generation-de-document',
  'rapprochement',
  'reporting',
] as const;

/**
 * Un diagnostic volontairement chargé : 12 processus aux noms longs, dont 2 abandonnés, IA,
 * documents, une alerte, et
 * 3 options d'hébergement aux noms et aux points aussi longs que le domaine le permet.
 */
const preparerUnDiagnosticCharge = async (requete: APIRequestContext): Promise<string> => {
  const ouverture = await requete.post('/api/diagnostics', {
    data: {
      nom: 'Société de négoce de matériaux Durand et fils',
      secteur: 'Négoce de matériaux de construction',
      effectifTotal: 85,
    },
  });
  const { id } = z.object({ id: z.string() }).parse(await ouverture.json());
  const processus = Array.from({ length: 12 }, (_, i) => ({
    nom: `Processus administratif numéro ${String(i + 1)} au nom particulièrement long`,
    dureeUnitaireEnSecondes: i === 0 ? 8 * 3_600 : 300 + 60 * i,
    frequence: { nombre: 1 + i, periode: i % 2 === 0 ? 'jour' : 'semaine' },
    personnes: 1 + (i % 4),
    tauxBas: 40,
    tauxHaut: 70,
    coutHoraire: { kind: 'Direct', centimesParHeure: 3_500 + 100 * i },
    profil: {
      nature: NATURES[i % NATURES.length],
      source: {
        nom: `Logiciel source ${String(i % 5)}`,
        categorie: 'messagerie',
        acces: i % 3 === 0 ? 'email' : 'api',
      },
      cible: {
        nom: `Logiciel cible ${String(i % 4)}`,
        categorie: 'comptabilite',
        acces: i % 4 === 0 ? 'aucun' : 'api',
      },
      donnees: i % 3 === 0 ? 'documents' : 'structurees',
      decisionHumaine: i % 5 === 0 ? 'ponctuelle' : 'aucune',
    },
    // Les deux derniers ne sont plus faits : la rubrique du travail rattrapé est pleine.
    ...(i >= 10 ? { abandonne: true } : {}),
  }));
  const revision = await requete.put(`/api/diagnostics/${id}`, {
    data: {
      versionAttendue: 1,
      prospect: { nom: 'Société de négoce de matériaux Durand et fils' },
      hypotheses: { joursTravaillesParAn: 228, heuresAnnuellesTempsPlein: 1_607 },
      processus,
      // Un jaune vif, que le domaine assombrit, et un logo (une image PNG d'un pixel).
      theme: {
        couleur: '#ffd400',
        logo: LOGO,
      },
      // Noms et points aussi nombreux et aussi longs que le domaine le permet (40 caractères).
      options: [
        'Au bureau, sur un mini-serveur à vous',
        'Dans le cloud, chez un hébergeur choisi',
        'Offre type agence (audit + abonnement)',
      ].map((nom, i) => ({
        nom,
        miseEnPlaceEnCentimes: 250_000 + 100_000 * i,
        materielEnCentimes: i === 0 ? 120_000 : 0,
        fraisMensuelsBasEnCentimes: 4_500 + 5_000 * i,
        fraisMensuelsHautEnCentimes: 9_000 + 10_000 * i,
        // De vraies phrases, jusqu'à 40 caractères : une largeur de lettres réaliste.
        inclus: [
          'Maintenance, mises à jour et sauvegardes',
          'Assistance par téléphone et par e-mail',
          'Formation de l’équipe au nouvel outil',
        ],
        limites: [
          'Dépend de la connexion internet du site',
          'Matériel à renouveler tous les cinq ans',
          'Mise en service sous trois à quatre mois',
        ],
      })),
    },
  });
  expect(revision.ok()).toBe(true);
  return id;
};

/** Un petit diagnostic réaliste : deux processus aux noms courts, deux options, couleur et logo. */
const preparerUnPetitDiagnostic = async (requete: APIRequestContext): Promise<string> => {
  const prospect = { nom: 'Cabinet Moreau', secteur: 'Expertise comptable', effectifTotal: 1 };
  const ouverture = await requete.post('/api/diagnostics', { data: prospect });
  const { id } = z.object({ id: z.string() }).parse(await ouverture.json());
  const outil = (nom: string, categorie: string, acces: string) => ({ nom, categorie, acces });
  const revision = await requete.put(`/api/diagnostics/${id}`, {
    data: {
      versionAttendue: 1,
      prospect,
      hypotheses: { joursTravaillesParAn: 228, heuresAnnuellesTempsPlein: 1_607 },
      processus: [
        {
          nom: 'Relances des impayés',
          dureeUnitaireEnSecondes: 600,
          frequence: { nombre: 6, periode: 'jour' },
          personnes: 1,
          tauxBas: 60,
          tauxHaut: 85,
          coutHoraire: { kind: 'Direct', centimesParHeure: 3_800 },
          profil: {
            nature: 'relance',
            source: outil('Pennylane', 'comptabilite', 'api'),
            cible: outil('Outlook', 'messagerie', 'email'),
            donnees: 'structurees',
            decisionHumaine: 'aucune',
          },
        },
        {
          nom: 'Saisie des factures',
          dureeUnitaireEnSecondes: 240,
          frequence: { nombre: 20, periode: 'jour' },
          personnes: 2,
          tauxBas: 70,
          tauxHaut: 90,
          coutHoraire: { kind: 'Direct', centimesParHeure: 3_800 },
          profil: {
            nature: 'saisie',
            source: outil('Outlook', 'messagerie', 'email'),
            cible: outil('Pennylane', 'comptabilite', 'api'),
            donnees: 'documents',
            decisionHumaine: 'ponctuelle',
          },
        },
      ],
      theme: { couleur: '#0b6e4f', logo: LOGO },
      options: ['Au bureau', 'Dans le cloud'].map((nom, i) => ({
        nom,
        miseEnPlaceEnCentimes: 250_000,
        materielEnCentimes: i === 0 ? 120_000 : 0,
        fraisMensuelsBasEnCentimes: 4_500 + 5_000 * i,
        fraisMensuelsHautEnCentimes: 9_000 + 10_000 * i,
        inclus: ['Maintenance et sauvegardes'],
        limites: ['Abonnement mensuel'],
      })),
    },
  });
  expect(revision.ok()).toBe(true);
  return id;
};

const THEMES = ['atlas', 'nuit', 'marque'] as const;
const DIAGNOSTICS = [
  ['petit', preparerUnPetitDiagnostic],
  ['chargé', preparerUnDiagnosticCharge],
] as const;

/**
 * Les diapositives qui débordent du cadre 16:9, ou dont le contenu arrive à moins de 10 % de la
 * hauteur du bas : les polices varient d'un système à l'autre (Windows, le Linux de la CI), une
 * diapositive trop juste sur une machine déborde sur une autre. Chaque élément du contenu est
 * mesuré, pas seulement le dernier : un graphe, une légende ou une étiquette de courbe peuvent
 * passer sous le pied de page sans faire déborder leur parent.
 */
const diapositivesTropPleines = async (
  page: Page,
  selecteur = '.impression .diapositive',
  partDeReserve = 0.1,
) => {
  // Mesurer avec la police embarquée, pas avec celle de remplacement affichée pendant son chargement.
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  return page.locator(selecteur).evaluateAll(
    (diapositives, part) =>
      diapositives.flatMap((d, numero) => {
        const deborde = (e: Element) =>
          e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1;
        // 10 % : l'écart mesuré entre les polices de Windows et celles du Linux de la CI.
        const reserve = part * d.getBoundingClientRect().height;
        const hors = (cadre: Element, marge: number) => {
          const c = cadre.getBoundingClientRect();
          return [...cadre.querySelectorAll('*')].filter((e) => {
            const r = e.getBoundingClientRect();
            // Un élément masqué (légende propre à un autre thème) n'a pas de boîte.
            if (r.width === 0 && r.height === 0) return false;
            return (
              r.bottom > c.bottom - marge + 0.5 || r.right > c.right + 1 || r.left < c.left - 1
            );
          });
        };
        const contenus = [...d.querySelectorAll('.contenu-de-diapositive')];
        const fautes = [
          ...[d, ...contenus]
            .filter(deborde)
            .map((e) => `déborde : ${e.getAttribute('class') ?? ''}`),
          // La page de titre n'a pas de pied de page : tout doit tenir dans la diapositive.
          ...(contenus.length === 0 ? hors(d, 0) : contenus.flatMap((c) => hors(c, reserve))).map(
            (e) =>
              `trop bas : ${e.tagName} ${e.getAttribute('class') ?? ''} « ${e.textContent.slice(0, 40)} »`,
          ),
        ];
        return fautes.length === 0
          ? []
          : [
              `${String(numero + 1)} (${d.getAttribute('class') ?? ''}) : ${fautes.slice(0, 3).join(' ; ')}`,
            ];
      }),
    partDeReserve,
  );
};

test('un deck chargé se présente au clavier, de la première à la dernière diapositive', async ({
  page,
  request,
}) => {
  const id = await preparerUnDiagnosticCharge(request);
  await page.goto(`/#/diagnostics/${id}/presentation?public=technique&duree=complete`);
  const apercu = page.getByRole('list', { name: 'Aperçu des diapositives' }).getByRole('button');
  // count() n'attend pas : sans cette attente, une machine chargée compte un aperçu encore vide.
  await expect(apercu.first()).toBeVisible();
  const nombre = await apercu.count();
  expect(nombre).toBeGreaterThan(15);

  await page.keyboard.press('Enter');
  const compteur = page.locator('.scene .compteur');
  await expect(compteur).toHaveText(`1 / ${String(nombre)}`);
  for (let i = 1; i < nombre; i++) await page.keyboard.press('ArrowRight');
  await expect(compteur).toHaveText(`${String(nombre)} / ${String(nombre)}`);
  await expect(page.locator('.scene .diapositive')).toContainText('Hypothèses de calcul');
});

for (const [nomDuDiagnostic, preparer] of DIAGNOSTICS) {
  for (const theme of THEMES) {
    for (const publicVise of ['dirigeant', 'technique'] as const) {
      test(`rien ne déborde ni n’est trop juste (diagnostic ${nomDuDiagnostic}, thème ${theme}, public ${publicVise})`, async ({
        page,
        request,
      }) => {
        const id = await preparer(request);
        await page.goto(
          `/#/diagnostics/${id}/presentation?public=${publicVise}&duree=complete&theme=${theme}`,
        );
        await expect(page.getByRole('heading', { name: /^Présenter/ })).toBeVisible();
        await expect(
          page.locator(`.impression .diapositive.theme-${theme}`).first(),
        ).toBeAttached();
        await page.emulateMedia({ media: 'print' });

        expect(await diapositivesTropPleines(page)).toStrictEqual([]);
      });
    }
  }
}

/** Les diapositives réduites (aperçu, vue présentateur) dont le contenu déborde de leur cadre. */
const reductionsQuiDebordent = (page: Page, selecteur: string) =>
  page.locator(selecteur).evaluateAll((diapositives) =>
    diapositives
      .filter((d) => {
        const deborde = (e: Element) =>
          e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1;
        return [d, ...d.querySelectorAll('.contenu-de-diapositive')].some(deborde);
      })
      .map((d) => d.getAttribute('class') ?? ''),
  );

for (const theme of THEMES) {
  test(`les miniatures sont de vraies réductions : rien ne déborde de son cadre (thème ${theme})`, async ({
    page,
    request,
  }) => {
    // Les tailles en cqw doivent se mesurer sur la diapositive, pas sur la fenêtre : sinon, le
    // texte d'une miniature est aussi grand qu'en plein écran.
    const id = await preparerUnDiagnosticCharge(request);
    await page.goto(
      `/#/diagnostics/${id}/presentation?public=technique&duree=complete&theme=${theme}`,
    );
    await expect(page.getByRole('heading', { name: /^Présenter/ })).toBeVisible();
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    expect(await reductionsQuiDebordent(page, '.apercu .diapositive')).toStrictEqual([]);
    // Réduites à 270 pixels, les polices s'arrondissent : rien ne doit passer sous le pied de page,
    // mais la réserve de 10 % est celle du plein écran et du PDF, vérifiée plus haut.
    expect(await diapositivesTropPleines(page, '.apercu .diapositive', 0)).toStrictEqual([]);

    await page.goto(
      `/#/diagnostics/${id}/presentateur?public=technique&duree=complete&theme=${theme}`,
    );
    await expect(page.getByRole('region', { name: 'Diapositive suivante' })).toBeVisible();
    await expect(page.locator(`.vues .diapositive.theme-${theme}`).first()).toBeVisible();
    expect(await reductionsQuiDebordent(page, '.vues .diapositive')).toStrictEqual([]);
  });

  test(`le PDF contient une page par diapositive, et aucune note du présentateur (thème ${theme})`, async ({
    page,
    request,
  }) => {
    const id = await preparerUnDiagnosticCharge(request);
    await page.goto(
      `/#/diagnostics/${id}/presentation?public=dirigeant&duree=complete&theme=${theme}`,
    );
    await expect(page.getByRole('heading', { name: /^Présenter/ })).toBeVisible();
    const nombre = await page.locator('.impression .diapositive').count();

    await page.emulateMedia({ media: 'print' });
    // Les notes : alertes de cohérence, couleur assombrie, méthode de calcul.
    for (const note of ['À vérifier', 'a été assombrie', 'Gains cumulés =', 'Coût par heure']) {
      await expect(page.locator('.impression')).not.toContainText(note);
    }
    const pdf = (await page.pdf({ preferCSSPageSize: true, printBackground: true })).toString(
      'latin1',
    );

    expect(pdf.match(/\/Type\s*\/Page(?!s)/g)).toHaveLength(nombre);
  });
}

test('le thème choisi au lancement est retenu dans l’adresse, et la diffusion le suit', async ({
  page,
  request,
}) => {
  const id = await preparerUnPetitDiagnostic(request);
  await page.goto(`/#/diagnostics/${id}/presentation?public=dirigeant&duree=courte`);
  await page.getByLabel('Thème').selectOption('nuit');

  await expect(page).toHaveURL(/theme=nuit/);
  await page.getByRole('button', { name: 'Présenter en plein écran' }).click();
  await expect(page.locator('.scene .diapositive')).toHaveClass(/theme-nuit/);
});

/** Les animations en cours sous un élément, et l'instant où la dernière se termine. */
const animationsSous = (page: Page, selecteur: string) =>
  page.locator(selecteur).evaluate((e) => {
    const animations = e.getAnimations({ subtree: true });
    return {
      nombre: animations.length,
      fin: Math.max(0, ...animations.map((a) => Number(a.effect?.getComputedTiming().endTime))),
    };
  });

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`l’apparition animée : en plein écran seulement, en moins d’une seconde (mouvement : ${reducedMotion})`, async ({
    page,
    request,
  }) => {
    await page.emulateMedia({ reducedMotion });
    const id = await preparerUnPetitDiagnostic(request);
    await page.goto(`/#/diagnostics/${id}/presentation?public=technique&duree=complete`);
    await expect(page.getByRole('heading', { name: /^Présenter/ })).toBeVisible();

    // Jamais dans les miniatures ni dans le PDF.
    expect(await animationsSous(page, '.apercu')).toStrictEqual({ nombre: 0, fin: 0 });
    expect(await animationsSous(page, '.impression')).toStrictEqual({ nombre: 0, fin: 0 });

    await page.keyboard.press('Enter');
    // Le coût caché : la gaufre apparaît semaine par semaine.
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    const enDiffusion = await animationsSous(page, '.scene');
    if (reducedMotion === 'reduce') {
      expect(enDiffusion.nombre).toBe(0);
    } else {
      expect(enDiffusion.nombre).toBeGreaterThan(0);
      expect(enDiffusion.fin).toBeLessThan(1_000);
    }
  });
}
