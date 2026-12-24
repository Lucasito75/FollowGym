// Déroulement d'une séance : création, enregistrement des séries et fin.

import { ecrirePlusieurs, lireReglage, lireSeries, toutLire } from './db.js';
import { EXERCICES, avecCharge } from './exercices.js';
import { prescrire, reposEffectif } from './calculs.js';
import { avancerProgramme, progressionCorrecte, remplacerDansProgramme, seancePourLieu } from './programme.js';
import { decider, objectifDuJour } from './progression.js';
import { dateLocale } from './interface.js';

export const SEANCE_LIBRE = 'libre';

// Ajoute à une prescription la charge et les répétitions à viser aujourd'hui.
function preparer(prescription, progression, crans, repos, maintenant) {
  const ligne = progression.find((l) => l.exerciceId === prescription.exerciceId);
  const { charge, repetitions, reprise } = objectifDuJour(ligne, prescription, crans, maintenant);
  return { ...prescription, repos: reposEffectif(prescription, repos), chargePrevue: charge, repetitionsPrevues: repetitions, reprise };
}

export function seanceEnCours(seances) {
  return seances.find((s) => s.statut === 'en_cours');
}

// Commence une séance, ou reprend celle déjà en cours.
export async function commencerSeance({ cle, lieu, profil, programme }) {
  const modele = programme.seances.find((s) => s.cle === cle);
  const exercices = lieu === profil.lieu ? modele.exercices : seancePourLieu(cle, profil, lieu);
  return ouvrirSeance({ cle, nom: modele.nom, lieu, exercices });
}

// Séance composée par l'utilisateur. Le programme n'est pas modifié.
export function commencerSeanceLibre({ nom, lieu, ids, profil }) {
  const exercices = ids.map((id) => prescrire(EXERCICES.get(id), profil.objectif, profil.niveau));
  return ouvrirSeance({ cle: SEANCE_LIBRE, nom, lieu, exercices });
}

async function ouvrirSeance({ cle, nom, lieu, exercices }) {
  const { seances, progression } = await toutLire();
  const ouverte = seanceEnCours(seances);
  if (ouverte) return ouverte;

  const crans = (await lireReglage('crans')) || {};
  const repos = await lireReglage('repos');
  const maintenant = new Date();
  const seance = {
    id: maintenant.toISOString(),
    cle,
    nom,
    lieu,
    date: dateLocale(maintenant),
    debut: maintenant.toISOString(),
    fin: null,
    statut: 'en_cours',
    echauffementFait: false,
    position: 0,      // bloc ouvert
    finRepos: null,   // heure de fin du repos, en millisecondes
    exercices: exercices.map((e) => preparer(e, progression, crans, repos, maintenant)),
    decisions: []
  };
  await ecrirePlusieurs([{ table: 'seances', ligne: seance }]);
  return seance;
}

// Enregistre une série et l'état de la séance en même temps.
// Une correction garde l'heure de la première validation, utile pour le bilan.
export function enregistrerSerie(seance, exercice, numero, charge, repetitions, valideeLe) {
  const serie = {
    id: `${seance.id}|${exercice.exerciceId}|${numero}`,
    seanceId: seance.id,
    exerciceId: exercice.exerciceId,
    numero,
    chargePrevue: exercice.chargePrevue,
    repetitionsPrevues: exercice.repetitionsPrevues,
    chargeRealisee: charge,
    repetitionsRealisees: repetitions,
    valideeLe: valideeLe ?? new Date().toISOString()
  };
  return ecrirePlusieurs([{ table: 'series', ligne: serie }, { table: 'seances', ligne: seance }]);
}

export function enregistrerEtat(seance) {
  return ecrirePlusieurs([{ table: 'seances', ligne: seance }]);
}

// Change le repos d'un exercice, pour cette séance et les suivantes.
export async function changerReposExercice(seance, position, secondes) {
  const repos = (await lireReglage('repos')) || {};
  const { exerciceId } = seance.exercices[position];
  const suivante = {
    ...seance,
    exercices: seance.exercices.with(position, { ...seance.exercices[position], repos: secondes })
  };
  await ecrirePlusieurs([
    { table: 'seances', ligne: suivante },
    { table: 'reglages', ligne: { cle: 'repos', valeur: { ...repos, exercices: { ...repos.exercices, [exerciceId]: secondes } } } }
  ]);
  return suivante;
}

// Change le nombre de séries d'un exercice, pour cette séance seulement.
export const LIMITES_SERIES = [1, 10];

export async function changerSeries(seance, position, nombre) {
  const suivante = {
    ...seance,
    exercices: seance.exercices.with(position, { ...seance.exercices[position], series: nombre })
  };
  await enregistrerEtat(suivante);
  return suivante;
}

// Ajoute un exercice à la fin de la séance en cours, et l'ouvre.
export async function ajouterExercice({ seance, exerciceId, profil }) {
  const { progression } = await toutLire();
  const crans = (await lireReglage('crans')) || {};
  const repos = await lireReglage('repos');
  const prescription = prescrire(EXERCICES.get(exerciceId), profil.objectif, profil.niveau);
  const suivante = {
    ...seance,
    exercices: [...seance.exercices, preparer(prescription, progression, crans, repos, new Date())],
    position: seance.exercices.length
  };
  await enregistrerEtat(suivante);
  return suivante;
}

// Bloc à ouvrir après une suppression : le même si possible, sinon celui qui prend sa place.
export function positionApresSuppression(ouverte, supprimee, nombre) {
  return Math.min(ouverte > supprimee ? ouverte - 1 : ouverte, nombre - 2);
}

// Retire un exercice de la séance en cours, avec les séries déjà faites.
export async function supprimerExercice(seance, position) {
  const { exerciceId } = seance.exercices[position];
  const series = (await lireSeries(seance.id)).filter((s) => s.exerciceId === exerciceId);
  const suivante = {
    ...seance,
    exercices: seance.exercices.filter((_, i) => i !== position),
    position: positionApresSuppression(seance.position, position, seance.exercices.length)
  };
  await ecrirePlusieurs([
    { table: 'seances', ligne: suivante },
    ...series.map((s) => ({ table: 'series', supprimer: s.id }))
  ]);
  return suivante;
}

export async function abandonnerSeance(seance) {
  const series = await lireSeries(seance.id);
  return ecrirePlusieurs([
    { table: 'seances', supprimer: seance.id },
    ...series.map((s) => ({ table: 'series', supprimer: s.id }))
  ]);
}

// Remplace un exercice de la séance en cours, et du programme si « durable ».
export async function remplacerExercice({ seance, position, nouveauId, durable, profil, programme }) {
  const { progression } = await toutLire();
  const crans = (await lireReglage('crans')) || {};
  const repos = await lireReglage('repos');
  const ancienId = seance.exercices[position].exerciceId;
  const prescription = prescrire(EXERCICES.get(nouveauId), profil.objectif, profil.niveau);
  const suivante = {
    ...seance,
    exercices: seance.exercices.with(position, preparer(prescription, progression, crans, repos, new Date()))
  };
  const ecritures = [{ table: 'seances', ligne: suivante }];
  if (durable) {
    ecritures.push({ table: 'programme', ligne: remplacerDansProgramme(programme, seance.cle, ancienId, nouveauId, profil) });
  }
  await ecrirePlusieurs(ecritures);
  return suivante;
}

// Décide de la suite pour chaque exercice fait.
// lignes : la progression AVANT la séance. Renvoie les décisions et les nouvelles lignes.
export function calculerDecisions({ seance, series, lignes, crans, date }) {
  const decisions = [];
  const nouvelles = [];
  for (const prescription of seance.exercices) {
    const faites = series
      .filter((s) => s.exerciceId === prescription.exerciceId)
      .map((s) => ({ charge: s.chargeRealisee, repetitions: s.repetitionsRealisees }));
    if (faites.length === 0) continue;

    const ligne = lignes.find((l) => l.exerciceId === prescription.exerciceId);
    const decision = decider({ ligne, prescription, series: faites, crans, date });
    nouvelles.push({ ...decision.ligne, seanceId: seance.id });
    decisions.push({
      exerciceId: prescription.exerciceId,
      action: decision.action,
      raison: decision.raison,
      charge: decision.ligne.charge,
      remplacant: decision.remplacant ?? null
    });
  }
  return { decisions, nouvelles };
}

function appliquerVariantes(programme, seance, decisions, profil) {
  return decisions.filter((d) => d.remplacant).reduce(
    (p, d) => remplacerDansProgramme(p, seance.cle, d.exerciceId, d.remplacant, profil), programme);
}

// Termine la séance : décisions, nouvelles charges et programme, en une seule écriture.
export async function terminerSeance({ seance, profil, programme }) {
  const { progression } = await toutLire();
  const series = await lireSeries(seance.id);
  const crans = (await lireReglage('crans')) || {};
  const date = new Date();
  const { decisions, nouvelles } = calculerDecisions({ seance, series, lignes: progression, crans, date });

  const terminee = {
    ...seance,
    statut: 'terminee',
    fin: date.toISOString(),
    finRepos: null,
    decisions,
    morpho: { poids: profil.poids, taille: profil.taille, age: profil.age }, // pour les calories du bilan
    // Situation d'avant la séance, pour pouvoir la corriger ou la supprimer plus tard.
    avant: {
      prochaine: programme.prochaine,
      lignes: progression.filter((l) => nouvelles.some((n) => n.exerciceId === l.exerciceId))
    }
  };
  // Une séance libre ne fait ni avancer ni changer le programme.
  const suivant = seance.cle === SEANCE_LIBRE ? programme : {
    ...appliquerVariantes(avancerProgramme(programme, seance.cle), seance, decisions, profil),
    derniereSeance: seance.id
  };
  await ecrirePlusieurs([
    ...nouvelles.map((ligne) => ({ table: 'progression', ligne })),
    { table: 'seances', ligne: terminee },
    { table: 'programme', ligne: suivant }
  ]);
  return terminee;
}

// ---------- Correction et suppression d'une séance passée ----------

// Une charge n'est recalculée que si cette séance est la dernière à l'avoir décidée.
// Sinon, une séance plus récente ou un RM modifié compte davantage.
export function lignesModifiables(seance, progression) {
  if (!seance.avant) return [];
  return progression.filter((l) => l.seanceId === seance.id);
}

// Renvoie true si toutes les charges de la séance ont été recalculées.
export async function corrigerSeance({ seance, series, profil, programme }) {
  const { progression } = await toutLire();
  const crans = (await lireReglage('crans')) || {};
  const modifiables = lignesModifiables(seance, progression).map((l) => l.exerciceId);
  const { decisions, nouvelles } = calculerDecisions({
    seance, series, lignes: seance.avant?.lignes ?? [], crans, date: new Date(seance.fin)
  });
  const retenues = decisions.filter((d) => modifiables.includes(d.exerciceId));
  const corrigee = {
    ...seance,
    decisions: seance.decisions.map((d) => retenues.find((r) => r.exerciceId === d.exerciceId) ?? d)
  };
  await ecrirePlusieurs([
    { table: 'seances', ligne: corrigee },
    { table: 'programme', ligne: appliquerVariantes(programme, seance, retenues, profil) },
    ...series.map((ligne) => ({ table: 'series', ligne })),
    ...nouvelles.filter((l) => modifiables.includes(l.exerciceId)).map((ligne) => ({ table: 'progression', ligne }))
  ]);
  return retenues.length === decisions.length;
}

export async function supprimerSeance({ seance, programme }) {
  const { progression } = await toutLire();
  const series = await lireSeries(seance.id);
  const ecritures = [
    { table: 'seances', supprimer: seance.id },
    ...series.map((s) => ({ table: 'series', supprimer: s.id }))
  ];
  for (const { exerciceId } of lignesModifiables(seance, progression)) {
    const ligne = seance.avant.lignes.find((l) => l.exerciceId === exerciceId);
    ecritures.push(ligne
      ? { table: 'progression', ligne }
      : { table: 'progression', supprimer: exerciceId });
  }
  // La dernière séance supprimée redevient la prochaine à faire.
  if (seance.avant && programme.derniereSeance === seance.id
    && seance.avant.prochaine < programme.seances.length) {
    ecritures.push({
      table: 'programme',
      ligne: { ...programme, prochaine: seance.avant.prochaine, derniereSeance: null }
    });
  }
  return ecrirePlusieurs(ecritures);
}

// ---------- Contrôle des données importées ----------

const estDate = (valeur) => typeof valeur === 'string' && !Number.isNaN(Date.parse(valeur));
const entier = (valeur, min, max) => Number.isInteger(valeur) && valeur >= min && valeur <= max;
const chargeOuNull = (valeur) => valeur === null || (Number.isFinite(valeur) && valeur > 0 && valeur <= 1000);

export function seanceCorrecte(s) {
  return typeof s.cle === 'string' && typeof s.nom === 'string'
    && ['salle', 'maison'].includes(s.lieu)
    && /^\d{4}-\d{2}-\d{2}$/.test(s.date) && estDate(s.debut)
    && (s.statut === 'en_cours' ? s.fin === null : s.statut === 'terminee' && estDate(s.fin))
    && (s.finRepos === null || Number.isFinite(s.finRepos))
    && Array.isArray(s.exercices) && s.exercices.length > 0
    && entier(s.position, 0, s.exercices.length - 1)
    && s.exercices.every((e) => e && EXERCICES.has(e.exerciceId)
      && entier(e.series, 1, 10) && entier(e.repetitionsMin, 1, 50) && entier(e.repetitionsMax, 1, 50)
      && entier(e.repos, 0, 600) && chargeOuNull(e.chargePrevue) && entier(e.repetitionsPrevues, 1, 50))
    && Array.isArray(s.decisions)
    && s.decisions.every((d) => d && EXERCICES.has(d.exerciceId)
      && ['trouver', 'augmenter', 'garder', 'baisser', 'variante'].includes(d.action)
      && typeof d.raison === 'string' && chargeOuNull(d.charge)
      && (d.remplacant === null || EXERCICES.has(d.remplacant)))
    && (s.morpho == null || [s.morpho.poids, s.morpho.taille, s.morpho.age].every((n) => Number.isFinite(n) && n > 0 && n <= 300))
    && (s.avant == null || (entier(s.avant.prochaine, 0, 10)
      && Array.isArray(s.avant.lignes) && s.avant.lignes.every((l) => l && progressionCorrecte(l))));
}

export function serieCorrecte(s, idsSeances) {
  const exercice = EXERCICES.get(s.exerciceId);
  return Boolean(exercice) && idsSeances.has(s.seanceId)
    && entier(s.numero, 1, 10) && entier(s.repetitionsRealisees, 0, 100)
    && entier(s.repetitionsPrevues, 1, 50) && chargeOuNull(s.chargePrevue)
    && chargeOuNull(s.chargeRealisee) && (s.chargeRealisee !== null) === avecCharge(exercice)
    && estDate(s.valideeLe);
}
