// Écran « Calendrier » : heures des séances et ajout au calendrier de l'iPhone.

import { ecrireReglage, lireReglage, toutLire } from '../db.js';
import {
  RAPPELS, creerCalendrier, heureCorrecte, heureDuJour, signatureCalendrier
} from '../calendrier.js';
import { dateLocale } from '../interface.js';
import { JOURS } from '../profil.js';
import { enregistrerFichier } from '../sauvegarde.js';

export async function afficherCalendrier(contenu, { profil, programme }) {
  let reglage = (await lireReglage('calendrier')) || {};

  contenu.innerHTML = `
    <a class="retour" href="#programme">‹ Programme</a>
    <h1>Calendrier</h1>
    <form novalidate>
      <fieldset class="choix">
        <legend>À quelle heure t'entraînes-tu ?</legend>
        <div class="options">
          ${JOURS.filter((j) => profil.jours.includes(j.valeur)).map((j) => `
            <label class="jour-type">
              <span>${j.libelle}</span>
              <input type="time" name="heure-${j.valeur}" data-jour="${j.valeur}" value="${heureDuJour(reglage, j.valeur)}" required>
            </label>`).join('')}
        </div>
      </fieldset>
      <div class="champ">
        <label for="rappel">Rappel</label>
        <select id="rappel">
          ${RAPPELS.map((r) => `<option value="${r.valeur}" ${r.valeur === (reglage.rappel ?? 'veille') ? 'selected' : ''}>${r.libelle}</option>`).join('')}
        </select>
      </div>
      <button type="submit" class="large">Ajouter à mon calendrier</button>
      <p id="message" role="status"></p>
    </form>
    <section class="carte">
      <h2>Sur iPhone</h2>
      <ol>
        <li>Dans le menu qui s'ouvre, choisis Mail et envoie-toi le fichier.</li>
        <li>Ouvre le message dans l'app Mail et touche la pièce jointe.</li>
        <li>Touche « Tout ajouter ». Choisis de préférence un calendrier réservé à FollowGym.</li>
      </ol>
      <p class="doux">Les séances se répètent ensuite chaque semaine. Si tu changes tes jours, tes heures ou ton programme, le calendrier ne se met pas à jour tout seul : supprime l'ancien calendrier FollowGym, puis recommence ici.</p>
      ${programme.parJour ? '' : '<p class="doux">Une séance ratée décale ton programme dans l\'app, mais pas dans le calendrier.</p>'}
    </section>
  `;

  const formulaire = contenu.querySelector('form');
  const message = contenu.querySelector('#message');

  function annoncer(texte, estErreur = false) {
    message.className = estErreur ? 'erreur' : 'succes';
    message.textContent = texte;
  }

  function lireFormulaire() {
    const champs = [...formulaire.querySelectorAll('[data-jour]')];
    const faux = champs.find((c) => !heureCorrecte(c.value));
    if (faux) return { faux };
    return {
      heures: { ...reglage.heures, ...Object.fromEntries(champs.map((c) => [c.dataset.jour, c.value])) },
      rappel: formulaire.querySelector('#rappel').value
    };
  }

  // Les heures sont gardées dès qu'elles changent.
  formulaire.addEventListener('change', async () => {
    const { faux, heures, rappel } = lireFormulaire();
    if (faux) return;
    reglage = { ...reglage, heures, rappel };
    try {
      await ecrireReglage('calendrier', reglage);
    } catch (erreur) {
      console.error(erreur);
      annoncer('Tes heures n\'ont pas pu être enregistrées. Réessaie.', true);
    }
  });

  formulaire.addEventListener('submit', async (evenement) => {
    evenement.preventDefault();
    const { faux, heures, rappel } = lireFormulaire();
    if (faux) {
      annoncer('Choisis une heure pour chaque jour.', true);
      faux.focus();
      return;
    }
    try {
      reglage = { ...reglage, heures, rappel };
      const maintenant = new Date();
      const { seances } = await toutLire();
      const faite = seances.some((s) => s.statut === 'terminee' && s.date === dateLocale(maintenant));
      const depart = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate() + (faite ? 1 : 0),
        maintenant.getHours(), maintenant.getMinutes());
      const texte = creerCalendrier({ profil, programme, reglage, depart });
      if (!await enregistrerFichier('followgym-seances.ics', texte, 'text/calendar')) {
        annoncer('Ajout annulé.');
        return;
      }
      reglage.exporte = signatureCalendrier(profil, programme, reglage);
      await ecrireReglage('calendrier', reglage);
      annoncer('Fichier créé. Ouvre-le pour ajouter tes séances.');
    } catch (erreur) {
      console.error(erreur);
      annoncer('Le fichier n\'a pas pu être créé. Réessaie.', true);
    }
  });
}
