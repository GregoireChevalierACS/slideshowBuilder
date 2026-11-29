import { createHash } from 'node:crypto';

/**
 * L'empreinte SHA-256 (64 chiffres hexadécimaux) d'un logo : son identifiant dans le stock. Deux
 * versions qui portent le même logo désignent la même ligne, qui n'est donc écrite qu'une fois.
 */
export const empreinteDuLogo = (urlDeDonnees: string): string =>
  createHash('sha256').update(urlDeDonnees, 'utf8').digest('hex');
