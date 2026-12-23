// Export et import des données, et rappel de sauvegarde.

import { TABLES } from './db.js';
import { LIMITES_REPOS } from './calculs.js';
import { RAPPELS, heureCorrecte } from './calendrier.js';
import { EXERCICES } from './exercices.js';
import { validerProfil } from './profil.js';
import { programmeCorrect, progressionCorrecte } from './programme.js';
import { seanceCorrecte, serieCorrecte } from './seance.js';
import { seanceLibreCorrecte } from './libre.js';

const FORMAT = 1;
export const JOURS_AVANT_RAPPEL = 14;
const UN_JOUR = 24 * 60 * 60 * 1000;

// ---------- JSON : sauvegarde complète ----------

export function creerSauvegarde(donnees, date) {
  return JSON.stringify({
    application: 'FollowGym',
    format: FORMAT,
    exporteLe: date.toISOString(),
    donnees
  }, null, 2);
}

// Contrôle le fichier en entier avant l'import.
// Renvoie les données, ou lève une erreur avec un message pour l'utilisateur.
export function verifierSauvegarde(texte) {
  let fichier;
  try {
    fichier = JSON.parse(texte);
  } catch {
    throw new Error('Ce fichier n\'est pas une sauvegarde JSON lisible.');
  }

  if (!estObjet(fichier) || fichier.application !== 'FollowGym' || !estObjet(fichier.donnees)) {
    throw new Error('Ce fichier ne vient pas de FollowGym.');
  }
  if (!Number.isInteger(fichier.format) || fichier.format < 1) {
    throw new Error('Cette sauvegarde est abîmée : son format est inconnu.');
  }
  if (fichier.format > FORMAT) {
    throw new Error('Cette sauvegarde vient d\'une version plus récente. Mets d\'abord l\'app à jour.');
  }
  if (typeof fichier.exporteLe !== 'string' || Number.isNaN(Date.parse(fichier.exporteLe))) {
    throw new Error('Cette sauvegarde est abîmée : sa date est illisible.');
  }

  const donnees = {};
  for (const [table, cle] of Object.entries(TABLES)) {
    const lignes = fichier.donnees[table];
    const correct = Array.isArray(lignes)
      && lignes.every((ligne) => estObjet(ligne) && typeof ligne[cle] === 'string' && ligne[cle] !== '');
    if (!correct) throw new Error(`Cette sauvegarde est abîmée : la partie « ${table} » est incorrecte.`);
    donnees[table] = lignes;
  }

  const ancien = donnees.profil[0];
  const { profil } = ancien ? validerProfil(ancien) : { profil: null };
  const dateCorrecte = ancien && typeof ancien.creeLe === 'string' && !Number.isNaN(Date.parse(ancien.creeLe));
  if (donnees.profil.length !== 1 || !profil || ancien.id !== 'moi' || !dateCorrecte) {
    throw new Error('Cette sauvegarde est abîmée : le profil est incorrect.');
  }
  donnees.profil = [{ ...profil, id: 'moi', creeLe: ancien.creeLe }];

  // Un programme absent est accepté : l'app le recrée à partir du profil.
  if (donnees.programme.length > 1 || !donnees.programme.every(programmeCorrect)) {
    throw new Error('Cette sauvegarde est abîmée : le programme est incorrect.');
  }
  if (!donnees.progression.every(progressionCorrecte)) {
    throw new Error('Cette sauvegarde est abîmée : les charges sont incorrectes.');
  }

  const ids = new Set(donnees.seances.map((s) => s.id));
  if (!donnees.seances.every(seanceCorrecte) || !donnees.series.every((s) => serieCorrecte(s, ids))) {
    throw new Error('Cette sauvegarde est abîmée : les séances sont incorrectes.');
  }

  donnees.reglages = reglagesCorrects(donnees.reglages);

  // La sauvegarde importée compte comme dernier export.
  donnees.reglages.push({ cle: 'dernierExport', valeur: fichier.exporteLe });
  return donnees;
}

// Ne garde que les réglages connus et corrects : crans, repos, calendrier et séances libres.
function reglagesCorrects(reglages) {
  const valeur = (cle) => {
    const trouve = reglages.find((r) => r.cle === cle)?.valeur;
    return estObjet(trouve) ? trouve : {};
  };
  const nombres = (objet, min, max) => Object.fromEntries(Object.entries(estObjet(objet) ? objet : {})
    .filter(([id, n]) => EXERCICES.has(id) && Number.isFinite(n) && n >= min && n <= max));
  const { defaut, exercices } = valeur('repos');
  const { heures, rappel, exporte } = valeur('calendrier');
  const libres = reglages.find((r) => r.cle === 'seancesLibres')?.valeur;
  return [
    { cle: 'seancesLibres', valeur: Array.isArray(libres) ? libres.filter(seanceLibreCorrecte) : [] },
    { cle: 'crans', valeur: nombres(valeur('crans'), 0.1, 50) },
    {
      cle: 'repos',
      valeur: {
        defaut: Number.isInteger(defaut) && defaut >= LIMITES_REPOS[0] && defaut <= LIMITES_REPOS[1] ? defaut : null,
        exercices: nombres(exercices, ...LIMITES_REPOS)
      }
    },
    {
      cle: 'calendrier',
      valeur: {
        heures: Object.fromEntries(Object.entries(estObjet(heures) ? heures : {})
          .filter(([jour, heure]) => /^[1-7]$/.test(jour) && heureCorrecte(heure))),
        rappel: RAPPELS.some((r) => r.valeur === rappel) ? rappel : 'veille',
        ...(typeof exporte === 'string' ? { exporte } : {})
      }
    }
  ];
}

function estObjet(valeur) {
  return typeof valeur === 'object' && valeur !== null && !Array.isArray(valeur);
}

// ---------- CSV : liste des séries, pour Excel ou Python ----------

const COLONNES = [
  'date', 'seance', 'exercice', 'serie',
  'charge_prevue_kg', 'repetitions_prevues', 'charge_realisee_kg', 'repetitions_realisees'
];

// Séparateur « ; » et virgule décimale : le format attendu par Excel en français.
export function creerCsv(donnees) {
  const seances = new Map(donnees.seances.map((s) => [s.id, s]));
  const lignes = donnees.series.map((serie) => {
    const seance = seances.get(serie.seanceId) || {};
    return [
      seance.date, seance.nom, EXERCICES.get(serie.exerciceId)?.nom ?? serie.exerciceId, serie.numero,
      serie.chargePrevue, serie.repetitionsPrevues, serie.chargeRealisee, serie.repetitionsRealisees
    ].map(celluleCsv).join(';');
  });
  // Le premier caractère, invisible, indique à Excel que les accents sont en UTF-8.
  return '\uFEFF' + [COLONNES.join(';'), ...lignes].join('\r\n') + '\r\n';
}

function celluleCsv(valeur) {
  if (valeur === undefined || valeur === null) return '';
  if (typeof valeur === 'number') return String(valeur).replace('.', ',');
  const texte = String(valeur);
  return /[";\r\n]/.test(texte) ? `"${texte.replaceAll('"', '""')}"` : texte;
}

// ---------- Rappel ----------

// Vrai si le dernier export (ou la création du profil) date de 14 jours ou plus.
export function exportARappeler(dernierExport, profilCreeLe, maintenant) {
  const reference = Date.parse(dernierExport || profilCreeLe);
  return maintenant.getTime() - reference >= JOURS_AVANT_RAPPEL * UN_JOUR;
}

// ---------- Enregistrement du fichier ----------

// Sur iPhone, ouvre le menu Partager (« Enregistrer dans Fichiers »).
// Sur ordinateur, télécharge le fichier. Renvoie false si l'utilisateur annule.
export async function enregistrerFichier(nom, contenu, type) {
  const fichier = new File([contenu], nom, { type });
  const ecranTactile = window.matchMedia('(pointer: coarse)').matches;

  if (ecranTactile && navigator.canShare && navigator.canShare({ files: [fichier] })) {
    try {
      await navigator.share({ files: [fichier] });
      return true;
    } catch (erreur) {
      if (erreur.name === 'AbortError') return false;
      // Le partage a échoué : on tente le téléchargement classique.
    }
  }

  const adresse = URL.createObjectURL(fichier);
  const lien = document.createElement('a');
  lien.href = adresse;
  lien.download = nom;
  document.body.append(lien);
  lien.click();
  lien.remove();
  setTimeout(() => URL.revokeObjectURL(adresse), 60000);
  return true;
}
