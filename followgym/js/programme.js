// Création du programme et choix de la prochaine séance.

import { completerTypes } from './profil.js';
import { EXERCICES, avecCharge } from './exercices.js';
import { chargeDepart, dureeEstimee, prescrire } from './calculs.js';
import { lire, toutLire, ecrirePlusieurs } from './db.js';
import { dateLocale } from './interface.js';

// Chaque emplacement donne l'exercice selon le lieu et le niveau.
// salle  : [débutant, intermédiaire et avancé]
// maison : [débutant, intermédiaire, avancé], ou null si rien ne convient sans matériel
const EMPLACEMENTS = {
  pectoraux1: { salle: ['presse_pectoraux', 'developpe_couche'], maison: ['pompes_genoux', 'pompes', 'pompes_pieds_sureleves'] },
  pectoraux2: { salle: ['developpe_incline_halteres', 'developpe_incline_halteres'], maison: ['pompes_mains_surelevees', 'pompes_larges', 'pompes_larges'] },
  pectoraux3: { salle: ['ecarte_pectoraux', 'ecarte_pectoraux'], maison: null },
  dos1: { salle: ['tirage_vertical', 'tirage_vertical'], maison: ['superman', 'nageur', 'nageur'] },
  dos2: { salle: ['tirage_horizontal', 'rowing_barre'], maison: ['ange_inverse', 'ange_inverse', 'ange_inverse'] },
  dos3: { salle: ['rowing_haltere', 'rowing_haltere'], maison: null },
  epaules1: { salle: ['developpe_epaules_machine', 'developpe_epaules_halteres'], maison: ['pompes_piquees', 'pompes_piquees', 'pompes_piquees_surelevees'] },
  epaules2: { salle: ['elevations_laterales', 'elevations_laterales'], maison: null },
  epaules3: { salle: ['oiseau_halteres', 'face_pull'], maison: ['elevations_y', 'elevations_y', 'elevations_y'] },
  biceps1: { salle: ['curl_machine', 'curl_halteres'], maison: null },
  biceps2: { salle: ['curl_poulie', 'curl_poulie'], maison: null },
  triceps1: { salle: ['extension_poulie', 'extension_poulie'], maison: ['pompes_serrees_genoux', 'pompes_serrees', 'pompes_serrees'] },
  triceps2: { salle: ['extension_nuque', 'extension_nuque'], maison: null },
  quadriceps1: { salle: ['presse_cuisses', 'squat_barre'], maison: ['squat', 'fentes', 'squat_bulgare'] },
  quadriceps2: { salle: ['fentes_halteres', 'presse_cuisses'], maison: ['fentes', 'squat', 'fentes'] },
  quadriceps3: { salle: ['extension_jambes', 'extension_jambes'], maison: null },
  ischios1: { salle: ['terre_roumain_halteres', 'terre_roumain_barre'], maison: ['pont_talons', 'curl_glisse', 'curl_glisse'] },
  ischios2: { salle: ['curl_jambes', 'curl_jambes'], maison: null },
  fessiers1: { salle: ['hip_thrust_barre', 'hip_thrust_barre'], maison: ['pont_fessier', 'pont_une_jambe', 'pont_une_jambe'] },
  mollets1: { salle: ['mollets_presse', 'mollets_halteres'], maison: ['mollets_sol', 'mollets_une_jambe', 'mollets_une_jambe'] },
  abdos1: { salle: ['abdos_machine', 'crunch_poulie'], maison: ['crunch', 'bicyclette', 'releve_jambes'] },
  abdos2: { salle: ['crunch_poulie', 'abdos_machine'], maison: ['releve_jambes', 'releve_jambes', 'bicyclette'] }
};

// Emplacements par ordre d'importance : une séance courte garde les premiers.
const SEANCES = {
  haut_a: { nom: 'Haut du corps', emplacements: ['pectoraux1', 'dos1', 'epaules1', 'dos2', 'triceps1', 'biceps1', 'epaules3', 'pectoraux3', 'pectoraux2', 'abdos1'] },
  haut_b: { nom: 'Haut du corps', emplacements: ['dos2', 'pectoraux2', 'dos1', 'epaules2', 'biceps1', 'triceps1', 'epaules1', 'epaules3', 'pectoraux1', 'abdos1'] },
  bas_a: { nom: 'Bas du corps', emplacements: ['quadriceps1', 'ischios1', 'quadriceps3', 'fessiers1', 'mollets1', 'abdos1', 'ischios2', 'quadriceps2', 'abdos2'] },
  bas_b: { nom: 'Bas du corps', emplacements: ['fessiers1', 'quadriceps2', 'ischios2', 'quadriceps3', 'abdos2', 'mollets1', 'ischios1', 'abdos1'] },
  poussee_a: { nom: 'Push', emplacements: ['pectoraux1', 'epaules1', 'triceps1', 'pectoraux2', 'epaules2', 'pectoraux3', 'triceps2', 'abdos1'] },
  poussee_b: { nom: 'Push', emplacements: ['epaules1', 'pectoraux2', 'triceps2', 'epaules2', 'pectoraux1', 'triceps1', 'pectoraux3', 'abdos2'] },
  tirage_a: { nom: 'Pull', emplacements: ['dos1', 'dos2', 'biceps1', 'epaules3', 'abdos1', 'dos3', 'biceps2', 'abdos2'] },
  tirage_b: { nom: 'Pull', emplacements: ['dos2', 'dos1', 'biceps2', 'epaules3', 'abdos2', 'dos3', 'biceps1', 'abdos1'] },
  jambes_a: { nom: 'Legs', emplacements: ['quadriceps1', 'ischios1', 'quadriceps3', 'mollets1', 'fessiers1', 'ischios2', 'abdos1', 'abdos2'] },
  jambes_b: { nom: 'Legs', emplacements: ['fessiers1', 'quadriceps2', 'ischios2', 'mollets1', 'quadriceps3', 'ischios1', 'abdos2', 'abdos1'] }
};

const MAX_EXERCICES = { 30: 4, 45: 5, 60: 6, 90: 8 };
const TOLERANCE_DUREE = 1.1; // une séance peut dépasser la durée choisie de 10 %
const MIN_EXERCICES = 3;

// PPL : la séance de chaque jour, par exemple { 1: 'poussee_a', 4: 'poussee_b' }.
// Un type prévu plusieurs fois par semaine alterne entre deux versions, A et B.
// Haut / bas : null, car les séances se suivent sans être liées à un jour.
function seancesParJour(profil) {
  if (profil.typeProgramme !== 'ppl') return null;
  const vus = {};
  return Object.fromEntries(profil.jours.map((jour) => {
    const type = completerTypes(profil.jours, profil.typesParJour)[jour];
    vus[type] = (vus[type] ?? 0) + 1;
    return [jour, `${type}_${vus[type] % 2 ? 'a' : 'b'}`];
  }));
}

// Séances différentes du programme. En haut / bas, la version B n'existe qu'à partir de
// 4 jours, pour que chaque exercice revienne assez souvent.
function ordreSeances(profil) {
  const parJour = seancesParJour(profil);
  if (parJour) return [...new Set(profil.jours.map((jour) => parJour[jour]))];
  return profil.jours.length >= 4 ? ['haut_a', 'bas_a', 'haut_b', 'bas_b'] : ['haut_a', 'bas_a'];
}

function choisirExercices(cle, profil) {
  const rang = ['debutant', 'intermediaire', 'avance'].indexOf(profil.niveau);
  const ids = SEANCES[cle].emplacements
    .map((nom) => EMPLACEMENTS[nom][profil.lieu])
    .filter(Boolean)
    .map((choix) => choix[Math.min(rang, choix.length - 1)]);
  const possibles = [...new Set(ids)]
    .map((id) => prescrire(EXERCICES.get(id), profil.objectif, profil.niveau));

  const retenus = remplir(possibles, profil.duree);
  if (retenus.length >= MIN_EXERCICES) return retenus;
  // Séance trop courte pour les longs repos : on limite à 3 séries par exercice.
  return remplir(possibles.map((e) => ({ ...e, series: Math.min(3, e.series) })), profil.duree);
}

function remplir(possibles, duree) {
  const retenus = [];
  for (const exercice of possibles) {
    if (retenus.length === MAX_EXERCICES[duree]) break;
    if (dureeEstimee([...retenus, exercice]) > duree * TOLERANCE_DUREE) break;
    retenus.push(exercice);
  }
  return retenus;
}

// Résume les réponses qui changent le programme. S'il est identique, on ne recrée rien.
export function signature(profil) {
  const parJour = seancesParJour(profil);
  const jours = parJour ? Object.entries(parJour).map(([jour, cle]) => `${jour}:${cle}`) : [];
  return [profil.lieu, profil.niveau, profil.objectif, profil.duree, ...ordreSeances(profil), ...jours].join('|');
}

export function creerProgramme(profil, date) {
  const ordre = ordreSeances(profil);
  const deuxVersions = (cle) => ordre.includes(cle.replace(/_[ab]$/, '_b'));
  return {
    id: 'actuel',
    signature: signature(profil),
    objectif: profil.objectif,
    creeLe: date.toISOString(),
    parJour: seancesParJour(profil),
    prochaine: 0, // haut / bas : position de la prochaine séance dans la liste
    seances: ordre.map((cle) => ({
      cle,
      nom: SEANCES[cle].nom + (deuxVersions(cle) ? ` ${cle.slice(-1).toUpperCase()}` : ''),
      exercices: choisirExercices(cle, profil)
    }))
  };
}

// Changer seulement de jours garde les exercices que l'utilisateur a modifiés.
export function reprendreExercices(ancien, nouveau) {
  const reglages = (programme) => programme.signature.split('|').slice(0, 4).join('|'); // lieu, niveau, objectif, durée
  if (!ancien || reglages(ancien) !== reglages(nouveau)) return nouveau;
  return {
    ...nouveau,
    seances: nouveau.seances.map((seance) => ({
      ...seance,
      exercices: ancien.seances.find((s) => s.cle === seance.cle)?.exercices ?? seance.exercices
    }))
  };
}

// Crée le programme s'il manque, ou le recrée si le profil a changé.
export async function assurerProgramme(profil) {
  const ancien = await lire('programme', 'actuel');
  if (ancien && ancien.signature === signature(profil)) return ancien;

  const programme = reprendreExercices(ancien, creerProgramme(profil, new Date()));
  const ecritures = [{ table: 'programme', ligne: programme }];

  // Un nouvel objectif change le pourcentage du RM : on recalcule les charges connues.
  if (ancien && ancien.objectif !== profil.objectif) {
    const { progression } = await toutLire();
    for (const ligne of progression) {
      const charge = ligne.rm === null
        ? null
        : chargeDepart(ligne.rm, profil.objectif, EXERCICES.get(ligne.exerciceId));
      ecritures.push({
        table: 'progression',
        ligne: { ...ligne, charge, objectifRepetitions: null, seanceId: null, reussites: 0, echecs: 0 }
      });
    }
  }
  await ecrirePlusieurs(ecritures);
  return programme;
}

// Les prochaines séances avec leur date, à partir du jour donné.
// PPL : la séance choisie pour ce jour. Haut / bas : la suivante dans l'ordre, donc
// une séance ratée reste la prochaine à faire et les autres se décalent.
export function prochainesSeances(programme, jours, depart, nombre) {
  const resultat = [];
  for (let decalage = 0; resultat.length < nombre; decalage += 1) {
    const date = new Date(depart.getFullYear(), depart.getMonth(), depart.getDate() + decalage);
    const jour = date.getDay() || 7; // dimanche vaut 0 en JavaScript
    if (jours.includes(jour)) {
      const position = (programme.prochaine + resultat.length) % programme.seances.length;
      const seance = programme.parJour
        ? programme.seances.find((s) => s.cle === programme.parJour[jour])
        : programme.seances[position];
      resultat.push({ date, aujourdhui: decalage === 0, seance });
    }
  }
  return resultat;
}

// PPL : séances prévues ces 6 derniers jours et jamais faites depuis.
export function seancesRatees(programme, seances, maintenant) {
  if (!programme.parJour) return [];
  const ratees = [];
  const creation = dateLocale(new Date(programme.creeLe));
  for (let recul = 6; recul >= 1; recul -= 1) {
    const date = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate() - recul);
    const cle = programme.parJour[date.getDay() || 7];
    const texte = dateLocale(date);
    const faite = seances.some((s) => s.cle === cle && s.statut === 'terminee' && s.date >= texte);
    if (cle && texte >= creation && !faite && !ratees.some((r) => r.seance.cle === cle)) {
      ratees.push({ date, seance: programme.seances.find((s) => s.cle === cle) });
    }
  }
  return ratees;
}

// Après une séance : en haut / bas, on avance seulement si c'était bien la prochaine.
export function avancerProgramme(programme, cle) {
  if (programme.parJour || programme.seances[programme.prochaine].cle !== cle) return programme;
  return { ...programme, prochaine: (programme.prochaine + 1) % programme.seances.length };
}

// Exercices d'une séance dans un autre lieu que celui du programme.
export function seancePourLieu(cle, profil, lieu) {
  return choisirExercices(cle, { ...profil, lieu });
}

// Remplace un exercice dans une séance du programme. Sans effet s'il n'y est pas,
// ou si le remplaçant y est déjà.
export function remplacerDansProgramme(programme, cle, ancienId, nouveauId, profil) {
  return {
    ...programme,
    seances: programme.seances.map((seance) => {
      if (seance.cle !== cle || seance.exercices.some((e) => e.exerciceId === nouveauId)) return seance;
      return {
        ...seance,
        exercices: seance.exercices.map((e) => (e.exerciceId === ancienId
          ? prescrire(EXERCICES.get(nouveauId), profil.objectif, profil.niveau)
          : e))
      };
    })
  };
}

// Modifie la liste d'exercices d'une séance du programme.
export function modifierSeanceProgramme(programme, cle, changer) {
  return {
    ...programme,
    seances: programme.seances.map((s) => (s.cle === cle ? { ...s, exercices: changer(s.exercices) } : s))
  };
}

// Exercices avec charge du programme, sans doublon.
export function exercicesACharger(programme) {
  const ids = new Set(programme.seances.flatMap((s) => s.exercices.map((e) => e.exerciceId)));
  return [...ids].map((id) => EXERCICES.get(id)).filter(avecCharge);
}

// ---------- Contrôle des données importées ----------

const entierEntre = (valeur, min, max) => Number.isInteger(valeur) && valeur >= min && valeur <= max;

export function programmeCorrect(programme) {
  return programme.id === 'actuel'
    && typeof programme.signature === 'string'
    && ['volume', 'force', 'endurance'].includes(programme.objectif)
    && Array.isArray(programme.seances)
    && entierEntre(programme.prochaine, 0, programme.seances.length - 1)
    && programme.seances.every((seance) => seance
      && Object.hasOwn(SEANCES, seance.cle)
      && typeof seance.nom === 'string'
      && Array.isArray(seance.exercices)
      && seance.exercices.length > 0
      && seance.exercices.every((e) => e
        && EXERCICES.has(e.exerciceId)
        && entierEntre(e.series, 1, 10)
        && entierEntre(e.repetitionsMin, 1, 50)
        && entierEntre(e.repetitionsMax, e.repetitionsMin, 50)
        && entierEntre(e.repos, 0, 600)))
    && typeof programme.creeLe === 'string' && !Number.isNaN(Date.parse(programme.creeLe))
    && (!programme.parJour || (typeof programme.parJour === 'object'
      && Object.values(programme.parJour).every((cle) => programme.seances.some((s) => s.cle === cle))));
}

export function progressionCorrecte(ligne) {
  const exercice = EXERCICES.get(ligne.exerciceId);
  if (!exercice) return false;
  const chargeCorrecte = (valeur) => Number.isFinite(valeur) && valeur > 0 && valeur <= 1000;
  const suiviCorrect = entierEntre(ligne.reussites, 0, 1000) && entierEntre(ligne.echecs, 0, 1000)
    && (ligne.objectifRepetitions == null || entierEntre(ligne.objectifRepetitions, 1, 50))
    && (ligne.derniere == null || !Number.isNaN(Date.parse(ligne.derniere)));
  if (!avecCharge(exercice)) return suiviCorrect && ligne.rm === null && ligne.charge === null;
  return suiviCorrect && chargeCorrecte(ligne.rm) && chargeCorrecte(ligne.charge)
    && chargeCorrecte(ligne.essaiCharge) && entierEntre(ligne.essaiRepetitions, 1, 12);
}
