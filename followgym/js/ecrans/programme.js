// Onglet « Programme » : les prochaines séances et le détail de chacune.

import { ecrirePlusieurs, lireReglage, toutLire } from '../db.js';
import { dureeEstimee } from '../calculs.js';
import { heureDuJour, signatureCalendrier } from '../calendrier.js';
import { MINUTES_ECHAUFFEMENT } from '../echauffement.js';
import { exercicesACharger, prochainesSeances, remplacerDansProgramme } from '../programme.js';
import { dateLocale, dessinerExercices, echapper, formaterJour } from '../interface.js';
import { choisirAlternative } from './remplacer.js';

export async function afficherProgramme(contenu, { profil, programme, allerVers }) {
  const { progression, seances } = await toutLire();
  const charges = new Map(progression.map((ligne) => [ligne.exerciceId, ligne.charge]));
  const repos = await lireReglage('repos');
  const calendrier = await lireReglage('calendrier');
  const perime = calendrier?.exporte && calendrier.exporte !== signatureCalendrier(profil, programme, calendrier);
  const aCharger = exercicesACharger(programme);
  const manquants = aCharger.filter((e) => e.principal && !charges.has(e.id)).length;
  // Une fois la séance du jour terminée, la liste commence au lendemain.
  const depart = new Date();
  if (seances.some((s) => s.statut === 'terminee' && s.date === dateLocale(depart))) depart.setDate(depart.getDate() + 1);
  const prochaines = prochainesSeances(programme, profil.jours, depart, profil.jours.length);

  contenu.innerHTML = `
    <h1>Programme</h1>
    <section class="carte">
      <dl class="infos">
        ${prochaines.map(({ date, seance }) => `
          <div><dt>${dateLocale(date) === dateLocale(new Date()) ? 'Aujourd\'hui' : formaterJour(date)}</dt><dd>${echapper(seance.nom)}${calendrier ? `, ${heureDuJour(calendrier, date.getDay() || 7)}` : ''}</dd></div>`).join('')}
      </dl>
    </section>
    <nav class="menu" aria-label="Réglages du programme">
      ${programme.parJour ? '<a href="#profil-jours">Choisir la séance de chaque jour</a>' : ''}
      <a href="#calendrier">Heures et calendrier iPhone${perime ? '<span class="detail erreur">Ton calendrier n\'est plus à jour</span>' : ''}</a>
      ${aCharger.length ? `<a href="#rm">Mes RM${manquants ? `<span class="detail doux">${manquants} à renseigner, facultatif</span>` : ''}</a>` : ''}
    </nav>
    <h2>Mes séances</h2>
    <p id="erreur-generale" class="erreur" role="alert"></p>
    ${programme.seances.map((seance, i) => `
      <details class="seance-programme" ${i === 0 ? 'open' : ''}>
        <summary>${echapper(seance.nom)} <span class="doux">· ${dureeEstimee(seance.exercices, repos) + MINUTES_ECHAUFFEMENT} min</span></summary>
        ${dessinerExercices(seance.exercices, charges, seance.cle)}
        <button type="button" class="lien gauche" data-modifier>Remplacer un exercice</button>
      </details>`).join('')}
    ${conseils(profil).map((texte) => `<p class="doux">${texte}</p>`).join('')}
  `;

  // Les boutons « Remplacer » n'apparaissent qu'à la demande.
  for (const bouton of contenu.querySelectorAll('[data-modifier]')) {
    bouton.addEventListener('click', () => {
      const boutons = [...bouton.parentElement.querySelectorAll('[data-remplacer]')];
      for (const b of boutons) b.hidden = false;
      bouton.hidden = true;
      boutons[0].focus();
    });
  }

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
