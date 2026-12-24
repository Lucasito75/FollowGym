// Ce qui est fait et prévu chaque jour, pour le calendrier et la semaine en cours.
// Ce fichier ne fait que des calculs, vérifiés dans tests/tests.js.

import { calculerBilan } from './bilan.js';
import { dateLocale } from './interface.js';
import { prochainesSeances, seancesRatees } from './programme.js';

const TEINTES = {
  poussee: 'rouge', haut: 'rouge', tirage: 'noir', bas: 'noir', jambes: 'acier'
};

// Couleur d'une séance, la même partout dans l'app. Une séance libre a la sienne.
export function teinteDe(cle) {
  return `teinte-${TEINTES[cle.split('_')[0]] ?? 'libre'}`;
}

// Nom assez court pour une case du calendrier : « Haut du corps A » devient « Haut A ».
export function nomCourt({ cle, nom }) {
  return cle === 'libre' ? 'Libre' : nom.replace(' du corps', '');
}

const decaler = (date, jours) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + jours);

export const lundiDe = (date) => decaler(date, 1 - (date.getDay() || 7));

// Une ligne par jour : { date, cle, aujourdhui, passe, faites, prevue, ratee }.
export function etatsJours({ debut, nombre, programme, jours, seances, maintenant }) {
  const terminees = seances.filter((s) => s.statut === 'terminee');
  const cleDuJour = dateLocale(maintenant);
  const fin = decaler(debut, nombre);

  // Une fois la séance du jour terminée, la suite commence le lendemain.
  const depart = decaler(maintenant, terminees.some((s) => s.date === cleDuJour) ? 1 : 0);
  const joursRestants = Math.ceil((fin - depart) / 86400000);
  const prevues = joursRestants <= 0 ? [] : prochainesSeances(
    programme, jours, depart, (Math.floor(joursRestants / 7) + 1) * jours.length);
  const parDate = new Map(prevues.map((p) => [dateLocale(p.date), p.seance]));
  const ratees = new Map(seancesRatees(programme, seances, maintenant).map((r) => [dateLocale(r.date), r.seance]));

  return Array.from({ length: nombre }, (_, i) => {
    const date = decaler(debut, i);
    const cle = dateLocale(date);
    return {
      date,
      cle,
      aujourdhui: cle === cleDuJour,
      passe: cle < cleDuJour,
      faites: terminees.filter((s) => s.date === cle),
      prevue: parDate.get(cle) ?? null,
      ratee: ratees.get(cle) ?? null
    };
  });
}

export function etatsDuMois(annee, mois, contexte) {
  return etatsJours({
    ...contexte, debut: new Date(annee, mois, 1), nombre: new Date(annee, mois + 1, 0).getDate()
  });
}

// Totaux des séances terminées : { seances, kilos, minutes }.
export function totaux(seances, series, profil) {
  const bilans = seances.map((s) => calculerBilan(s, series.filter((l) => l.seanceId === s.id), profil));
  return {
    seances: seances.length,
    kilos: bilans.reduce((somme, b) => somme + b.kilos, 0),
    minutes: bilans.reduce((somme, b) => somme + b.minutes, 0)
  };
}
