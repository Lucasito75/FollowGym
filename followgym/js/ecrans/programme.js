// Onglet « Programme » : les prochaines séances et le détail de chacune.

import { ecrirePlusieurs, lireReglage, toutLire } from '../db.js';
import { dureeEstimee, prescrire } from '../calculs.js';
import { heureDuJour, signatureCalendrier } from '../calendrier.js';
import { MINUTES_ECHAUFFEMENT } from '../echauffement.js';
import { EXERCICES } from '../exercices.js';
import { exercicesACharger, modifierSeanceProgramme, prochainesSeances, remplacerDansProgramme } from '../programme.js';
import { LIMITES_SERIES } from '../seance.js';
import { confirmer, dateLocale, dessinerExercices, echapper, formaterJour } from '../interface.js';
import { MAX_EXERCICES_SEANCE, choisirExercice } from './ajouter.js';
import { choisirAlternative } from './remplacer.js';

export async function afficherProgramme(contenu, { profil, programme, cle: cleModifiee, ouvertes }) {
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
      <details class="seance-programme" data-cle="${seance.cle}" ${(ouvertes ? ouvertes.includes(seance.cle) : i === 0) ? 'open' : ''}>
        <summary>${echapper(seance.nom)} <span class="doux">· ${dureeEstimee(seance.exercices, repos) + MINUTES_ECHAUFFEMENT} min</span></summary>
        ${dessinerExercices(seance.exercices, charges, seance.cle)}
        <p class="erreur" role="alert"></p>
        <button type="button" class="secondaire large" data-ajouter="${seance.cle}" hidden>Ajouter un exercice</button>
        <button type="button" class="lien gauche" data-modifier="${seance.cle}">Modifier cette séance</button>
      </details>`).join('')}
    ${conseils(profil).map((texte) => `<p class="doux">${texte}</p>`).join('')}
  `;

  // Les outils n'apparaissent qu'à la demande, et restent ouverts après un changement.
  function ouvrirOutils(cle) {
    const bloc = contenu.querySelector(`.seance-programme[data-cle="${cle}"]`);
    bloc.open = true;
    for (const zone of bloc.querySelectorAll('.outils-exercice, [data-ajouter]')) zone.hidden = false;
    bloc.querySelector('[data-modifier]').hidden = true;
    return bloc;
  }

  // Redessine l'écran sans perdre la position ni la séance en cours de modification.
  async function enregistrer(ligne, cle, cible) {
    try {
      await ecrirePlusieurs([{ table: 'programme', ligne }]);
      const nouveau = document.createElement('div');
      const defilement = window.scrollY;
      const ouvertes = [...contenu.querySelectorAll('.seance-programme[open]')].map((d) => d.dataset.cle);
      await afficherProgramme(nouveau, { profil, programme: ligne, cle, ouvertes });
      contenu.replaceWith(nouveau);
      window.scrollTo(0, defilement);
      nouveau.querySelector(cible)?.focus({ preventScroll: true });
    } catch (erreur) {
      console.error(erreur);
      contenu.querySelector('#erreur-generale').textContent = 'Le changement n\'a pas pu être enregistré. Réessaie.';
    }
  }

  if (cleModifiee) ouvrirOutils(cleModifiee);

  let occupe = false; // évite deux changements en même temps
  contenu.addEventListener('click', async (evenement) => {
    if (occupe) return;
    occupe = true;
    try {
      await traiter(evenement);
    } finally {
      occupe = false;
    }
  });

  async function traiter(evenement) {
    const modifier = evenement.target.closest('[data-modifier]');
    if (modifier) {
      ouvrirOutils(modifier.dataset.modifier).querySelector('[data-outil]').focus({ preventScroll: true });
      return;
    }

    const ajouter = evenement.target.closest('[data-ajouter]');
    const outil = evenement.target.closest('[data-outil]');
    if (!ajouter && !outil) return;
    const cle = ajouter ? ajouter.dataset.ajouter : outil.closest('.outils-exercice').dataset.seance;
    const { exercices } = programme.seances.find((s) => s.cle === cle);
    const presents = exercices.map((e) => e.exerciceId);
    const prevenir = (texte) => { contenu.querySelector(`.seance-programme[data-cle="${cle}"] .erreur`).textContent = texte; };

    if (ajouter) {
      if (exercices.length >= MAX_EXERCICES_SEANCE) {
        prevenir(`${MAX_EXERCICES_SEANCE} exercices au maximum.`);
        return;
      }
      const id = await choisirExercice({ dejaPresents: presents, lieu: profil.lieu });
      if (!id) return;
      const nouveau = prescrire(EXERCICES.get(id), profil.objectif, profil.niveau);
      await enregistrer(modifierSeanceProgramme(programme, cle, (liste) => [...liste, nouveau]), cle, `[data-ajouter="${cle}"]`);
      return;
    }

    const { id } = outil.closest('.outils-exercice').dataset;
    const cible = (idCible, nom) => `[data-seance="${cle}"][data-id="${idCible}"] [data-outil="${nom}"]`;
    if (outil.dataset.outil === 'remplacer') {
      const choix = await choisirAlternative({ exerciceId: id, dejaPresents: presents, lieu: profil.lieu, proposerDurable: false });
      if (choix) await enregistrer(remplacerDansProgramme(programme, cle, id, choix.nouveauId, profil), cle, cible(choix.nouveauId, 'remplacer'));
    } else if (outil.dataset.outil === 'supprimer') {
      if (exercices.length === 1) {
        prevenir('Garde au moins un exercice dans la séance.');
        return;
      }
      const accord = await confirmer({
        titre: 'Supprimer cet exercice ?',
        texte: `« ${EXERCICES.get(id).nom} » ne sera plus dans cette séance du programme. Tes séries déjà faites sont gardées.`,
        action: 'Supprimer'
      });
      if (accord) await enregistrer(modifierSeanceProgramme(programme, cle, (liste) => liste.filter((e) => e.exerciceId !== id)), cle, `[data-ajouter="${cle}"]`);
    } else {
      const series = exercices.find((e) => e.exerciceId === id).series + (outil.dataset.outil === 'plus' ? 1 : -1);
      if (series < LIMITES_SERIES[0] || series > LIMITES_SERIES[1]) return;
      await enregistrer(modifierSeanceProgramme(programme, cle,
        (liste) => liste.map((e) => (e.exerciceId === id ? { ...e, series } : e))), cle, cible(id, outil.dataset.outil));
    }
  }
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
