// La gaufre du coût caché : l'année d'une personne en 52 semaines, chaque case colorée par le
// processus qui l'occupe. Mise en page calculée ici, testée, puis simplement dessinée.

const SEMAINES_PAR_AN = 52;
const SECONDES_PAR_HEURE = 3_600;
/** Plusieurs personnes : deux lignes de 26 semaines chacune. */
const COLONNES_PAR_PERSONNE = 26;
/** Au-delà de six personnes, une case vaut plusieurs semaines : la gaufre garde une taille lisible. */
const PERSONNES_MAXIMALES = 6;

export interface PartDeLaGaufre {
  readonly numero: number;
  readonly secondes: number;
}

export interface Gaufre {
  readonly colonnes: number;
  readonly lignes: number;
  /** 1 d'ordinaire ; plus quand il faudrait plus de six années d'une personne. */
  readonly semainesParCase: number;
  /** Le numéro du processus de chaque case, dans l'ordre de lecture ; `undefined` : case libre. */
  readonly cases: readonly (number | undefined)[];
  /** Le temps total, en semaines d'une personne, non arrondi. */
  readonly semaines: number;
}

/** Arrondit chaque part à l'entier en gardant le total : les plus grands restes l'emportent. */
const arrondirAuxPlusGrandsRestes = (
  parts: readonly { readonly numero: number; readonly valeur: number }[],
): { readonly numero: number; readonly cases: number }[] => {
  const total = Math.round(parts.reduce((somme, { valeur }) => somme + valeur, 0));
  const manque = total - parts.reduce((somme, { valeur }) => somme + Math.floor(valeur), 0);
  const servies = new Set(
    [...parts]
      // À reste égal, le premier processus saisi l'emporte : le résultat ne dépend que de l'entrée.
      .sort(
        (a, b) =>
          b.valeur - Math.floor(b.valeur) - (a.valeur - Math.floor(a.valeur)) ||
          a.numero - b.numero,
      )
      .slice(0, manque)
      .map(({ numero }) => numero),
  );
  return parts.map(({ numero, valeur }) => ({
    numero,
    cases: Math.floor(valeur) + (servies.has(numero) ? 1 : 0),
  }));
};

/**
 * Une personne : 13 colonnes sur 4 lignes, comme un calendrier. Plusieurs : deux lignes de 26
 * semaines par personne. Plus de six : chaque case vaut plusieurs semaines.
 */
export const disposerLaGaufre = (
  parts: readonly PartDeLaGaufre[],
  heuresAnnuellesTempsPlein: number,
): Gaufre => {
  const enSemaines = parts.map(({ numero, secondes }) => ({
    numero,
    valeur: (secondes / SECONDES_PAR_HEURE / heuresAnnuellesTempsPlein) * SEMAINES_PAR_AN,
  }));
  const semaines = enSemaines.reduce((somme, { valeur }) => somme + valeur, 0);
  const personnes = Math.ceil(Math.round(semaines) / SEMAINES_PAR_AN);
  const semainesParCase = Math.max(1, Math.ceil(personnes / PERSONNES_MAXIMALES));
  const unePersonne = personnes <= 1;
  const colonnes = unePersonne ? 13 : COLONNES_PAR_PERSONNE;
  const lignes = unePersonne ? 4 : 2 * Math.ceil(personnes / semainesParCase);
  const remplies = arrondirAuxPlusGrandsRestes(
    enSemaines.map(({ numero, valeur }) => ({ numero, valeur: valeur / semainesParCase })),
  ).flatMap(({ numero, cases }) => Array.from({ length: cases }, () => numero));
  return {
    colonnes,
    lignes,
    semainesParCase,
    cases: Array.from({ length: colonnes * lignes }, (_, k) => remplies[k]),
    semaines,
  };
};
