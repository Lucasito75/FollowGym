// Onglet « Aujourd'hui » : la date, les rappels et la séance à faire.

import { lireReglage, toutLire } from '../db.js';
import { dureeEstimee } from '../calculs.js';
import { heureDuJour } from '../calendrier.js';
import { MINUTES_ECHAUFFEMENT } from '../echauffement.js';
import { dateLocale, dessinerExercices, echapper, formaterDate, formaterJour } from '../interface.js';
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
  const { progression, seances } = await toutLire();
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

  contenu.innerHTML = `
    <p class="date">${dateDuJour()}</p>
    ${enCours ? dessinerEnCours(enCours) : `
      <h1>${titre(faite, duJour, seance)}</h1>
      <p class="doux">${duJour
        ? `${calendrier ? `${heure} · ` : ''}Environ ${minutes} min, échauffement compris`
        : `Prochaine séance : ${echapper(seance.nom)}, ${formaterJour(date).toLowerCase()}${calendrier ? ` à ${heure}` : ''}`}</p>
      ${duJour ? `<button type="button" class="large" data-commencer="${seance.cle}">Commencer</button>` : ''}
      ${ratees.map(({ date: prevue, seance: ratee }) => `
        <div class="rappel">
          <span><strong>${echapper(ratee.nom)}</strong> à rattraper<span class="detail doux">Prévue ${formaterJour(prevue).toLowerCase()}</span></span>
          <button type="button" class="secondaire" data-commencer="${ratee.cle}" aria-label="Rattraper ${echapper(ratee.nom)}">Rattraper</button>
        </div>`).join('')}
      <section class="carte">
        <h2>${duJour ? 'Au programme' : `À venir : ${echapper(seance.nom)}`}</h2>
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

function titre(faite, duJour, seance) {
  if (faite) return 'Séance terminée';
  return duJour ? echapper(seance.nom) : 'Jour de repos';
}

function dessinerEnCours(seance) {
  return `
    <h1>${echapper(seance.nom)}</h1>
    <p class="doux">Séance en cours, commencée le ${formaterDate(seance.debut)}</p>
    <a class="bouton large" href="#seance">Reprendre</a>`;
}
