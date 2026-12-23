// Surcharge progressive : décide de la charge et des répétitions de la prochaine séance.
// Ce fichier ne fait que des calculs, vérifiés dans tests/tests.js.

import { EXERCICES, MATERIELS, avecCharge } from './exercices.js';
import { MAX_REPETITIONS_RM, estimerRM } from './calculs.js';

export const REUSSITES_AVANT_HAUSSE = 3;
export const ECHECS_AVANT_BAISSE = 2;
export const JOURS_DE_PAUSE = 14;
const BAISSE = 0.10;
const HAUSSE = { haut: 0.025, bas: 0.05 };
const MUSCLES_DU_BAS = ['quadriceps', 'ischios', 'fessiers', 'mollets'];
const MAX_REPETITIONS_CORPS = 30;

// Au poids du corps, de la variante la plus facile à la plus difficile.
const VARIANTES = [
  ['pompes_genoux', 'pompes', 'pompes_pieds_sureleves'],
  ['pompes_mains_surelevees', 'pompes_larges'],
  ['superman', 'nageur'],
  ['pompes_piquees', 'pompes_piquees_surelevees'],
  ['pompes_serrees_genoux', 'pompes_serrees'],
  ['squat', 'fentes', 'squat_bulgare'],
  ['pont_talons', 'curl_glisse'],
  ['pont_fessier', 'pont_une_jambe'],
  ['mollets_sol', 'mollets_une_jambe'],
  ['crunch', 'bicyclette', 'releve_jambes']
];

// sens : 1 pour une variante plus difficile, -1 pour une plus facile.
export function variante(exerciceId, sens) {
  const suite = VARIANTES.find((v) => v.includes(exerciceId));
  return suite?.[suite.indexOf(exerciceId) + sens] ?? null;
}

// « crans » contient les crans modifiés par l'utilisateur, par exercice.
export function cranDe(exercice, crans = {}) {
  return crans[exercice.id] ?? MATERIELS[exercice.materiel].cran;
}

const arrondi = (nombre) => Math.round(nombre * 100) / 100;

// Ajoute ou retire une part de la charge, par crans entiers et d'au moins un cran.
function ajuster(charge, part, exercice, cran) {
  const nombre = Math.max(1, Math.round((charge * Math.abs(part)) / cran));
  const nouvelle = charge + Math.sign(part) * nombre * cran;
  // Une charge déjà sous le minimum habituel, choisie par l'utilisateur, est conservée.
  const minimum = Math.min(charge, MATERIELS[exercice.materiel].minimum);
  return arrondi(Math.max(minimum, nouvelle));
}

// Charge et répétitions à viser aujourd'hui pour un exercice.
// charge vaut null au poids du corps, ou si elle reste à trouver.
export function objectifDuJour(ligne, prescription, crans, maintenant) {
  const exercice = EXERCICES.get(prescription.exerciceId);
  const plafond = avecCharge(exercice) ? prescription.repetitionsMax : MAX_REPETITIONS_CORPS;
  const repetitions = Math.min(plafond,
    Math.max(prescription.repetitionsMin, ligne?.objectifRepetitions ?? 0));

  if (!avecCharge(exercice) || !ligne) return { charge: null, repetitions, reprise: false };

  const jours = ligne.derniere ? (maintenant - new Date(ligne.derniere)) / 86400000 : 0;
  if (jours > JOURS_DE_PAUSE) {
    return {
      charge: ajuster(ligne.charge, -BAISSE, exercice, cranDe(exercice, crans)),
      repetitions: prescription.repetitionsMin,
      reprise: true
    };
  }
  return { charge: ligne.charge, repetitions, reprise: false };
}

// Pendant la recherche de charge : quelle charge pour la série suivante ?
export function chargeSuivante(charge, repetitions, prescription, crans) {
  const exercice = EXERCICES.get(prescription.exerciceId);
  const cran = cranDe(exercice, crans);
  if (repetitions >= prescription.repetitionsMax) return ajuster(charge, BAISSE, exercice, cran);
  if (repetitions < prescription.repetitionsMin) return ajuster(charge, -BAISSE, exercice, cran);
  return charge;
}

// Décide de la suite pour un exercice terminé.
// series : [{ charge, repetitions }]. Renvoie { action, raison, ligne, remplacant }.
// action : trouver, augmenter, garder, baisser ou variante.
export function decider({ ligne, prescription, series, crans, date }) {
  const exercice = EXERCICES.get(prescription.exerciceId);
  const { repetitionsMin: bas, repetitionsMax: haut } = prescription;
  const charges = avecCharge(exercice);
  const cran = cranDe(exercice, crans);
  const nouvelle = {
    ...ligne,
    exerciceId: exercice.id,
    derniere: date.toISOString(),
    ...(charges ? meilleurRM(ligne, series) : { rm: null, charge: null })
  };

  // Première fois avec une charge : on retient la plus lourde qui respecte la fourchette.
  if (charges && !ligne) {
    const bonnes = series.filter((s) => s.repetitions >= bas).map((s) => s.charge);
    const charge = bonnes.length
      ? Math.max(...bonnes)
      : ajuster(Math.min(...series.map((s) => s.charge)), -BAISSE, exercice, cran);
    return {
      action: 'trouver',
      raison: 'Ta charge de travail est trouvée. La suite s\'adaptera à tes résultats.',
      ligne: { ...nouvelle, charge, objectifRepetitions: bas, reussites: 0, echecs: 0 }
    };
  }

  // La charge la plus légère utilisée sert de référence : c'est le choix le plus prudent.
  const charge = charges ? Math.min(...series.map((s) => s.charge)) : null;
  const memeCharge = !charges || charge === ligne.charge;
  const plusFaible = Math.min(...series.map((s) => s.repetitions));
  const complet = series.length >= prescription.series;
  const sousMinimum = series.filter((s) => s.repetitions < bas).length;

  if (complet && plusFaible >= haut) {
    const reussites = (memeCharge ? ligne?.reussites ?? 0 : 0) + 1;
    if (reussites < REUSSITES_AVANT_HAUSSE) {
      return {
        action: 'garder',
        raison: `Objectif atteint ${reussites} fois sur ${REUSSITES_AVANT_HAUSSE}. Refais pareil pour ${charges ? 'augmenter la charge' : 'passer à plus difficile'}.`,
        ligne: { ...nouvelle, charge, objectifRepetitions: haut, reussites, echecs: 0 }
      };
    }
    if (charges) {
      const part = MUSCLES_DU_BAS.includes(exercice.muscle) ? HAUSSE.bas : HAUSSE.haut;
      return {
        action: 'augmenter',
        raison: `${REUSSITES_AVANT_HAUSSE} séances réussies de suite. Tu repars à ${bas} répétitions avec plus lourd.`,
        ligne: { ...nouvelle, charge: ajuster(charge, part, exercice, cran), objectifRepetitions: bas, reussites: 0, echecs: 0 }
      };
    }
    const remplacant = variante(exercice.id, 1);
    if (remplacant) {
      return {
        action: 'variante',
        raison: `${REUSSITES_AVANT_HAUSSE} séances réussies de suite. Passe à une variante plus difficile.`,
        remplacant,
        ligne: { ...nouvelle, objectifRepetitions: haut, reussites: 0, echecs: 0 }
      };
    }
    // Plus de variante : on continue d'ajouter des répétitions.
    const viser = Math.min(MAX_REPETITIONS_CORPS, plusFaible + 1);
    return {
      action: 'garder',
      raison: `Tu maîtrises la variante la plus difficile. Vise ${viser} répétitions.`,
      ligne: { ...nouvelle, objectifRepetitions: viser, reussites: REUSSITES_AVANT_HAUSSE, echecs: 0 }
    };
  }

  // Une seule série un peu courte arrive avec la fatigue : il en faut deux pour un échec.
  if (sousMinimum >= Math.min(2, prescription.series)) {
    const echecs = (memeCharge ? ligne?.echecs ?? 0 : 0) + 1;
    const suite = { ...nouvelle, charge, objectifRepetitions: bas, reussites: 0, echecs };
    if (echecs >= ECHECS_AVANT_BAISSE) {
      if (charges) {
        const moins = ajuster(charge, -BAISSE, exercice, cran);
        if (moins < charge) {
          return {
            action: 'baisser',
            raison: `Moins de ${bas} répétitions, deux séances de suite. On allège pour mieux repartir.`,
            ligne: { ...suite, charge: moins, echecs: 0 }
          };
        }
      } else if (variante(exercice.id, -1)) {
        return {
          action: 'variante',
          raison: `Moins de ${bas} répétitions, deux séances de suite. Passe à une variante plus facile.`,
          remplacant: variante(exercice.id, -1),
          ligne: { ...suite, echecs: 0 }
        };
      }
    }
    return { action: 'garder', raison: `Plusieurs séries sous ${bas} répétitions. Garde ce niveau et réessaie.`, ligne: suite };
  }

  const viser = Math.min(haut, Math.max(bas, plusFaible + 1));
  return {
    action: 'garder',
    raison: complet
      ? `Vise ${viser} répétitions par série la prochaine fois.`
      : 'Toutes les séries n\'ont pas été faites. Garde ce niveau.',
    ligne: { ...nouvelle, charge, objectifRepetitions: viser, reussites: 0, echecs: 0 }
  };
}

// Garde le meilleur RM estimé. Au-delà de 12 répétitions, on compte 12, par prudence.
function meilleurRM(ligne, series) {
  let meilleur = ligne
    ? { rm: ligne.rm, essaiCharge: ligne.essaiCharge, essaiRepetitions: ligne.essaiRepetitions }
    : { rm: 0 };
  for (const { charge, repetitions } of series) {
    const essaiRepetitions = Math.max(1, Math.min(MAX_REPETITIONS_RM, repetitions));
    const rm = Math.round(estimerRM(charge, essaiRepetitions) * 10) / 10;
    if (rm > meilleur.rm) meilleur = { rm, essaiCharge: charge, essaiRepetitions };
  }
  return meilleur;
}
