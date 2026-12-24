// Onglet « Aujourd'hui » : la semaine en cours, la séance à faire et les rappels.

import { lireReglage, toutLire } from '../db.js';
import { etatsJours, lundiDe, nomCourt, teinteDe, totaux } from '../agenda.js';
import { dureeEstimee } from '../calculs.js';
import { heureDuJour } from '../calendrier.js';
import { MINUTES_ECHAUFFEMENT } from '../echauffement.js';
import { JOURS } from '../profil.js';
import {
  dateLocale, dessinerAffiche, dessinerExercices, echapper, formaterCharge, formaterDate, formaterDuree, formaterJour
} from '../interface.js';
import { lireSeancesLibres } from '../libre.js';
import { prochainesSeances, seancesRatees } from '../programme.js';
import { exportARappeler } from '../sauvegarde.js';
import { commencerSeance, commencerSeanceLibre, seanceEnCours } from '../seance.js';

function dateDuJour() {
  const texte = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
  }).format(new Date());
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}

export async function afficherAujourdhui(contenu, { profil, programme, allerVers }) {
  const maintenant = new Date();
  const { progression, seances, series } = await toutLire();
  const charges = new Map(progression.map((ligne) => [ligne.exerciceId, ligne.charge]));
  const repos = await lireReglage('repos');
  const calendrier = await lireReglage('calendrier');
  const libres = await lireSeancesLibres();
  const rappel = exportARappeler(await lireReglage('dernierExport'), profil.creeLe, maintenant);
  const enCours = seanceEnCours(seances);
  const faite = seances.find((s) => s.statut === 'terminee' && s.date === dateLocale(maintenant));

  const demain = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate() + 1);
  const [{ date, aujourdhui, seance }] =
    prochainesSeances(programme, profil.jours, faite ? demain : maintenant, 1);
  const duJour = aujourdhui && !faite;
  const ratees = seancesRatees(programme, seances, maintenant)
    .filter(({ seance: ratee }) => !(duJour && ratee.cle === seance.cle));

  const heure = heureDuJour(calendrier, date.getDay() || 7);
  const minutes = dureeEstimee(seance.exercices, repos) + MINUTES_ECHAUFFEMENT;

  const semaine = etatsJours({ debut: lundiDe(maintenant), nombre: 7, programme, jours: profil.jours, seances, maintenant });
  const bilanSemaine = dessinerTotaux(totaux(semaine.flatMap((j) => j.faites), series, profil), profil.jours.length);

  contenu.innerHTML = `
    <p class="date">${dateDuJour()}</p>
    ${dessinerSemaine(semaine)}
    ${enCours ? dessinerEnCours(enCours) + bilanSemaine : `
      ${dessinerAffiche({
        teinte: teinteDe(seance.cle),
        niveau: 'h1',
        surtitre: duJour ? 'Séance du jour' : `${faite ? 'Séance terminée' : 'Jour de repos'} · prochaine séance`,
        titre: seance.nom,
        exerciceId: seance.exercices[0].exerciceId,
        infos: [
          ...(duJour ? [] : [['jours', formaterJour(date)]]),
          ...(calendrier ? [['heures', heure]] : []),
          ['duree', `${minutes} min`],
          ['haltere', `${seance.exercices.length} exercice${seance.exercices.length > 1 ? 's' : ''}`]
        ],
        suite: duJour ? `<button type="button" class="clair" data-commencer="${seance.cle}">Commencer</button>` : ''
      })}
      ${ratees.map(({ date: prevue, seance: ratee }) => `
        <div class="rappel">
          <span><strong>${echapper(ratee.nom)}</strong> à rattraper<span class="detail doux">Prévue ${formaterJour(prevue).toLowerCase()}</span></span>
          <button type="button" class="secondaire" data-commencer="${ratee.cle}" aria-label="Rattraper ${echapper(ratee.nom)}">Rattraper</button>
        </div>`).join('')}
      ${bilanSemaine}
      <section class="carte">
        <h2>${duJour ? 'Au programme' : 'Au programme de la prochaine séance'}</h2>
        ${dessinerExercices(seance.exercices, charges)}
      </section>
      <a class="bouton secondaire large" href="#libre">Créer ma séance</a>
      <details>
        <summary>Autres séances</summary>
        <div class="pile">
          ${duJour ? `
            <button type="button" class="secondaire" data-commencer="${seance.cle}" data-ailleurs>
              ${echapper(seance.nom)} ${profil.lieu === 'salle' ? 'à la maison, sans matériel' : 'à la salle'}
            </button>` : ''}
          ${programme.seances.filter((s) => !duJour || s.cle !== seance.cle).map((s) => `
            <button type="button" class="secondaire" data-commencer="${s.cle}">${echapper(s.nom)}</button>`).join('')}
          ${libres.map((s, i) => `
            <button type="button" class="secondaire" data-libre="${i}">${echapper(s.nom)}</button>`).join('')}
        </div>
      </details>`}
    <p id="erreur-generale" class="erreur" role="alert"></p>
    ${rappel ? `
      <div class="rappel">
        <span>Pense à sauvegarder tes données</span>
        <a class="bouton secondaire" href="#reglages">Sauvegarder</a>
      </div>` : ''}
  `;

  for (const bouton of contenu.querySelectorAll('[data-commencer], [data-libre]')) {
    bouton.addEventListener('click', async () => {
      const autreLieu = profil.lieu === 'salle' ? 'maison' : 'salle';
      try {
        if (bouton.dataset.libre) {
          const { nom, lieu, exercices: ids } = libres[bouton.dataset.libre];
          await commencerSeanceLibre({ nom, lieu, ids, profil });
        } else {
          await commencerSeance({
            cle: bouton.dataset.commencer,
            lieu: 'ailleurs' in bouton.dataset ? autreLieu : profil.lieu,
            profil,
            programme
          });
        }
        allerVers('seance');
      } catch (erreur) {
        console.error(erreur);
        contenu.querySelector('#erreur-generale').textContent = 'La séance n\'a pas pu démarrer. Réessaie.';
      }
    });
  }
}

// Sept cases, du lundi au dimanche : séance faite, prévue ou repos.
function dessinerSemaine(semaine) {
  return `
    <ul class="semaine" aria-label="Ma semaine">
      ${semaine.map(({ date, aujourdhui, faites, prevue, ratee }, i) => {
        const seance = faites[0] ?? prevue ?? ratee;
        const statut = faites.length ? 'faite' : prevue ? 'prevue' : ratee ? 'ratee' : '';
        const lu = { faite: 'faite', prevue: 'prévue', ratee: 'à rattraper' }[statut];
        return `
          <li class="cal-case ${statut} ${seance ? teinteDe(seance.cle) : ''} ${aujourdhui ? 'aujourdhui' : ''}">
            <span class="invisible">${formaterJour(date)}, ${seance ? `${echapper(seance.nom)}, ${lu}` : 'repos'}</span>
            <span class="cal-jour" aria-hidden="true">${JOURS[i].court}</span>
            <span class="cal-numero" aria-hidden="true">${date.getDate()}</span>
            ${seance ? `<span class="cal-nom" aria-hidden="true">${echapper(nomCourt(seance))}</span>` : ''}
          </li>`;
      }).join('')}
    </ul>`;
}

// Anneau des séances faites, puis kilos et temps de la semaine.
function dessinerTotaux({ seances, kilos, minutes }, but) {
  const tour = 2 * Math.PI * 26;
  const part = Math.min(1, seances / but) * tour;
  return `
    <section class="panneau totaux" aria-label="Cette semaine">
      <div class="anneau">
        <svg viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="32" r="26"/>
          ${seances ? `<circle class="fait" cx="32" cy="32" r="26" stroke-dasharray="${part} ${tour}" transform="rotate(-90 32 32)"/>` : ''}
        </svg>
        <strong>${seances}/${but}</strong>
      </div>
      <dl>
        <div><dt>Séances cette semaine</dt><dd class="invisible">${seances} sur ${but}</dd></div>
        <div><dt>Soulevés</dt><dd>${formaterCharge(kilos)}</dd></div>
        <div><dt>Temps en séance</dt><dd>${formaterDuree(minutes)}</dd></div>
      </dl>
    </section>`;
}

function dessinerEnCours(seance) {
  return dessinerAffiche({
    teinte: teinteDe(seance.cle),
    niveau: 'h1',
    surtitre: 'Séance en cours',
    titre: seance.nom,
    exerciceId: seance.exercices[seance.position].exerciceId,
    infos: [['duree', `Commencée le ${formaterDate(seance.debut)}`]],
    suite: '<a class="bouton clair" href="#seance">Reprendre</a>'
  });
}
