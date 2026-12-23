// Fichier calendrier (.ics) des séances, à ajouter dans l'app Calendrier de l'iPhone.
// Chaque séance devient un événement qui se répète toutes les semaines.

import { EXERCICES } from './exercices.js';
import { MINUTES_ECHAUFFEMENT } from './echauffement.js';
import { prochainesSeances } from './programme.js';

export const HEURE_PAR_DEFAUT = '18:00';

export const RAPPELS = [
  { valeur: 'veille', libelle: 'La veille, à la même heure', alarmes: ['-P1D'] },
  { valeur: 'heure', libelle: '1 heure avant', alarmes: ['-PT1H'] },
  { valeur: 'deux', libelle: 'La veille et 1 heure avant', alarmes: ['-P1D', '-PT1H'] },
  { valeur: 'aucun', libelle: 'Aucun rappel', alarmes: [] }
];

export const heureCorrecte = (texte) => /^([01]\d|2[0-3]):[0-5]\d$/.test(texte);

export function heureDuJour(reglage, jour) {
  return reglage?.heures?.[jour] ?? HEURE_PAR_DEFAUT;
}

// Change dès que le calendrier déjà ajouté à l'iPhone n'est plus à jour.
export function signatureCalendrier(profil, programme, reglage) {
  const heures = profil.jours.map((jour) => `${jour}=${heureDuJour(reglage, jour)}`);
  return [programme.signature, ...heures, reglage?.rappel ?? 'veille'].join('|');
}

const pgcd = (a, b) => (b === 0 ? a : pgcd(b, a % b));

export function creerCalendrier({ profil, programme, reglage, depart }) {
  // En haut / bas, l'ordre des séances se répète toutes les 1, 2 ou 4 semaines.
  const nombreJours = profil.jours.length;
  const semaines = programme.parJour
    ? 1
    : programme.seances.length / pgcd(programme.seances.length, nombreJours);
  const alarmes = RAPPELS.find((r) => r.valeur === (reglage?.rappel ?? 'veille')).alarmes;
  const creation = enUtc(depart);

  const evenements = prochainesSeances(programme, profil.jours, depart, semaines * nombreJours)
    .map(({ date, seance }) => {
      const [heures, minutes] = heureDuJour(reglage, date.getDay() || 7).split(':').map(Number);
      const debut = new Date(date.getFullYear(), date.getMonth(), date.getDate(), heures, minutes);
      const fin = new Date(date.getFullYear(), date.getMonth(), date.getDate(),
        heures, minutes + profil.duree + MINUTES_ECHAUFFEMENT);
      const noms = seance.exercices.map((e) => EXERCICES.get(e.exerciceId).nom).join('\n');
      return [
        'BEGIN:VEVENT',
        `UID:${enLocal(debut)}-${seance.cle}@followgym`,
        `DTSTAMP:${creation}`,
        `DTSTART:${enLocal(debut)}`,
        `DTEND:${enLocal(fin)}`,
        `RRULE:FREQ=WEEKLY;INTERVAL=${semaines}`,
        `SUMMARY:${proteger(`Musculation : ${seance.nom}`)}`,
        `DESCRIPTION:${proteger(noms)}`,
        ...alarmes.flatMap((delai) => [
          'BEGIN:VALARM',
          'ACTION:DISPLAY',
          `DESCRIPTION:${proteger(`Musculation : ${seance.nom}`)}`,
          `TRIGGER:${delai}`,
          'END:VALARM'
        ]),
        'END:VEVENT'
      ];
    });

  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//FollowGym//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    ...evenements.flat(),
    'END:VCALENDAR'
  ].map(plier).join('\r\n') + '\r\n';
}

const deux = (nombre) => String(nombre).padStart(2, '0');

// Heure sans fuseau : l'iPhone la lit à l'heure locale, été comme hiver.
function enLocal(date) {
  return `${date.getFullYear()}${deux(date.getMonth() + 1)}${deux(date.getDate())}T${deux(date.getHours())}${deux(date.getMinutes())}00`;
}

function enUtc(date) {
  return `${date.toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`;
}

function proteger(texte) {
  return texte.replace(/([\\;,])/g, '\\$1').replaceAll('\n', '\\n');
}

// La norme limite chaque ligne à 75 octets : la suite commence par une espace.
function plier(ligne) {
  const encodeur = new TextEncoder();
  const morceaux = [''];
  let taille = 0;
  for (const caractere of ligne) {
    const octets = encodeur.encode(caractere).length;
    if (taille + octets > 73) {
      morceaux.push('');
      taille = 0;
    }
    morceaux[morceaux.length - 1] += caractere;
    taille += octets;
  }
  return morceaux.join('\r\n ');
}
