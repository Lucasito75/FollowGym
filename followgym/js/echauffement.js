// Échauffement de 8 minutes, adapté au type de séance et au lieu.
// Uniquement les mouvements à faire : pas de séries, de répétitions ni de repos.

import { EXERCICES, avecCharge, groupeDe } from './exercices.js';

export const MINUTES_ECHAUFFEMENT = 8;

const CARDIO = {
  haut: { salle: 'Vélo elliptique, en poussant et tirant avec les bras', maison: 'Marche active sur place, avec de grands mouvements de bras' },
  bas: { salle: 'Marche rapide sur tapis, légèrement en pente', maison: 'Montées de genoux tranquilles' }
};

const MOUVEMENTS = {
  haut: ['Cercles de bras, dans les deux sens', 'Rotations du haut du dos', 'Montées et descentes des omoplates contre un mur', 'Pompes contre un mur'],
  poussee: ['Cercles de bras, dans les deux sens', 'Rotations externes des épaules, coudes au corps', 'Ouvertures de poitrine, bras tendus', 'Pompes contre un mur'],
  tirage: ['Rotations du haut du dos', 'Dos rond puis dos creux, à quatre pattes', 'Serrages d\'omoplates, bras le long du corps', 'Cercles de bras, dans les deux sens'],
  bas: ['Balancements de jambes, avant et côté', 'Rotations de hanches', 'Squats lents sans charge', 'Pont fessier au sol'],
  jambes: ['Balancements de jambes, avant et côté', 'Flexions de chevilles, genou vers l\'avant', 'Squats lents sans charge', 'Pont fessier au sol']
};

// Séance libre : l'échauffement suit le groupe le plus présent.
function typeLibre(ids) {
  const groupes = ids.map((id) => groupeDe(EXERCICES.get(id)));
  const nombre = (groupe) => groupes.filter((g) => g === groupe).length;
  const [principal] = [...groupes].sort((a, b) => nombre(b) - nombre(a));
  return principal === 'abdos' ? 'haut' : principal;
}

// cle : par exemple « poussee_a », ou « libre ». ids : exercices de la séance, dans l'ordre.
export function echauffement(cle, lieu, ids) {
  const type = cle === 'libre' ? typeLibre(ids) : cle.replace(/_[ab]$/, '');
  const zone = ['bas', 'jambes'].includes(type) ? 'bas' : 'haut';
  const premier = EXERCICES.get(ids[0]);
  return [
    CARDIO[zone][lieu],
    ...MOUVEMENTS[type],
    `${premier.nom}, ${avecCharge(premier) ? 'avec une charge très légère' : 'lentement et sans forcer'}`
  ];
}
