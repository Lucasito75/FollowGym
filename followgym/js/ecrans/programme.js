// Onglet « Programme » : les prochaines séances et le détail de chacune.

import { ecrirePlusieurs, toutLire } from '../db.js';
import { avecCharge } from '../exercices.js';
import { dureeEstimee } from '../calculs.js';
import { exercicesACharger, prochainesSeances, remplacerDansProgramme } from '../programme.js';
import { dessinerExercices, echapper, formaterJour } from '../interface.js';
import { choisirAlternative } from './remplacer.js';

export async function afficherProgramme(contenu, { profil, programme, allerVers }) {
  const charges = new Map((await toutLire()).progression.map((ligne) => [ligne.exerciceId, ligne.charge]));
  const aCharger = exercicesACharger(programme);
  const manquants = aCharger.filter((e) => e.principal && avecCharge(e) && !charges.has(e.id)).length;
  const prochaines = prochainesSeances(programme, profil.jours, new Date(), profil.jours.length);

  contenu.innerHTML = `
    <h1>Programme</h1>
    <section class="carte">
      <h2>Prochaines séances</h2>
      <dl class="infos">
        ${prochaines.map(({ date, aujourdhui, seance }) => `
          <div><dt>${aujourdhui ? 'Aujourd\'hui' : formaterJour(date)}</dt><dd>${echapper(seance.nom)}</dd></div>`).join('')}
      </dl>
      ${programme.parJour ? '<a class="bouton secondaire" href="#profil-jours">Choisir la séance de chaque jour</a>' : ''}
    </section>
    ${aCharger.length === 0 ? '' : `
      <section class="carte">
        <h2>${manquants ? 'Tes charges de départ' : 'Tes RM sont renseignés'}</h2>
        <p class="doux">${manquants
          ? `RM à renseigner pour ${manquants} exercice${manquants > 1 ? 's' : ''}. Sinon, la première séance servira à trouver ta charge.`
          : 'Tu peux les corriger à tout moment.'}</p>
        <a class="bouton secondaire" href="#rm">${manquants ? 'Renseigner mes RM' : 'Modifier mes RM'}</a>
      </section>`}
    ${conseils(profil).map((texte) => `<p class="conseil">${texte}</p>`).join('')}
    <p id="erreur-generale" class="erreur" role="alert"></p>
    ${programme.seances.map((seance) => `
      <section class="carte">
        <h2>${echapper(seance.nom)}</h2>
        <p class="doux">Environ ${dureeEstimee(seance.exercices)} min, sans l'échauffement</p>
        ${dessinerExercices(seance.exercices, charges, seance.cle)}
      </section>`).join('')}
  `;

  contenu.addEventListener('click', async (evenement) => {
    const bouton = evenement.target.closest('[data-remplacer]');
    if (!bouton) return;
    const { remplacer: ancienId, seance: cle } = bouton.dataset;
    const seance = programme.seances.find((s) => s.cle === cle);
    const choix = await choisirAlternative({
      exerciceId: ancienId,
      dejaPresents: seance.exercices.map((e) => e.exerciceId),
      lieu: profil.lieu,
      proposerDurable: false
    });
    if (!choix) return;
    try {
      const ligne = remplacerDansProgramme(programme, cle, ancienId, choix.nouveauId, profil);
      await ecrirePlusieurs([{ table: 'programme', ligne }]);
      allerVers('programme');
    } catch (erreur) {
      console.error(erreur);
      contenu.querySelector('#erreur-generale').textContent = 'Le remplacement n\'a pas pu être enregistré. Réessaie.';
    }
  });
}

function conseils(profil) {
  const textes = [];
  if (profil.lieu === 'maison') {
    textes.push('Sans matériel, le dos est peu sollicité et les biceps ne sont pas ciblés. Pour les développer, prévois aussi des séances en salle.');
    if (profil.objectif === 'force') {
      textes.push('Sans charge, la force progresse peu. Ton programme à la maison suit donc les répétitions du volume.');
    }
  } else if (profil.objectif === 'force') {
    textes.push('Seuls les exercices principaux se travaillent très lourd. Les autres restent entre 8 et 12 répétitions pour ménager tes articulations.');
  }
  return textes;
}
