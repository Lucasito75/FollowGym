// Tests des règles importantes. Ouvre tests/tests.html pour les lancer.
// Ils ne lisent et ne modifient jamais tes données.

import { conseilProgramme, lireNombre, validerProfil } from '../js/profil.js';
import { creerCalendrier, heureCorrecte } from '../js/calendrier.js';
import { echauffement } from '../js/echauffement.js';
import { graduations, pointsParExercice } from '../js/graphique.js';
import { arrondirCharge, changerRepos, chargeDepart, dureeEstimee, reposEffectif, estimerRM, prescrire } from '../js/calculs.js';
import { EXERCICES, GROUPES, avecCharge, groupeDe } from '../js/exercices.js';
import { etatsDuMois, etatsJours, lundiDe, nomCourt, teinteDe, totaux } from '../js/agenda.js';
import { avancerProgramme, creerProgramme, modifierSeanceProgramme, prochainesSeances, remplacerDansProgramme, reprendreExercices, seancesRatees } from '../js/programme.js';
import { chargeSuivante, decider, objectifDuJour, variante } from '../js/progression.js';
import { calculerBilan, depenseRepos, kilosDe, metDe } from '../js/bilan.js';
import { creerPiste } from '../js/son.js';
import { exercicesAjoutables } from '../js/ecrans/ajouter.js';
import { calculerDecisions, lignesModifiables, positionApresSuppression } from '../js/seance.js';
import { seanceLibreCorrecte } from '../js/libre.js';
import { alternatives } from '../js/ecrans/remplacer.js';
import { lireSerie } from '../js/ecrans/seance.js';
import { lireEssai } from '../js/ecrans/rm.js';
import { creerCsv, creerSauvegarde, exportARappeler, verifierSauvegarde } from '../js/sauvegarde.js';

const tests = [];
function test(nom, action) { tests.push({ nom, action }); }

function egal(obtenu, attendu) {
  const a = JSON.stringify(obtenu);
  const b = JSON.stringify(attendu);
  if (a !== b) throw new Error(`attendu ${b}, obtenu ${a}`);
}

function refuse(action, morceau) {
  try {
    action();
  } catch (erreur) {
    if (erreur.message.includes(morceau)) return;
    throw new Error(`mauvais message : ${erreur.message}`);
  }
  throw new Error('aurait dû être refusé');
}

const SAISIE = {
  age: '25', poids: '72,5', taille: '178', lieu: 'salle', niveau: 'debutant',
  objectif: 'volume', duree: '60', typeProgramme: 'haut_bas', jours: [4, 1]
};
const PROFIL = { ...validerProfil(SAISIE).profil, id: 'moi', creeLe: '2026-12-01T10:00:00.000Z' };
const DONNEES = { profil: [PROFIL], programme: [], progression: [], seances: [], series: [], reglages: [] };
const DATE = new Date('2026-12-22T10:00:00.000Z');

// ---------- Profil ----------

test('Un nombre accepte la virgule et le point', () => {
  egal([lireNombre('72,5'), lireNombre(' 72.5 '), lireNombre('80')], [72.5, 72.5, 80]);
});
test('Un nombre refuse le texte, le vide et le négatif', () => {
  egal([lireNombre('abc'), lireNombre(''), lireNombre('-5'), lireNombre('7,5kg')], [null, null, null, null]);
});
test('Un profil correct est converti et ses jours sont triés', () => {
  const { erreurs, profil } = validerProfil(SAISIE);
  egal(erreurs, {});
  egal([profil.age, profil.poids, profil.duree, profil.jours], [25, 72.5, 60, [1, 4]]);
});
test('Les valeurs hors limites sont refusées', () => {
  const { erreurs, profil } = validerProfil({ ...SAISIE, age: '13', poids: '301', taille: '1,78' });
  egal(Object.keys(erreurs), ['age', 'poids', 'taille']);
  egal(profil, null);
});
test('Les limites elles-mêmes sont acceptées', () => {
  egal(validerProfil({ ...SAISIE, age: '14', poids: '30', taille: '230' }).erreurs, {});
});
test('Il faut entre 2 et 6 jours d\'entraînement', () => {
  const refusee = (jours) => 'jours' in validerProfil({ ...SAISIE, jours }).erreurs;
  egal([refusee([1]), refusee([1, 2]), refusee([1, 2, 3, 4, 5, 6]), refusee([1, 2, 3, 4, 5, 6, 7])],
    [true, false, false, true]);
});
test('Un formulaire vide signale les neuf champs', () => {
  egal(Object.keys(validerProfil({}).erreurs).length, 9);
});
test('Le conseil apparaît seulement pour un PPL à 2 séances', () => {
  egal([conseilProgramme([1, 4], 'ppl') !== '', conseilProgramme([1, 4], 'haut_bas'), conseilProgramme([1, 3, 5], 'ppl')],
    [true, '', '']);
});

// ---------- Sauvegarde JSON ----------

test('Une sauvegarde exportée peut être importée à l\'identique', () => {
  const lues = verifierSauvegarde(creerSauvegarde(DONNEES, DATE));
  for (const [champ, valeur] of Object.entries(PROFIL)) egal(lues.profil[0][champ], valeur);
  egal(lues.reglages.at(-1), { cle: 'dernierExport', valeur: DATE.toISOString() });
});
test('Un fichier illisible est refusé', () => refuse(() => verifierSauvegarde('bonjour'), 'lisible'));
test('Le fichier d\'une autre app est refusé', () => refuse(() => verifierSauvegarde('{"a":1}'), 'ne vient pas'));
test('Une sauvegarde plus récente que l\'app est refusée', () => {
  const texte = creerSauvegarde(DONNEES, DATE).replace('"format": 1', '"format": 2');
  refuse(() => verifierSauvegarde(texte), 'plus récente');
});
test('Une table manquante ou incorrecte est refusée', () => {
  refuse(() => verifierSauvegarde(creerSauvegarde({ ...DONNEES, series: undefined }, DATE)), 'series');
  refuse(() => verifierSauvegarde(creerSauvegarde({ ...DONNEES, seances: [{}] }, DATE)), 'seances');
});
test('Un profil incorrect est refusé', () => {
  refuse(() => verifierSauvegarde(creerSauvegarde({ ...DONNEES, profil: [{ ...PROFIL, age: 5 }] }, DATE)), 'profil');
  refuse(() => verifierSauvegarde(creerSauvegarde({ ...DONNEES, profil: [] }, DATE)), 'profil');
});

// ---------- CSV ----------

test('Le CSV utilise le point-virgule et la virgule décimale', () => {
  const csv = creerCsv({
    seances: [{ id: 's1', date: '2026-12-22', nom: 'Haut; "A"' }],
    series: [{ id: 'a', seanceId: 's1', exerciceId: 'squat_barre', numero: 1, chargePrevue: 52.5,
      repetitionsPrevues: 8, chargeRealisee: 52.5, repetitionsRealisees: 9 }]
  });
  egal(csv.split('\r\n')[1], '2026-12-22;"Haut; ""A""";Squat;1;52,5;8;52,5;9');
});

// ---------- Rappel ----------

test('Le rappel apparaît au bout de 14 jours', () => {
  egal([
    exportARappeler('2026-12-08T10:00:00.000Z', PROFIL.creeLe, DATE),
    exportARappeler('2026-12-08T10:00:01.000Z', PROFIL.creeLe, DATE)
  ], [true, false]);
});
test('Sans export, le rappel compte depuis la création du profil', () => {
  egal([
    exportARappeler(undefined, '2026-12-01T10:00:00.000Z', DATE),
    exportARappeler(undefined, '2026-12-20T10:00:00.000Z', DATE)
  ], [true, false]);
});

// ---------- RM et charges ----------

const exo = (id) => EXERCICES.get(id);

test('60 kg × 8 donne un RM de 76 kg et 52,5 kg à la barre en volume', () => {
  egal([estimerRM(60, 8), chargeDepart(76, 'volume', exo('developpe_couche'))], [76, 52.5]);
});
test('Une seule répétition est déjà le RM', () => egal(estimerRM(100, 1), 100));
test('Le RM est refusé au-delà de 12 répétitions ou sans charge', () => {
  egal([estimerRM(60, 13), estimerRM(60, 0), estimerRM(0, 8), estimerRM(60, 7.5)], [null, null, null, null]);
});
test('La charge est arrondie selon le matériel, avec un minimum', () => {
  egal([arrondirCharge(53.2, 'machine'), arrondirCharge(53.2, 'barre'), arrondirCharge(13.1, 'halteres'),
    arrondirCharge(8, 'barre'), arrondirCharge(1, 'machine')], [55, 52.5, 14, 20, 5]);
});
test('Le pourcentage du RM dépend de l\'objectif', () => {
  const charge = (objectif) => chargeDepart(100, objectif, exo('squat_barre'));
  egal([charge('volume'), charge('force'), charge('endurance')], [70, 80, 55]);
});
test('En force, un exercice d\'isolation reste entre 8 et 12 répétitions', () => {
  const squat = prescrire(exo('squat_barre'), 'force', 'avance');
  const curl = prescrire(exo('curl_halteres'), 'force', 'avance');
  egal([squat.series, squat.repetitionsMin, squat.repetitionsMax], [5, 3, 6]);
  egal([curl.series, curl.repetitionsMin, curl.repetitionsMax], [4, 8, 12]);
});
test('Une ligne de RM vide est acceptée, une ligne incomplète est refusée', () => {
  egal([lireEssai('', ' ').vide, lireEssai('60', '').champ, lireEssai('', '8').champ, lireEssai('60', '15').champ],
    [true, 'repetitions', 'charge', 'repetitions']);
  egal(lireEssai('22,5', '10').rm, 30);
});

// ---------- Programme ----------

// Toutes les combinaisons de réponses : 2 lieux, 3 niveaux, 3 objectifs, 4 durées, 2 types, 5 fréquences.
function tousLesProfils() {
  const profils = [];
  for (const lieu of ['salle', 'maison'])
    for (const niveau of ['debutant', 'intermediaire', 'avance'])
      for (const objectif of ['volume', 'force', 'endurance'])
        for (const duree of [30, 45, 60, 90])
          for (const typeProgramme of ['haut_bas', 'ppl'])
            for (const nombre of [2, 3, 4, 5, 6])
              profils.push({ lieu, niveau, objectif, duree, typeProgramme, jours: [1, 2, 3, 4, 5, 6].slice(0, nombre) });
  return profils;
}
const PROGRAMMES = tousLesProfils().map((profil) => ({ profil, programme: creerProgramme(profil, DATE) }));

function pourChaqueSeance(verifier) {
  for (const { profil, programme } of PROGRAMMES) {
    for (const seance of programme.seances) {
      if (!verifier(seance, profil)) {
        throw new Error(`${seance.nom}, ${JSON.stringify(profil)}`);
      }
    }
  }
}

test('Les 720 profils possibles ont un programme de 3 à 8 exercices par séance', () => {
  egal(PROGRAMMES.length, 720);
  pourChaqueSeance((s) => s.exercices.length >= 3 && s.exercices.length <= 8);
});
test('Aucun exercice n\'est en double dans une séance', () => {
  pourChaqueSeance((s) => new Set(s.exercices.map((e) => e.exerciceId)).size === s.exercices.length);
});
test('La salle utilise des charges, la maison jamais, et aucune machine non confirmée n\'est choisie', () => {
  pourChaqueSeance((s, profil) => s.exercices.every((e) => {
    const exercice = exo(e.exerciceId);
    return avecCharge(exercice) === (profil.lieu === 'salle') && !exercice.aVerifier;
  }));
});
test('La durée choisie est respectée à 10 % près', () => {
  pourChaqueSeance((s, profil) => dureeEstimee(s.exercices) <= profil.duree * 1.1);
});
test('En salle, 1 h suffit pour travailler les dix groupes musculaires', () => {
  for (const { profil, programme } of PROGRAMMES) {
    if (profil.lieu !== 'salle' || profil.duree < 60 || profil.objectif === 'force') continue;
    if (profil.typeProgramme === 'ppl' && profil.jours.length < 3) continue; // l'app le déconseille
    const muscles = new Set(programme.seances.flatMap((s) => s.exercices.map((e) => exo(e.exerciceId).muscle)));
    if (muscles.size !== 10) throw new Error(`${[...muscles]} ${JSON.stringify(profil)}`);
  }
});
test('Le nombre de jours choisit une ou deux versions des séances', () => {
  const noms = (typeProgramme, nombre) => PROGRAMMES
    .find(({ profil }) => profil.typeProgramme === typeProgramme && profil.jours.length === nombre)
    .programme.seances.length;
  egal([noms('haut_bas', 3), noms('haut_bas', 4), noms('ppl', 5), noms('ppl', 6)], [2, 4, 5, 6]);
});
test('Une séance ratée est décalée au jour d\'entraînement suivant', () => {
  const programme = creerProgramme(PROFIL, DATE); // lundi et jeudi, haut / bas
  const suite = (jour) => prochainesSeances(programme, [1, 4], new Date(2026, 11, jour), 2)
    .map(({ date, aujourdhui, seance }) => [date.getDate(), aujourdhui, seance.nom]);
  egal(suite(21), [[21, true, 'Haut du corps'], [24, false, 'Bas du corps']]);
  // Le lundi 21 est raté : le haut du corps passe au jeudi 24.
  egal(suite(22), [[24, false, 'Haut du corps'], [28, false, 'Bas du corps']]);
});
test('Un programme exporté peut être importé, un exercice inconnu est refusé', () => {
  const programme = creerProgramme(PROFIL, DATE);
  verifierSauvegarde(creerSauvegarde({ ...DONNEES, programme: [programme] }, DATE));
  const texte = creerSauvegarde({ ...DONNEES, programme: [programme] }, DATE).replace('presse_pectoraux', 'inconnu');
  refuse(() => verifierSauvegarde(texte), 'programme');
});
test('Une charge incorrecte est refusée à l\'import', () => {
  const ligne = { exerciceId: 'squat_barre', essaiCharge: 60, essaiRepetitions: 8, rm: 76, charge: 52.5, reussites: 0, echecs: 0 };
  verifierSauvegarde(creerSauvegarde({ ...DONNEES, progression: [ligne] }, DATE));
  refuse(() => verifierSauvegarde(creerSauvegarde({ ...DONNEES, progression: [{ ...ligne, charge: '<b>' }] }, DATE)), 'charges');
});

test('En PPL, chaque jour garde la séance choisie', () => {
  const profil = validerProfil({ ...SAISIE, typeProgramme: 'ppl', jours: [1, 3, 5, 6],
    typesParJour: { 1: 'jambes', 3: 'poussee', 5: 'tirage', 6: 'jambes' } }).profil;
  const programme = creerProgramme(profil, DATE);
  egal(prochainesSeances(programme, profil.jours, new Date(2026, 11, 21), 5).map(({ seance }) => seance.nom),
    ['Legs A', 'Push', 'Pull', 'Legs B', 'Legs A']);
});
test('En PPL, un jour sans choix reçoit push, pull puis legs', () => {
  egal(validerProfil({ ...SAISIE, typeProgramme: 'ppl', jours: [1, 3, 5] }).profil.typesParJour,
    { 1: 'poussee', 3: 'tirage', 5: 'jambes' });
});
test('Le conseil signale un type de séance oublié', () => {
  egal(conseilProgramme([1, 3, 5], 'ppl', { 1: 'poussee', 3: 'poussee', 5: 'tirage' }).includes('Legs'), true);
});
test('En PPL, une séance ratée est à rattraper jusqu\'à ce qu\'elle soit faite', () => {
  const profil = validerProfil({ ...SAISIE, typeProgramme: 'ppl', jours: [1, 3, 5] }).profil;
  const programme = creerProgramme(profil, new Date(2026, 11, 14, 12)); // créé le lundi 14
  const ratees = (faites) => seancesRatees(programme, faites, new Date(2026, 11, 17, 12)).map((r) => r.seance.nom);
  egal(ratees([]), ['Push', 'Pull']);
  egal(ratees([{ cle: 'poussee_a', statut: 'terminee', date: '2026-12-15' }]), ['Pull']);
});
test('En haut / bas, seule la prochaine séance fait avancer le programme', () => {
  const programme = creerProgramme(PROFIL, DATE);
  egal([avancerProgramme(programme, 'haut_a').prochaine, avancerProgramme(programme, 'bas_a').prochaine], [1, 0]);
});

// ---------- Surcharge progressive ----------

const PRESCRIPTION = prescrire(exo('developpe_couche'), 'volume', 'debutant'); // 3 séries de 8 à 12
const LIGNE = { exerciceId: 'developpe_couche', essaiCharge: 60, essaiRepetitions: 8, rm: 76, charge: 50, reussites: 0, echecs: 0 };
const faire = (charge, ...repetitions) => repetitions.map((r) => ({ charge, repetitions: r }));
const suite = (ligne, series, prescription = PRESCRIPTION, crans = {}) =>
  decider({ ligne, prescription, series, crans, date: DATE });

test('La charge monte après 3 séances réussies de suite, et on repart à 8', () => {
  let resultat = { ligne: LIGNE };
  const actions = [1, 2, 3].map(() => {
    resultat = suite(resultat.ligne, faire(50, 12, 12, 12));
    return resultat.action;
  });
  egal(actions, ['garder', 'garder', 'augmenter']);
  egal([resultat.ligne.charge, resultat.ligne.objectifRepetitions, resultat.ligne.reussites], [52.5, 8, 0]);
});
test('Une séance moins bonne remet le compteur à zéro', () => {
  const resultat = suite({ ...LIGNE, reussites: 2 }, faire(50, 12, 12, 11));
  egal([resultat.action, resultat.ligne.reussites, resultat.ligne.objectifRepetitions], ['garder', 0, 12]);
});
test('Dans la fourchette, on vise une répétition de plus', () => {
  egal(suite(LIGNE, faire(50, 10, 9, 9)).ligne.objectifRepetitions, 10);
});
test('Une séance incomplète ne compte pas comme réussie', () => {
  const resultat = suite({ ...LIGNE, reussites: 2 }, faire(50, 12, 12));
  egal([resultat.action, resultat.ligne.charge], ['garder', 50]);
});
test('Deux échecs de suite allègent la charge de 10 %', () => {
  const premier = suite(LIGNE, faire(50, 8, 7, 6));
  const second = suite(premier.ligne, faire(50, 7, 7, 6));
  egal([premier.action, premier.ligne.charge, second.action, second.ligne.charge], ['garder', 50, 'baisser', 45]);
});
test('Une seule série trop courte n\'est pas un échec', () => egal(suite(LIGNE, faire(50, 9, 8, 7)).ligne.echecs, 0));
test('La barre à vide ne peut pas être allégée', () => {
  const resultat = suite({ ...LIGNE, charge: 20, echecs: 1 }, faire(20, 5, 5, 5));
  egal([resultat.action, resultat.ligne.charge], ['garder', 20]);
});
test('Une charge choisie par l\'utilisateur devient la référence', () => {
  const resultat = suite({ ...LIGNE, reussites: 2 }, faire(55, 12, 12, 12));
  egal([resultat.action, resultat.ligne.charge, resultat.ligne.reussites], ['garder', 55, 1]);
});
test('Les jambes montent de 5 %, et le cran modifié est respecté', () => {
  const presse = prescrire(exo('presse_cuisses'), 'volume', 'debutant');
  const ligne = { ...LIGNE, exerciceId: 'presse_cuisses', charge: 200, reussites: 2 };
  egal(suite(ligne, faire(200, 12, 12, 12), presse).ligne.charge, 210);
  egal(suite(ligne, faire(200, 12, 12, 12), presse, { presse_cuisses: 7 }).ligne.charge, 207);
});
test('Sans RM, la charge la plus lourde réussie est retenue', () => {
  const resultat = suite(undefined, [...faire(40, 12), ...faire(45, 10), ...faire(50, 6)]);
  egal([resultat.action, resultat.ligne.charge], ['trouver', 45]);
  egal([chargeSuivante(40, 12, PRESCRIPTION, {}), chargeSuivante(40, 10, PRESCRIPTION, {}), chargeSuivante(40, 5, PRESCRIPTION, {})],
    [45, 40, 35]);
});
test('Après plus de 14 jours, la charge du jour est allégée', () => {
  const jour = (derniere) => objectifDuJour({ ...LIGNE, derniere, objectifRepetitions: 11 }, PRESCRIPTION, {}, DATE);
  egal(jour('2026-12-07T10:00:00.000Z'), { charge: 45, repetitions: 8, reprise: true });
  egal(jour('2026-12-08T10:00:00.000Z'), { charge: 50, repetitions: 11, reprise: false });
});
test('Au poids du corps, 3 réussites mènent à une variante plus difficile', () => {
  const pompes = prescrire(exo('pompes'), 'volume', 'debutant');
  const ligne = { exerciceId: 'pompes', rm: null, charge: null, reussites: 2, echecs: 0 };
  const resultat = suite(ligne, faire(null, 12, 12, 12), pompes);
  egal([resultat.action, resultat.remplacant, resultat.ligne.charge], ['variante', 'pompes_pieds_sureleves', null]);
  egal([variante('pompes', -1), variante('releve_jambes', 1), variante('squat_barre', 1)], ['pompes_genoux', null, null]);
});

// ---------- Séance et remplacement ----------

test('Une série refuse une charge vide ou des répétitions à virgule', () => {
  const barre = exo('squat_barre');
  egal([lireSerie(barre, '', '8').champ, lireSerie(barre, '50', '8,5').champ, lireSerie(barre, '50', '').champ],
    ['charge', 'repetitions', 'repetitions']);
  egal([lireSerie(barre, '52,5', '0'), lireSerie(exo('pompes'), undefined, '15')],
    [{ charge: 52.5, repetitions: 0 }, { charge: null, repetitions: 15 }]);
});
test('Les alternatives visent le même muscle, sans charge à la maison', () => {
  const salle = alternatives('presse_pectoraux', ['presse_pectoraux', 'ecarte_pectoraux'], 'salle');
  egal(salle.every((e) => e.muscle === 'pectoraux') && !salle.some((e) => e.id === 'ecarte_pectoraux'), true);
  egal(alternatives('pompes', ['pompes'], 'maison').some(avecCharge), false);
});
test('Un remplacement change une seule séance et adapte les séries', () => {
  const programme = creerProgramme(PROFIL, DATE);
  const change = remplacerDansProgramme(programme, 'haut_a', 'presse_pectoraux', 'ecarte_poulie', PROFIL);
  egal(change.seances[0].exercices[0], prescrire(exo('ecarte_poulie'), 'volume', 'debutant'));
  egal(change.seances[1], programme.seances[1]);
});

test('Corriger une séance repart de la situation d\'avant', () => {
  const seance = { id: 's1', exercices: [PRESCRIPTION, prescrire(exo('curl_machine'), 'volume', 'debutant')] };
  const series = (repetitions) => [1, 2, 3].map((numero) => (
    { exerciceId: 'developpe_couche', numero, chargeRealisee: 50, repetitionsRealisees: repetitions }));
  const calcul = (repetitions) => calculerDecisions({
    seance, series: series(repetitions), lignes: [{ ...LIGNE, reussites: 2 }], crans: {}, date: DATE });
  egal([calcul(12).nouvelles[0].charge, calcul(10).nouvelles[0].charge], [52.5, 50]);
  egal(calcul(12).decisions.length, 1); // le curl n'a pas été fait
});
test('Seules les charges décidées par la séance sont recalculées', () => {
  const lignes = [{ exerciceId: 'squat_barre', seanceId: 's1' }, { exerciceId: 'pompes', seanceId: 's2' }, { exerciceId: 'crunch' }];
  egal(lignesModifiables({ id: 's1', avant: { lignes: [] } }, lignes).map((l) => l.exerciceId), ['squat_barre']);
  egal(lignesModifiables({ id: 's1' }, lignes), []);
});

// ---------- Repos, échauffement, calendrier et graphique ----------

test('Le repos choisi pour un exercice passe avant le repos général', () => {
  const e = { exerciceId: 'squat_barre', repos: 120 };
  egal([reposEffectif(e, undefined), reposEffectif(e, { defaut: 90 }), reposEffectif(e, { defaut: 90, exercices: { squat_barre: 200 } })],
    [120, 90, 200]);
  egal([changerRepos(120, 15), changerRepos(15, -15), changerRepos(600, 15)], [135, 15, 600]);
});
test('Les réglages incorrects sont ignorés à l\'import', () => {
  const reglages = [
    { cle: 'repos', valeur: { defaut: 5, exercices: { squat_barre: 90, inconnu: 90, pompes: '<b>' } } },
    { cle: 'calendrier', valeur: { heures: { 1: '18:30', 2: '25:00', 9: '10:00' }, rappel: 'x' } }
  ];
  const lus = verifierSauvegarde(creerSauvegarde({ ...DONNEES, reglages }, DATE)).reglages;
  egal(lus.find((r) => r.cle === 'repos').valeur, { defaut: null, exercices: { squat_barre: 90 } });
  egal(lus.find((r) => r.cle === 'calendrier').valeur, { heures: { 1: '18:30' }, rappel: 'veille' });
});
test('Chaque séance a un échauffement adapté, sans aucun chiffre', () => {
  pourChaqueSeance((s, profil) => {
    const mouvements = echauffement(s.cle, profil.lieu, s.exercices.map((e) => e.exerciceId));
    return mouvements.length === 6 && mouvements.every((m) => m && !/\d|undefined/.test(m));
  });
  egal(echauffement('jambes_a', 'salle', ['presse_cuisses']).at(-1), 'Presse à cuisses, avec une charge très légère');
});
test('Le calendrier répète chaque séance à la bonne heure', () => {
  const profil = validerProfil({ ...SAISIE, typeProgramme: 'ppl', jours: [1, 3, 5] }).profil;
  const programme = creerProgramme(profil, DATE);
  const ics = creerCalendrier({ profil, programme, reglage: { heures: { 3: '07:15' }, rappel: 'deux' }, depart: new Date(2026, 11, 23, 6) });
  egal(ics.match(/BEGIN:VEVENT/g).length, 3);
  egal(ics.match(/BEGIN:VALARM/g).length, 6);
  egal([ics.includes('DTSTART:20261223T071500'), ics.includes('DTEND:20261223T082300'), ics.includes('DTSTART:20261225T180000')], [true, true, true]);
  egal(ics.match(/RRULE:.*/g)[0].trim(), 'RRULE:FREQ=WEEKLY;INTERVAL=1');
  egal(ics.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75), true);
});
test('En haut / bas, le calendrier respecte l\'alternance', () => {
  // 3 jours pour 2 séances : le cycle complet dure 2 semaines, donc 6 événements.
  const profil = validerProfil({ ...SAISIE, jours: [1, 3, 5] }).profil;
  const ics = creerCalendrier({ profil, programme: creerProgramme(profil, DATE), reglage: {}, depart: new Date(2026, 11, 21, 6) });
  egal(ics.match(/SUMMARY:.*/g).map((l) => l.trim().split(' ')[2]), ['Haut', 'Bas', 'Haut', 'Bas', 'Haut', 'Bas']);
  egal(ics.match(/INTERVAL=2/g).length, 6);
});
test('Une heure doit être valide', () => egal(['07:15', '24:00', '7:15', ''].map(heureCorrecte), [true, false, false, false]));
test('Le graphique garde la charge la plus lourde de chaque jour', () => {
  const seances = [
    { id: 'a', date: '2026-12-21', statut: 'terminee' }, { id: 'b', date: '2026-12-14', statut: 'terminee' },
    { id: 'c', date: '2026-12-22', statut: 'en_cours' }];
  const serie = (seanceId, exerciceId, chargeRealisee) => ({ seanceId, exerciceId, chargeRealisee, repetitionsRealisees: 8 });
  const points = pointsParExercice(seances, [serie('a', 'squat_barre', 60), serie('a', 'squat_barre', 65),
    serie('b', 'squat_barre', 55), serie('c', 'squat_barre', 99), serie('a', 'pompes', null)]);
  egal([...points], [['squat_barre', [{ date: '2026-12-14', charge: 55 }, { date: '2026-12-21', charge: 65 }]]]);
});
test('Les graduations encadrent toujours les valeurs', () => {
  for (const [min, max] of [[50, 50], [0.5, 2], [47.5, 102.5], [5, 300], [20, 1000]]) {
    const g = graduations(min, max);
    if (g[0] > min || g.at(-1) < max || g.length < 2 || g.length > 7) throw new Error(`${min}-${max} : ${g}`);
  }
});

// ---------- Séances libres et groupes ----------

const LIBRE = { id: 'l1', nom: 'Bras', lieu: 'salle', exercices: ['curl_poulie', 'extension_poulie'] };
test('Une séance libre correcte est gardée à l\'import, une incorrecte est ignorée', () => {
  egal(seanceLibreCorrecte(LIBRE), true);
  const fausses = [null, { ...LIBRE, nom: ' ' }, { ...LIBRE, exercices: [] }, { ...LIBRE, exercices: ['inconnu'] },
    { ...LIBRE, exercices: ['curl_poulie', 'curl_poulie'] }, { ...LIBRE, lieu: 'maison' }];
  egal(fausses.some(seanceLibreCorrecte), false);
  const reglages = [{ cle: 'seancesLibres', valeur: [LIBRE, ...fausses] }];
  const lus = verifierSauvegarde(creerSauvegarde({ ...DONNEES, reglages }, DATE)).reglages;
  egal(lus.find((r) => r.cle === 'seancesLibres').valeur, [LIBRE]);
});
test('Une séance libre a un échauffement adapté à ses exercices', () => {
  for (const ids of [['squat_barre', 'curl_poulie', 'curl_jambes'], ['pompes'], ['crunch'], ['curl_poulie']]) {
    const mouvements = echauffement('libre', 'salle', ids);
    if (mouvements.length !== 6 || mouvements.some((m) => !m || m.includes('undefined'))) throw new Error(ids.join());
  }
  egal(echauffement('libre', 'salle', ['squat_barre', 'curl_poulie', 'curl_jambes'])[0], 'Marche rapide sur tapis, légèrement en pente');
});
test('Chaque exercice a un groupe, le même que dans le programme PPL', () => {
  egal([...EXERCICES.values()].every((e) => Object.hasOwn(GROUPES, groupeDe(e))), true);
  for (const { profil, programme } of PROGRAMMES) {
    if (profil.typeProgramme !== 'ppl') continue;
    for (const { cle, exercices } of programme.seances) {
      const faux = exercices.find((e) => ![cle.slice(0, -2), 'abdos'].includes(groupeDe(exo(e.exerciceId))));
      if (faux) throw new Error(`${faux.exerciceId} dans ${cle}`);
    }
  }
});

// ---------- Bilan, ajout, suppression et piste sonore ----------

test('Les kilos comptent les deux haltères, sauf derrière la nuque', () => {
  const kilos = (exerciceId, chargeRealisee) => kilosDe({ exerciceId, chargeRealisee, repetitionsRealisees: 10 });
  egal([kilos('squat_barre', 60), kilos('curl_halteres', 12), kilos('extension_nuque', 12), kilos('pompes', null)],
    [600, 240, 120, 0]);
});
test('La dépense au repos suit le poids, la taille et l\'âge', () => {
  egal(depenseRepos({ poids: 75, taille: 178, age: 25 }), 1659.5);
});
test('L\'intensité dépend de l\'exercice', () => {
  egal([metDe(exo('squat_barre'), { repetitionsMax: 12 }), metDe(exo('squat_barre'), { repetitionsMax: 6 }),
    metDe(exo('curl_poulie'), { repetitionsMax: 12 }), metDe(exo('pompes'), { repetitionsMax: 12 })], [5, 6, 3.5, 3]);
});
test('Le bilan additionne kilos, durée et calories, et ignore les longues pauses', () => {
  const a = (minutes) => new Date(DATE.getTime() + minutes * 60000).toISOString();
  const serie = (minutes, exerciceId, chargeRealisee) => ({ exerciceId, chargeRealisee, repetitionsRealisees: 10, valideeLe: a(minutes) });
  const seance = { debut: a(0), fin: a(22), exercices: [], morpho: { poids: 75, taille: 178, age: 25 } };
  const series = [serie(10, 'squat_barre', 60), serie(13, 'squat_barre', 60), serie(20, 'pompes', null)];
  // 10 min à 3,5 MET, 3 min à 5 MET et 7 min à 3 MET, pour 1 659,5 kcal par jour.
  egal(calculerBilan(seance, series, null),
    { kilos: 1200, minutes: 22, kcal: 82, series: 3, repetitions: 30, repetitionsCorps: 10 });
  const pause = calculerBilan({ ...seance, fin: a(602) }, [series[0], serie(600, 'squat_barre', 60)], null);
  egal(pause.minutes, 27); // 10 min, 15 min au lieu de 590, puis 2 min
});
test('Après une suppression, le bloc ouvert reste le bon', () => {
  egal([positionApresSuppression(2, 0, 4), positionApresSuppression(1, 1, 4), positionApresSuppression(3, 3, 4), positionApresSuppression(0, 2, 4)],
    [1, 1, 2, 0]);
});
test('L\'ajout propose le bon groupe, sans doublon ni charge à la maison', () => {
  const salle = exercicesAjoutables('jambes', ['squat_barre'], 'salle');
  egal(salle.length > 5 && salle.every((e) => groupeDe(e) === 'jambes' && e.id !== 'squat_barre'), true);
  egal(exercicesAjoutables('poussee', [], 'maison').some(avecCharge), false);
});
test('La piste contient le silence demandé, puis la voix', () => {
  const vue = new DataView(creerPiste(2, new Float32Array([0.5, -2]), 100));
  egal([vue.byteLength, vue.getUint32(40, true), vue.getInt16(44 + 398, true), vue.getInt16(44 + 400, true), vue.getInt16(44 + 402, true)],
    [448, 404, 0, 16383, -32767]);
});

// ---------- Calendrier du mois et changement d'un seul paramètre ----------

const PPL = { ...PROFIL, typeProgramme: 'ppl', jours: [1, 3, 5], typesParJour: { 1: 'poussee', 3: 'tirage', 5: 'jambes' } };
const MARDI = new Date(2026, 11, 22, 10);
const contexte = (profil, seances = [], maintenant = MARDI) => ({
  programme: creerProgramme(profil, new Date(2026, 11, 20)), jours: profil.jours, seances, maintenant
});
const terminee = (cle, date) => ({
  id: date, cle, nom: 'Push', statut: 'terminee', date, debut: `${date}T10:00:00`, fin: `${date}T10:30:00`, exercices: []
});

test('Le mois montre une case par jour, avec les séances à venir seulement', () => {
  const mois = etatsDuMois(2026, 11, contexte(PPL));
  egal(mois.length, 31);
  egal(mois.filter((j) => j.prevue).map((j) => `${j.date.getDate()} ${j.prevue.nom}`),
    ['23 Pull', '25 Legs', '28 Push', '30 Pull']);
});
test('Une séance ratée est à rattraper, une séance faite ne l\'est plus', () => {
  const lundi = (seances) => etatsJours({ ...contexte(PPL, seances), debut: lundiDe(MARDI), nombre: 7 })[0];
  egal([lundi([]).ratee?.nom, lundi([]).faites.length], ['Push', 0]);
  const faite = lundi([terminee('poussee_a', '2026-12-21')]);
  egal([faite.ratee, faite.faites.length], [null, 1]);
});
test('Une séance faite aujourd\'hui n\'est plus prévue aujourd\'hui', () => {
  const mercredi = new Date(2026, 11, 23, 20);
  const jour = etatsDuMois(2026, 11, contexte(PPL, [terminee('tirage_a', '2026-12-23')], mercredi))[22];
  egal([jour.aujourdhui, jour.faites.length, jour.prevue], [true, 1, null]);
});
test('Un mois lointain est rempli jusqu\'au bout, un mois passé reste vide', () => {
  const lointain = etatsDuMois(2027, 10, contexte(PPL));
  egal(lointain.filter((j) => PPL.jours.includes(j.date.getDay() || 7)).every((j) => j.prevue), true);
  egal(etatsDuMois(2026, 9, contexte(PPL)).some((j) => j.prevue), false);
});
test('Le nom court et la couleur suivent le type de séance', () => {
  egal([nomCourt({ cle: 'haut_a', nom: 'Haut du corps A' }), nomCourt({ cle: 'libre', nom: 'Ma séance' })], ['Haut A', 'Libre']);
  egal([teinteDe('poussee_b'), teinteDe('bas_a'), teinteDe('libre')], ['teinte-rouge', 'teinte-noir', 'teinte-libre']);
});
test('Les totaux additionnent les séances', () => {
  const seance = terminee('poussee_a', '2026-12-21');
  const serie = { seanceId: seance.id, exerciceId: 'developpe_couche', chargeRealisee: 50, repetitionsRealisees: 10, valideeLe: '2026-12-21T10:10:00' };
  const { seances, kilos } = totaux([seance], [serie, { ...serie, seanceId: 'autre' }], PROFIL);
  egal([seances, kilos], [1, 500]);
});
test('Changer de jours garde les exercices modifiés, changer de niveau les recrée', () => {
  const ancien = modifierSeanceProgramme(creerProgramme(PPL, DATE), 'poussee_a', (liste) => liste.slice(0, 2));
  const apres = (changement) => reprendreExercices(ancien, creerProgramme({ ...PPL, ...changement }, DATE))
    .seances.find((s) => s.cle === 'poussee_a').exercices.length;
  egal(apres({ jours: [2, 4, 6], typesParJour: { 2: 'poussee', 4: 'tirage', 6: 'jambes' } }), 2);
  egal(apres({ niveau: 'avance' }) > 2, true);
});

// ---------- Lancement ----------

let echecs = 0;
for (const { nom, action } of tests) {
  const ligne = document.createElement('li');
  try {
    action();
    ligne.textContent = `Réussi : ${nom}`;
  } catch (erreur) {
    echecs += 1;
    ligne.className = 'erreur';
    ligne.textContent = `Échec : ${nom} (${erreur.message})`;
  }
  document.getElementById('liste').append(ligne);
}
document.getElementById('resume').textContent = echecs === 0
  ? `Tous les tests sont réussis (${tests.length} sur ${tests.length}).`
  : `${echecs} test(s) en échec sur ${tests.length}.`;
