// Séances libres : composées par l'utilisateur et gardées pour plus tard.
// Elles sont rangées dans les réglages, sous la clé « seancesLibres ».

import { ecrireReglage, lireReglage } from './db.js';
import { EXERCICES, avecCharge } from './exercices.js';

export const MAX_EXERCICES_LIBRES = 12;
export const MAX_NOM = 40;
export const NOM_PAR_DEFAUT = 'Séance libre';

// Une séance libre vaut { id, nom, lieu, exercices: [ids] }.
export function seanceLibreCorrecte(s) {
  return Boolean(s) && typeof s.id === 'string' && s.id !== ''
    && typeof s.nom === 'string' && s.nom.trim() !== '' && s.nom.length <= MAX_NOM
    && ['salle', 'maison'].includes(s.lieu)
    && Array.isArray(s.exercices)
    && s.exercices.length > 0 && s.exercices.length <= MAX_EXERCICES_LIBRES
    && new Set(s.exercices).size === s.exercices.length
    && s.exercices.every((id) => EXERCICES.has(id) && (s.lieu === 'salle' || !avecCharge(EXERCICES.get(id))));
}

export async function lireSeancesLibres() {
  return (await lireReglage('seancesLibres')) || [];
}

// Ajoute la séance, ou remplace celle qui a le même id.
export async function garderSeanceLibre(seance) {
  const liste = await lireSeancesLibres();
  const place = liste.findIndex((s) => s.id === seance.id);
  await ecrireReglage('seancesLibres', place < 0 ? [...liste, seance] : liste.with(place, seance));
}

export async function supprimerSeanceLibre(id) {
  await ecrireReglage('seancesLibres', (await lireSeancesLibres()).filter((s) => s.id !== id));
}
