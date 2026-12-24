// Bilan d'une séance : kilos soulevés, durée et calories.
// Ce fichier ne fait que des calculs, vérifiés dans tests/tests.js.

import { EXERCICES, avecCharge } from './exercices.js';

const MINUTE = 60000;
// Au-delà, l'app était fermée ou la séance en pause : on ne compte pas le reste.
const ECART_MAX = 15 * MINUTE;

// Intensité (MET), d'après le Compendium of Physical Activities 2024.
// Elle vaut pour l'effort et les repos ensemble.
const MET = { echauffement: 3.5, lourd: 6, jambes: 5, charge: 3.5, corps: 3 };
const MUSCLES_DES_JAMBES = ['quadriceps', 'ischios', 'fessiers'];
const REPETITIONS_LOURDES = 6;

export function metDe(exercice, prescription) {
  if (!avecCharge(exercice)) return MET.corps;
  if (exercice.principal && prescription?.repetitionsMax <= REPETITIONS_LOURDES) return MET.lourd;
  if (exercice.principal && MUSCLES_DES_JAMBES.includes(exercice.muscle)) return MET.jambes;
  return MET.charge;
}

// Dépense au repos en kcal par jour (formule de Mifflin-St Jeor).
// Elle ajoute 5 pour un homme et retire 161 pour une femme. L'app ne demande pas
// le sexe : elle prend le milieu, soit un écart de 83 kcal par jour au plus.
export function depenseRepos({ poids, taille, age }) {
  return 10 * poids + 6.25 * taille - 5 * age - 78;
}

// La charge saisie est celle d'UN haltère. On en tient un dans chaque main,
// ou un seul mais de chaque côté, sauf pour l'extension derrière la nuque.
export function kilosDe({ exerciceId, chargeRealisee, repetitionsRealisees }) {
  const double = EXERCICES.get(exerciceId).materiel === 'halteres' && exerciceId !== 'extension_nuque';
  return (chargeRealisee ?? 0) * repetitionsRealisees * (double ? 2 : 1);
}

// Renvoie { kilos, minutes, kcal, series, repetitions, repetitionsCorps }.
export function calculerBilan(seance, series, profil) {
  const parMinute = depenseRepos(seance.morpho ?? profil) / 1440;
  const ordre = [...series].sort((a, b) => a.valideeLe.localeCompare(b.valideeLe));
  const borner = (ecart) => Math.min(ECART_MAX, Math.max(0, ecart)) / MINUTE;

  let avant = Date.parse(seance.debut);
  let minutes = 0;
  let kcal = 0;
  ordre.forEach((serie, i) => {
    const temps = borner(Date.parse(serie.valideeLe) - avant);
    avant = Date.parse(serie.valideeLe);
    // Avant la première série, c'est surtout l'échauffement.
    const met = i === 0 ? MET.echauffement
      : metDe(EXERCICES.get(serie.exerciceId), seance.exercices.find((e) => e.exerciceId === serie.exerciceId));
    minutes += temps;
    kcal += met * parMinute * temps;
  });
  if (seance.fin) minutes += borner(Date.parse(seance.fin) - avant);

  const corps = series.filter((s) => s.chargeRealisee === null);
  const total = (liste) => liste.reduce((somme, s) => somme + s.repetitionsRealisees, 0);
  return {
    kilos: Math.round(series.reduce((somme, s) => somme + kilosDe(s), 0)),
    minutes: Math.max(1, Math.round(minutes)),
    kcal: Math.round(kcal),
    series: series.length,
    repetitions: total(series),
    repetitionsCorps: total(corps)
  };
}
