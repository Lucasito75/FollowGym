// Onglet « Programme » : le calendrier du mois, puis un bloc par séance.

import { ecrirePlusieurs, lireReglage, toutLire } from '../db.js';
import { etatsDuMois, nomCourt, teinteDe, totaux } from '../agenda.js';
import { dureeEstimee, prescrire } from '../calculs.js';
import { heureDuJour, signatureCalendrier } from '../calendrier.js';
import { MINUTES_ECHAUFFEMENT } from '../echauffement.js';
import { EXERCICES, imageDe } from '../exercices.js';
import { icone } from '../icones.js';
import { JOURS } from '../profil.js';
import { exercicesACharger, modifierSeanceProgramme, remplacerDansProgramme } from '../programme.js';
import { LIMITES_SERIES, commencerSeance, seanceEnCours } from '../seance.js';
import {
  confirmer, dateLocale, dessinerAffiche, dessinerExercices, echapper, formaterCharge, formaterJour
} from '../interface.js';
import { MAX_EXERCICES_SEANCE, choisirExercice } from './ajouter.js';
import { dessinerTuiles, relierTuiles } from './parametre.js';
import { choisirAlternative } from './remplacer.js';

const MOIS_A_VENIR = 12; // le calendrier s'arrête un an plus tard

// « vue » garde le mois affiché et le jour choisi quand l'écran est redessiné.
export async function afficherProgramme(contenu, contexte) {
  const { profil, programme, allerVers, rafraichir, cle: cleModifiee, ouvertes = [] } = contexte;
  const { progression, seances, series } = await toutLire();
  const charges = new Map(progression.map((ligne) => [ligne.exerciceId, ligne.charge]));
  const repos = await lireReglage('repos');
  const calendrier = await lireReglage('calendrier');
  const perime = calendrier?.exporte && calendrier.exporte !== signatureCalendrier(profil, programme, calendrier);
  const aCharger = exercicesACharger(programme);
  const connus = aCharger.filter((e) => charges.has(e.id)).length;
  const enCours = seanceEnCours(seances);
  const maintenant = new Date();
  const vue = contexte.vue ?? { annee: maintenant.getFullYear(), mois: maintenant.getMonth(), choisi: dateLocale(maintenant) };
  const minutesDe = (seance) => dureeEstimee(seance.exercices, repos) + MINUTES_ECHAUFFEMENT;

  // Le calendrier remonte jusqu'au mois de la première séance.
  const rangMois = (date) => date.getFullYear() * 12 + date.getMonth();
  const premiere = seances.reduce((min, s) => Math.min(min, rangMois(new Date(s.debut))), rangMois(maintenant));

  contenu.innerHTML = `
    <h1>Programme</h1>
    <section id="mois" class="panneau" aria-label="Calendrier"></section>
    <section id="jour" aria-live="polite"></section>
    <p id="erreur-generale" class="erreur" role="alert"></p>
    <h2>Mes séances</h2>
    <div class="blocs-seances">
      ${programme.seances.map((seance) => `
        <details class="seance-programme ${teinteDe(seance.cle)}" data-cle="${seance.cle}" ${ouvertes.includes(seance.cle) ? 'open' : ''}>
          <summary>
            <img src="${imageDe(seance.exercices[0].exerciceId)}" alt="" width="960" height="480">
            <span class="bloc-nom">${echapper(nomCourt(seance))}</span>
            <span class="bloc-infos">${nombreExercices(seance)} · ${minutesDe(seance)} min</span>
            ${programme.parJour ? `<span class="bloc-infos">${JOURS.filter((j) => programme.parJour[j.valeur] === seance.cle).map((j) => j.court).join(' · ')}</span>` : ''}
          </summary>
          <div class="corps-bloc">
            ${dessinerExercices(seance.exercices, charges, seance.cle)}
            <p class="erreur" role="alert"></p>
            <button type="button" class="secondaire large" data-ajouter="${seance.cle}" hidden>Ajouter un exercice</button>
            <button type="button" class="secondaire large" data-modifier="${seance.cle}">Modifier cette séance</button>
          </div>
        </details>`).join('')}
    </div>
    <h2>Régler</h2>
    <div class="grille-tuiles deux">
      ${dessinerTuiles(profil, ['typeProgramme', 'duree', 'jours', 'typesParJour'])}
      <a class="tuile" href="#calendrier">${icone('heures')}<span class="tuile-nom">Heures et rappels</span>
        <strong>${perime ? '<span class="erreur">À remettre à jour</span>' : 'Calendrier iPhone'}</strong></a>
      ${aCharger.length ? `<a class="tuile" href="#rm">${icone('haltere')}<span class="tuile-nom">Mes RM</span>
        <strong>${connus} sur ${aCharger.length}</strong></a>` : ''}
    </div>
    ${conseils(profil).map((texte) => `<p class="conseil">${texte}</p>`).join('')}
  `;

  relierTuiles(contenu, rafraichir);

  // ---------- Calendrier ----------

  function dessinerCalendrier() {
    const { annee, mois } = vue;
    const etats = etatsDuMois(annee, mois, { programme, jours: profil.jours, seances, maintenant });
    const rang = annee * 12 + mois;
    const titre = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(new Date(annee, mois, 1));
    const vides = (new Date(annee, mois, 1).getDay() + 6) % 7; // la semaine commence le lundi

    contenu.querySelector('#mois').innerHTML = `
      <div class="cal-tete">
        <button type="button" class="rond" data-mois="-1" aria-label="Mois précédent" ${rang <= premiere ? 'disabled' : ''}>‹</button>
        <h2 aria-live="polite">${titre.charAt(0).toUpperCase() + titre.slice(1)}</h2>
        <button type="button" class="rond" data-mois="1" aria-label="Mois suivant" ${rang >= rangMois(maintenant) + MOIS_A_VENIR ? 'disabled' : ''}>›</button>
      </div>
      <div class="cal-grille">
        ${JOURS.map((j) => `<span class="cal-jour" aria-hidden="true">${j.court}</span>`).join('')}
        ${'<span></span>'.repeat(vides)}
        ${etats.map(dessinerCase).join('')}
      </div>
      <ul class="cal-legende" aria-hidden="true">
        <li><span class="echantillon faite"></span>Faite</li>
        <li><span class="echantillon prevue"></span>Prévue</li>
        ${etats.some((e) => e.ratee) ? '<li><span class="echantillon ratee"></span>À rattraper</li>' : ''}
      </ul>`;
    dessinerJour(etats.find((e) => e.cle === vue.choisi));
  }

  function dessinerCase(etat) {
    const seance = etat.faites[0] ?? etat.prevue ?? etat.ratee;
    const statut = etat.faites.length ? 'faite' : etat.prevue ? 'prevue' : etat.ratee ? 'ratee' : '';
    const lu = { faite: 'faite', prevue: 'prévue', ratee: 'à rattraper' }[statut];
    return `
      <button type="button" class="cal-case ${statut} ${seance ? teinteDe(seance.cle) : ''} ${etat.aujourdhui ? 'aujourdhui' : ''}"
        data-jour="${etat.cle}" aria-pressed="${etat.cle === vue.choisi}" ${etat.aujourdhui ? 'aria-current="date"' : ''}
        aria-label="${formaterJour(etat.date)}, ${seance ? `${echapper(seance.nom)}, ${lu}` : 'repos'}">
        <span class="cal-numero">${etat.date.getDate()}</span>
        ${seance ? `<span class="cal-nom">${echapper(nomCourt(seance))}</span>` : ''}
      </button>`;
  }

  // Sous le calendrier : ce qui est fait ou prévu le jour choisi.
  function dessinerJour(etat) {
    const zone = contenu.querySelector('#jour');
    if (!etat) {
      zone.innerHTML = '<p class="doux centre">Touche un jour pour voir sa séance.</p>';
      return;
    }
    const surtitre = etat.aujourdhui ? 'Aujourd\'hui' : formaterJour(etat.date);
    const blocs = etat.faites.map((s) => {
      const bilan = totaux([s], series, profil);
      return dessinerAffiche({
        teinte: teinteDe(s.cle),
        surtitre: `${surtitre} · faite`,
        titre: s.nom,
        exerciceId: s.exercices[0].exerciceId,
        infos: [['duree', `${bilan.minutes} min`], ...(bilan.kilos ? [['haltere', formaterCharge(bilan.kilos)]] : [])],
        suite: `<button type="button" class="clair" data-detail="${s.id}">Voir le détail</button>`
      });
    });
    const aFaire = etat.prevue ?? etat.ratee;
    if (aFaire) {
      const lancable = etat.aujourdhui || etat.ratee;
      let suite = `<button type="button" class="clair" data-voir="${aFaire.cle}">Voir les exercices</button>`;
      if (lancable) {
        suite = enCours
          ? '<a class="bouton clair" href="#seance">Reprendre la séance en cours</a>'
          : `<button type="button" class="clair" data-commencer="${aFaire.cle}">${etat.ratee ? 'Rattraper' : 'Commencer'}</button>`;
      }
      blocs.push(dessinerAffiche({
        teinte: teinteDe(aFaire.cle),
        surtitre: etat.ratee ? `${surtitre} · à rattraper` : surtitre,
        titre: aFaire.nom,
        exerciceId: aFaire.exercices[0].exerciceId,
        infos: [
          ...(calendrier && !etat.ratee ? [['heures', heureDuJour(calendrier, etat.date.getDay() || 7)]] : []),
          ['duree', `${minutesDe(aFaire)} min`],
          ['haltere', nombreExercices(aFaire)]
        ],
        suite
      }));
    }
    zone.innerHTML = blocs.join('') || `
      <div class="repos-jour">${icone('repos')}<span><strong>${surtitre}</strong>
        <span class="detail doux">${etat.passe ? 'Aucune séance ce jour-là' : 'Jour de repos'}</span></span></div>`;
  }

  dessinerCalendrier();

  // Les outils n'apparaissent qu'à la demande, et restent ouverts après un changement.
  function ouvrirOutils(cle) {
    const bloc = contenu.querySelector(`.seance-programme[data-cle="${cle}"]`);
    bloc.open = true;
    bloc.querySelector('.exercices').classList.remove('tuiles');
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
      await afficherProgramme(nouveau, { ...contexte, programme: ligne, cle, ouvertes, vue });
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
    const mois = evenement.target.closest('[data-mois]');
    if (mois) {
      const date = new Date(vue.annee, vue.mois + Number(mois.dataset.mois), 1);
      Object.assign(vue, { annee: date.getFullYear(), mois: date.getMonth() });
      dessinerCalendrier();
      const bouton = contenu.querySelector(`[data-mois="${mois.dataset.mois}"]`);
      (bouton.disabled ? contenu.querySelector('[data-mois]:not(:disabled)') : bouton)?.focus({ preventScroll: true });
      return;
    }
    const jour = evenement.target.closest('[data-jour]');
    if (jour) {
      vue.choisi = jour.dataset.jour;
      dessinerCalendrier();
      contenu.querySelector(`[data-jour="${vue.choisi}"]`).focus({ preventScroll: true });
      return;
    }
    const detail = evenement.target.closest('[data-detail]');
    if (detail) {
      allerVers('historique', { ouvrir: detail.dataset.detail });
      return;
    }
    const voir = evenement.target.closest('[data-voir]');
    if (voir) {
      const bloc = contenu.querySelector(`.seance-programme[data-cle="${voir.dataset.voir}"]`);
      bloc.open = true;
      bloc.querySelector('summary').focus({ preventScroll: true });
      bloc.scrollIntoView({ block: 'start' });
      return;
    }
    const commencer = evenement.target.closest('[data-commencer]');
    if (commencer) {
      try {
        await commencerSeance({ cle: commencer.dataset.commencer, lieu: profil.lieu, profil, programme });
        allerVers('seance');
      } catch (erreur) {
        console.error(erreur);
        contenu.querySelector('#erreur-generale').textContent = 'La séance n\'a pas pu démarrer. Réessaie.';
      }
      return;
    }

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

function nombreExercices({ exercices }) {
  return `${exercices.length} exercice${exercices.length > 1 ? 's' : ''}`;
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
