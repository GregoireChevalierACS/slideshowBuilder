import type { DureeDePresentation, PublicVise } from '@slideshow/domain';
import { useEffect, useState } from 'react';
import { THEMES_DU_DECK, type ThemeDuDeck } from './presentation/themes.js';

/** Ce qui détermine le deck présenté. Sans version : la dernière enregistrée. */
export interface ReglagesDePresentation {
  readonly public: PublicVise;
  readonly duree: DureeDePresentation;
  /** L'habillage du deck : la vue présentateur et le PDF suivent le même. */
  readonly theme: ThemeDuDeck;
  readonly version?: number;
}

export type Route =
  | { readonly ecran: 'accueil' }
  | { readonly ecran: 'parametres' }
  | { readonly ecran: 'entretien'; readonly id: string }
  | {
      readonly ecran: 'presentation';
      readonly id: string;
      readonly reglages: ReglagesDePresentation;
    }
  | {
      readonly ecran: 'presentateur';
      readonly id: string;
      readonly reglages: ReglagesDePresentation;
    };

const PUBLICS: readonly PublicVise[] = ['dirigeant', 'technique'];
const DUREES: readonly DureeDePresentation[] = ['courte', 'complete'];
const THEMES: readonly ThemeDuDeck[] = THEMES_DU_DECK.map(([theme]) => theme);

const parmi = <V extends string>(choix: readonly V[], valeur: string | null, defaut: V): V =>
  choix.find((c) => c === valeur) ?? defaut;

/** Des réglages absents ou invalides prennent les valeurs par défaut, sans erreur. */
const lireLesReglages = (requete: string): ReglagesDePresentation => {
  const parametres = new URLSearchParams(requete);
  const version = Number(parametres.get('version'));
  return {
    public: parmi(PUBLICS, parametres.get('public'), 'dirigeant'),
    duree: parmi(DUREES, parametres.get('duree'), 'complete'),
    theme: parmi(THEMES, parametres.get('theme'), 'atlas'),
    ...(Number.isInteger(version) && version >= 1 ? { version } : {}),
  };
};

const ecrireLesReglages = ({ public: publicVise, duree, theme, version }: ReglagesDePresentation) =>
  new URLSearchParams({
    public: publicVise,
    duree,
    theme,
    ...(version === undefined ? {} : { version: String(version) }),
  }).toString();

/** Une ancre tapée ou collée à la main peut être mal encodée (« %E0 ») : elle mène à l'accueil. */
const decoder = (texte: string): string | undefined => {
  try {
    return decodeURIComponent(texte);
  } catch {
    return undefined;
  }
};

/** Navigation par l'ancre de l'URL : aucun routeur à configurer côté serveur. */
export const lireLaRoute = (ancre: string): Route => {
  const [chemin = '', requete = ''] = ancre.replace(/^#/, '').split('?');
  if (chemin === '/parametres') return { ecran: 'parametres' };
  const [, id, ecran] =
    /^\/diagnostics\/([^/]+)(?:\/(presentation|presentateur))?$/.exec(chemin) ?? [];
  const identifiant = id === undefined ? undefined : decoder(id);
  if (identifiant === undefined) return { ecran: 'accueil' };
  if (ecran === undefined) return { ecran: 'entretien', id: identifiant };
  return {
    ecran: ecran === 'presentation' ? 'presentation' : 'presentateur',
    id: identifiant,
    reglages: lireLesReglages(requete),
  };
};

export const lienVers = (route: Route): string => {
  switch (route.ecran) {
    case 'accueil':
      return '#/';
    case 'parametres':
      return '#/parametres';
    case 'entretien':
      return `#/diagnostics/${encodeURIComponent(route.id)}`;
    case 'presentation':
    case 'presentateur':
      return `#/diagnostics/${encodeURIComponent(route.id)}/${route.ecran}?${ecrireLesReglages(route.reglages)}`;
  }
};

export const naviguer = (route: Route): void => {
  window.location.hash = lienVers(route);
};

export const useRoute = (): Route => {
  const [route, setRoute] = useState(() => lireLaRoute(window.location.hash));
  useEffect(() => {
    const suivre = () => {
      setRoute(lireLaRoute(window.location.hash));
    };
    window.addEventListener('hashchange', suivre);
    return () => {
      window.removeEventListener('hashchange', suivre);
    };
  }, []);
  return route;
};
