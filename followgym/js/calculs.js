// Calculs de l'entraînement : RM, charges, séries et durée.
// Les réglages du coach sont regroupés ici pour être faciles à modifier.

import { MATERIELS, avecCharge } from './exercices.js';

// series : [minimum, maximum]. repetitions : [bas, haut] de la fourchette.
// pourcentage : part du RM pour la charge de départ.
// repos : secondes, pour un exercice principal puis pour un exercice d'isolation.
export const OBJECTIFS = {
  volume: { series: [3, 4], repetitions: [8, 12], pourcentage: 0.70, repos: [120, 90] },
  force: { series: [4, 5], repetitions: [3, 6], pourcentage: 0.80, repos: [180, 180] },
  endurance: { series: [2, 3], repetitions: [15, 20], pourcentage: 0.55, repos: [60, 45] }
};

export const MAX_REPETITIONS_RM = 12;
const SECONDES_PAR_REPETITION = 4;
const SECONDES_INSTALLATION = 90;

// Force : seuls les exercices principaux avec charge se travaillent très lourd.
// Les autres suivent les réglages du volume, plus doux pour les articulations.
export function reglesPour(objectif, exercice) {
  const lourd = exercice.principal && avecCharge(exercice);
  return OBJECTIFS[objectif === 'force' && !lourd ? 'volume' : objectif];
}

// RM estimé (formule d'Epley) : charge × (1 + répétitions ÷ 30).
export function estimerRM(charge, repetitions) {
  if (!(charge > 0) || !Number.isInteger(repetitions)
    || repetitions < 1 || repetitions > MAX_REPETITIONS_RM) return null;
  if (repetitions === 1) return charge;
  return charge * (1 + repetitions / 30);
}

// Arrondit au cran le plus proche, sans descendre sous la charge la plus légère.
export function arrondirCharge(charge, materiel) {
  const { cran, minimum } = MATERIELS[materiel];
  const arrondie = Math.round(charge / cran) * cran;
  return Math.max(minimum, Math.round(arrondie * 100) / 100);
}

// Charge de départ, en kg.
export function chargeDepart(rm, objectif, exercice) {
  return arrondirCharge(rm * reglesPour(objectif, exercice).pourcentage, exercice.materiel);
}

// Séries, répétitions et repos d'un exercice.
export function prescrire(exercice, objectif, niveau) {
  const regles = reglesPour(objectif, exercice);
  const [minimum, maximum] = regles.series;
  const complet = niveau === 'avance' || (niveau === 'intermediaire' && exercice.principal);
  return {
    exerciceId: exercice.id,
    series: complet ? maximum : minimum,
    repetitionsMin: regles.repetitions[0],
    repetitionsMax: regles.repetitions[1],
    repos: regles.repos[exercice.principal ? 0 : 1]
  };
}

// Repos choisi par l'utilisateur : pour cet exercice, sinon pour tous, sinon le conseil du coach.
// reglage : { defaut: secondes ou null, exercices: { id: secondes } }
export const PAS_REPOS = 15;
export const LIMITES_REPOS = [15, 600];

export function reposEffectif(prescription, reglage) {
  return reglage?.exercices?.[prescription.exerciceId] ?? reglage?.defaut ?? prescription.repos;
}

export function changerRepos(secondes, ecart) {
  return Math.min(LIMITES_REPOS[1], Math.max(LIMITES_REPOS[0], secondes + ecart));
}

// Durée estimée en minutes : installation, efforts et repos entre les séries.
export function dureeEstimee(exercices, reglageRepos) {
  const secondes = exercices.reduce((total, e) => total
    + SECONDES_INSTALLATION
    + e.series * e.repetitionsMax * SECONDES_PAR_REPETITION
    + (e.series - 1) * reposEffectif(e, reglageRepos), 0);
  return Math.round(secondes / 60);
}
