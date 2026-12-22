// Onglet « Aujourd'hui » : la date, les rappels et la séance à faire.

import { lireReglage, toutLire } from '../db.js';
import { dureeEstimee } from '../calculs.js';
import { dateLocale, dessinerExercices, echapper, formaterDate, formaterJour } from '../interface.js';
import { prochainesSeances, seancesRatees } from '../programme.js';
import { exportARappeler } from '../sauvegarde.js';
import { commencerSeance, seanceEnCours } from '../seance.js';

function dateDuJour() {
  const texte = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
  }).format(new Date());
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}

// Vrai si l'app a été ouverte depuis l'écran d'accueil.
function estInstallee() {
  return navigator.standalone === true
    || window.matchMedia('(display-mode: standalone)').matches;
}

export async function afficherAujourdhui(contenu, { profil, programme, allerVers }) {
  const maintenant = new Date();
  const { progression, seances } = await toutLire();
  const charges = new Map(progression.map((ligne) => [ligne.exerciceId, ligne.charge]));
  const rappel = exportARappeler(await lireReglage('dernierExport'), profil.creeLe, maintenant);
  const enCours = seanceEnCours(seances);
  const faite = seances.find((s) => s.statut === 'terminee' && s.date === dateLocale(maintenant));

  const demain = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate() + 1);
  const [{ date, aujourdhui, seance }] =
    prochainesSeances(programme, profil.jours, faite ? demain : maintenant, 1);
  const duJour = aujourdhui && !faite;
  const ratees = seancesRatees(programme, seances, maintenant)
    .filter(({ seance: ratee }) => !(duJour && ratee.cle === seance.cle));

  contenu.innerHTML = `
    <p class="date">${dateDuJour()}</p>
    <h1>Aujourd'hui</h1>
    ${rappel ? `
      <section class="carte">
        <h2>Pense à sauvegarder</h2>
        <p>Ta dernière sauvegarde a plus de 14 jours, ou tu n'en as pas encore fait.</p>
        <a class="bouton" href="#reglages">Sauvegarder mes données</a>
      </section>` : ''}
    ${enCours ? dessinerEnCours(enCours) : `
      ${ratees.map(({ date: prevue, seance: ratee }) => `
        <section class="carte">
          <h2>Séance à rattraper : ${echapper(ratee.nom)}</h2>
          <p class="doux">Prévue ${formaterJour(prevue).toLowerCase()}.</p>
          <button type="button" class="secondaire" data-commencer="${ratee.cle}">Rattraper aujourd'hui</button>
        </section>`).join('')}
      <section class="carte">
        <h2>${titre(faite, duJour, seance)}</h2>
        ${duJour ? '' : `<p>Prochaine séance : <strong>${echapper(seance.nom)}</strong>, ${formaterJour(date).toLowerCase()}.</p>`}
        ${duJour ? `
          <div class="pile">
            <button type="button" data-commencer="${seance.cle}">Commencer la séance</button>
            <button type="button" class="secondaire" data-commencer="${seance.cle}" data-ailleurs>
              ${profil.lieu === 'salle' ? 'La faire à la maison, sans matériel' : 'La faire à la salle'}
            </button>
          </div>` : ''}
        <p class="doux">Environ ${dureeEstimee(seance.exercices)} min, sans l'échauffement</p>
        ${dessinerExercices(seance.exercices, charges)}
      </section>
      <section class="carte">
        <details>
          <summary>Faire une autre séance aujourd'hui</summary>
          <div class="pile">
            ${programme.seances.map((s) => `
              <button type="button" class="secondaire" data-commencer="${s.cle}">${echapper(s.nom)}</button>`).join('')}
          </div>
        </details>
      </section>`}
    <p id="erreur-generale" class="erreur" role="alert"></p>
    ${estInstallee() ? '' : `
      <section class="carte">
        <details>
          <summary>Installer sur iPhone</summary>
          <ol>
            <li>Ouvre cette page dans Safari.</li>
            <li>Touche le bouton Partager.</li>
            <li>Choisis « Sur l'écran d'accueil », puis « Ajouter ».</li>
          </ol>
        </details>
      </section>`}
  `;

  for (const bouton of contenu.querySelectorAll('[data-commencer]')) {
    bouton.addEventListener('click', async () => {
      const autreLieu = profil.lieu === 'salle' ? 'maison' : 'salle';
      try {
        await commencerSeance({
          cle: bouton.dataset.commencer,
          lieu: 'ailleurs' in bouton.dataset ? autreLieu : profil.lieu,
          profil,
          programme
        });
        allerVers('seance');
      } catch (erreur) {
        console.error(erreur);
        contenu.querySelector('#erreur-generale').textContent = 'La séance n\'a pas pu démarrer. Réessaie.';
      }
    });
  }
}

function titre(faite, duJour, seance) {
  if (faite) return `Séance du jour terminée : ${echapper(faite.nom)}`;
  return duJour ? `Séance du jour : ${echapper(seance.nom)}` : 'Jour de repos';
}

function dessinerEnCours(seance) {
  return `
    <section class="carte">
      <h2>Séance en cours : ${echapper(seance.nom)}</h2>
      <p class="doux">Commencée le ${formaterDate(seance.debut)}. Tes séries validées sont enregistrées.</p>
      <a class="bouton" href="#seance">Reprendre la séance</a>
    </section>`;
}
