// Écran « Séance en cours » : un exercice à la fois, puis le résumé.

import { ecrireReglage, lireReglage, lireSeries, toutLire } from '../db.js';
import { EXERCICES, MATERIELS, avecCharge } from '../exercices.js';
import { PAS_REPOS, changerRepos } from '../calculs.js';
import { MINUTES_ECHAUFFEMENT, echauffement } from '../echauffement.js';
import { lireNombre } from '../profil.js';
import { chargeSuivante, cranDe } from '../progression.js';
import {
  abandonnerSeance, changerReposExercice, enregistrerEtat, enregistrerSerie, remplacerExercice, seanceEnCours, terminerSeance
} from '../seance.js';
import { choisirAlternative } from './remplacer.js';
import {
  confirmer, dessinerDecisions, echapper, formaterCharge, formaterChrono, formaterRepos
} from '../interface.js';

const CRANS = [0.5, 1, 1.25, 2, 2.5, 5, 7, 10];
const CHARGE_MAX = 500;
const REPETITIONS_MAX = 100;

// Contrôle une série. Renvoie { charge, repetitions } ou { champ, erreur }.
export function lireSerie(exercice, saisieCharge, saisieRepetitions) {
  let charge = null;
  if (avecCharge(exercice)) {
    charge = lireNombre(saisieCharge);
    if (charge === null || charge <= 0 || charge > CHARGE_MAX) {
      return { champ: 'charge', erreur: `Entre une charge entre 1 et ${CHARGE_MAX} kg.` };
    }
  }
  const repetitions = lireNombre(saisieRepetitions);
  if (!Number.isInteger(repetitions) || repetitions > REPETITIONS_MAX) {
    return { champ: 'repetitions', erreur: `Entre un nombre de répétitions entre 0 et ${REPETITIONS_MAX}.` };
  }
  return { charge, repetitions };
}

export async function afficherSeance(contenu, { profil, programme, allerVers }) {
  let seance = seanceEnCours((await toutLire()).seances);
  if (!seance) {
    allerVers('aujourdhui');
    return;
  }
  let series = await lireSeries(seance.id);
  const crans = (await lireReglage('crans')) || {};
  let modifiee = null; // numéro de la série en cours de correction
  let occupe = false;  // évite un double appui pendant un enregistrement

  const seriesDe = (id) => series.filter((s) => s.exerciceId === id).sort((a, b) => a.numero - b.numero);
  const estFini = (e) => seriesDe(e.exerciceId).length >= e.series;

  // Valeurs proposées pour une série : celles prévues, ou celles de la série précédente.
  function proposer(prescription, numero) {
    const faites = seriesDe(prescription.exerciceId);
    const existante = faites.find((s) => s.numero === numero);
    if (existante) return { charge: existante.chargeRealisee, repetitions: existante.repetitionsRealisees };

    const precedente = faites.at(-1);
    let charge = prescription.chargePrevue;
    if (precedente && precedente.chargeRealisee !== null) {
      charge = prescription.chargePrevue === null
        ? chargeSuivante(precedente.chargeRealisee, precedente.repetitionsRealisees, prescription, crans)
        : precedente.chargeRealisee;
    }
    return { charge, repetitions: prescription.repetitionsPrevues };
  }

  function dessinerEchauffement() {
    const mouvements = echauffement(seance.cle, seance.lieu, seance.exercices[0].exerciceId);
    contenu.innerHTML = `
      <p class="date">${echapper(seance.nom)}</p>
      <h1 tabindex="-1">Échauffement</h1>
      <p class="doux">${MINUTES_ECHAUFFEMENT} min, à ton rythme</p>
      <ul class="exercices">${mouvements.map((m) => `<li>${m}</li>`).join('')}</ul>
      <p id="erreur-generale" class="erreur" role="alert"></p>
      <div class="actions"><button type="button" data-action="echauffe">Je suis prêt</button></div>
      <button type="button" class="lien" data-action="pause">Quitter et reprendre plus tard</button>
      <button type="button" class="lien" data-action="abandonner">Abandonner la séance</button>
    `;
  }

  function dessiner() {
    // Une séance commencée avec une ancienne version n'a pas cette information.
    if (seance.echauffementFait === false) {
      dessinerEchauffement();
      return;
    }
    const prescription = seance.exercices[seance.position];
    const exercice = EXERCICES.get(prescription.exerciceId);
    const faites = seriesDe(exercice.id);
    const active = modifiee ?? (faites.length < prescription.series ? faites.length + 1 : null);
    const dernier = seance.position === seance.exercices.length - 1;
    const toutFini = seance.exercices.every(estFini);

    const finir = dernier || toutFini;
    contenu.innerHTML = `
      <p class="date">${echapper(seance.nom)} · ${seance.position + 1} sur ${seance.exercices.length}</p>
      <h1 tabindex="-1">${exercice.nom}</h1>
      <p class="doux">${MATERIELS[exercice.materiel].libelle} · ${prescription.series} × ${prescription.repetitionsMin} à ${prescription.repetitionsMax}</p>
      ${conseil(prescription, exercice)}
      <section aria-label="Séries">
        <ol class="series">
          ${Array.from({ length: prescription.series }, (_, i) => i + 1).map((numero) => {
            const faite = faites.find((s) => s.numero === numero);
            if (numero === active) return dessinerSaisie(prescription, exercice, numero);
            if (faite) return dessinerFaite(faite, exercice);
            return `<li class="doux">Série ${numero}</li>`;
          }).join('')}
        </ol>
      </section>
      <div class="reglage-repos">
        <span id="libelle-repos">Repos entre les séries</span>
        <div class="compteur" role="group" aria-labelledby="libelle-repos">
          <button type="button" class="secondaire" data-action="repos" data-ecart="${-PAS_REPOS}" aria-label="Moins de repos">−</button>
          <output id="duree-repos">${formaterRepos(prescription.repos)}</output>
          <button type="button" class="secondaire" data-action="repos" data-ecart="${PAS_REPOS}" aria-label="Plus de repos">+</button>
        </div>
      </div>
      <p id="erreur-generale" class="erreur" role="alert"></p>
      <div class="actions">
        ${seance.position > 0 ? '<button type="button" class="secondaire" data-action="precedent">Précédent</button>' : ''}
        ${dernier ? '' : `<button type="button" class="${estFini(prescription) && !toutFini ? '' : 'secondaire'}" data-action="suivant">Suivant</button>`}
        ${finir ? `<button type="button" class="${toutFini ? '' : 'secondaire'}" data-action="terminer">Terminer</button>` : ''}
      </div>
      <details class="options-seance">
        <summary>Plus d'options</summary>
        ${faites.length === 0 ? '<button type="button" class="lien" data-action="remplacer">Remplacer cet exercice</button>' : ''}
        ${finir ? '' : '<button type="button" class="lien" data-action="terminer">Terminer la séance maintenant</button>'}
        <button type="button" class="lien" data-action="pause">Quitter et reprendre plus tard</button>
        <button type="button" class="lien" data-action="abandonner">Abandonner la séance</button>
        ${avecCharge(exercice) ? `
          <label class="ligne-reglage">Plus petite augmentation possible
            <select id="cran">
              ${[...new Set([...CRANS, cranDe(exercice, crans)])].sort((a, b) => a - b).map((c) => `
                <option value="${c}" ${c === cranDe(exercice, crans) ? 'selected' : ''}>${formaterCharge(c)}</option>`).join('')}
            </select>
          </label>` : ''}
      </details>
      <div id="repos" class="repos" hidden>
        <span id="repos-texte" role="timer"></span>
        <button type="button" data-action="ajuster" data-ecart="${-PAS_REPOS}" aria-label="Enlever 15 secondes">−15</button>
        <button type="button" data-action="ajuster" data-ecart="${PAS_REPOS}" aria-label="Ajouter 15 secondes">+15</button>
        <button type="button" data-action="passer-repos">Passer</button>
      </div>
      <p id="annonce" class="invisible" role="status"></p>
    `;
    afficherRepos();
  }

  function conseil(prescription, exercice) {
    if (prescription.reprise) {
      return '<p class="conseil">Plus de 14 jours sans cet exercice : la charge est allégée pour reprendre en douceur.</p>';
    }
    if (avecCharge(exercice) && prescription.chargePrevue === null) {
      return `<p class="conseil">Première fois : commence léger. L'app ajuste la charge à chaque série, jusqu'à ce que ${prescription.repetitionsMin} à ${prescription.repetitionsMax} répétitions soient difficiles mais bien exécutées.</p>`;
    }
    return '';
  }

  function dessinerSaisie(prescription, exercice, numero) {
    const { charge, repetitions } = proposer(prescription, numero);
    const champ = (nom, libelle, valeur, clavier, pas) => `
      <div class="champ">
        <label for="${nom}">${libelle}</label>
        <div class="compteur">
          <button type="button" class="secondaire" data-pas="${-pas}" data-champ="${nom}" aria-label="${libelle} : moins">−</button>
          <input id="${nom}" type="text" inputmode="${clavier}" autocomplete="off" maxlength="6"
            value="${valeur === null ? '' : String(valeur).replace('.', ',')}" aria-describedby="erreur-serie">
          <button type="button" class="secondaire" data-pas="${pas}" data-champ="${nom}" aria-label="${libelle} : plus">+</button>
        </div>
      </div>`;
    return `
      <li class="saisie">
        <form novalidate>
          <strong>Série ${numero}</strong>
          <div class="duo">
            ${avecCharge(exercice) ? champ('charge', exercice.materiel === 'halteres' ? 'Kg par haltère' : 'Charge (kg)', charge, 'decimal', cranDe(exercice, crans)) : ''}
            ${champ('repetitions', 'Répétitions', repetitions, 'numeric', 1)}
          </div>
          <p class="erreur" id="erreur-serie" role="alert"></p>
          <button type="submit" class="large">${modifiee ? 'Corriger la série' : 'Valider la série'}</button>
        </form>
      </li>`;
  }

  function dessinerFaite(serie, exercice) {
    const charge = avecCharge(exercice) ? `${formaterCharge(serie.chargeRealisee)} × ` : '';
    return `
      <li class="faite">
        <span><strong>Série ${serie.numero}</strong> · ${charge}${serie.repetitionsRealisees} répétitions</span>
        <button type="button" class="lien" data-action="modifier" data-numero="${serie.numero}" aria-label="Modifier la série ${serie.numero}">Modifier</button>
      </li>`;
  }

  // ---------- Minuteur ----------

  // Le temps restant est calculé depuis l'heure de fin : il reste juste
  // même si l'iPhone a été verrouillé ou l'app fermée.
  function afficherRepos() {
    const barre = contenu.querySelector('#repos');
    if (!barre) return;
    const reste = seance.finRepos ? Math.ceil((seance.finRepos - Date.now()) / 1000) : 0;
    if (reste > 0) {
      barre.hidden = false;
      contenu.querySelector('#repos-texte').textContent = formaterChrono(reste);
      return;
    }
    barre.hidden = true;
    if (seance.finRepos) {
      seance.finRepos = null;
      enregistrerEtat(seance).catch(() => {});
      contenu.querySelector('#annonce').textContent = 'Repos terminé. Série suivante.';
      bip();
    }
  }

  const minuteur = setInterval(() => {
    if (!contenu.isConnected) clearInterval(minuteur);
    else afficherRepos();
  }, 500);

  // iOS n'autorise le son qu'après un appui : on le prépare à la validation d'une série.
  let audio = null;
  function preparerSon() {
    try {
      audio ??= new AudioContext();
      audio.resume().catch(() => {});
    } catch { /* Pas de son sur cet appareil : le minuteur reste visible. */ }
  }
  function bip() {
    if (audio?.state !== 'running') return;
    const son = audio.createOscillator();
    const volume = audio.createGain();
    volume.gain.value = 0.2;
    son.connect(volume).connect(audio.destination);
    son.start();
    son.stop(audio.currentTime + 0.4);
  }

  // ---------- Actions ----------

  // Une erreur d'enregistrement affiche un message et garde la saisie à l'écran.
  async function agir(action) {
    if (occupe) return;
    occupe = true;
    try {
      await action();
    } catch (erreur) {
      console.error(erreur);
      const zone = contenu.querySelector('#erreur-generale');
      if (zone) zone.textContent = 'L\'enregistrement a échoué. Tes séries déjà validées sont gardées : réessaie.';
    } finally {
      occupe = false;
    }
  }

  async function valider() {
    const prescription = seance.exercices[seance.position];
    const exercice = EXERCICES.get(prescription.exerciceId);
    const lue = lireSerie(exercice, contenu.querySelector('#charge')?.value, contenu.querySelector('#repetitions').value);
    contenu.querySelector('#erreur-serie').textContent = lue.erreur ?? '';
    if (lue.erreur) {
      contenu.querySelector(`#${lue.champ}`).focus();
      return;
    }

    const correction = modifiee !== null;
    const numero = modifiee ?? seriesDe(exercice.id).length + 1;
    const suivante = { ...seance };
    if (!correction) {
      preparerSon();
      const seanceFinie = seance.exercices.every((e) => estFini(e)
        || (e === prescription && numero === e.series));
      suivante.finRepos = seanceFinie ? null : Date.now() + prescription.repos * 1000;
    }
    await enregistrerSerie(suivante, prescription, numero, lue.charge, lue.repetitions);
    seance = suivante;
    series = await lireSeries(seance.id);
    modifiee = null;
    dessiner();
  }

  async function allerExercice(position) {
    const suivante = { ...seance, position };
    await enregistrerEtat(suivante);
    seance = suivante;
    modifiee = null;
    dessiner();
    window.scrollTo(0, 0);
    contenu.querySelector('h1').focus({ preventScroll: true });
  }

  const ACTIONS = {
    echauffe: async () => {
      const suivante = { ...seance, echauffementFait: true };
      await enregistrerEtat(suivante);
      seance = suivante;
      dessiner();
      window.scrollTo(0, 0);
      contenu.querySelector('h1').focus({ preventScroll: true });
    },
    // Durée habituelle du repos pour cet exercice, gardée pour les prochaines séances.
    repos: async (bouton) => {
      const actuel = seance.exercices[seance.position].repos;
      seance = await changerReposExercice(seance, seance.position, changerRepos(actuel, Number(bouton.dataset.ecart)));
      contenu.querySelector('#duree-repos').textContent = formaterRepos(seance.exercices[seance.position].repos);
    },
    // Repos en cours uniquement.
    ajuster: async (bouton) => {
      const suivante = { ...seance, finRepos: seance.finRepos + Number(bouton.dataset.ecart) * 1000 };
      await enregistrerEtat(suivante);
      seance = suivante;
      afficherRepos();
    },
    precedent: () => allerExercice(seance.position - 1),
    suivant: () => allerExercice(seance.position + 1),
    pause: () => allerVers('aujourdhui'),
    modifier: (bouton) => {
      modifiee = Number(bouton.dataset.numero);
      dessiner();
      contenu.querySelector('#repetitions').focus();
    },
    'passer-repos': async () => {
      const suivante = { ...seance, finRepos: null };
      await enregistrerEtat(suivante);
      seance = suivante;
      afficherRepos();
    },
    remplacer: async () => {
      const position = seance.position;
      const choix = await choisirAlternative({
        exerciceId: seance.exercices[position].exerciceId,
        dejaPresents: seance.exercices.map((e) => e.exerciceId),
        lieu: seance.lieu,
        proposerDurable: seance.lieu === profil.lieu
      });
      if (!choix) return;
      seance = await remplacerExercice({ seance, position, ...choix, profil, programme });
      if (choix.durable) allerVers('seance'); // recharge le programme modifié
      else dessiner();
    },
    abandonner: async () => {
      const accord = await confirmer({
        titre: 'Abandonner la séance ?',
        texte: series.length
          ? 'Les séries de cette séance seront supprimées et tes charges ne changeront pas.'
          : 'Aucune série n\'est enregistrée.',
        action: 'Abandonner'
      });
      if (!accord) return;
      await abandonnerSeance(seance);
      allerVers('aujourdhui');
    },
    terminer: async () => {
      if (series.length === 0) {
        contenu.querySelector('#erreur-generale').textContent =
          'Valide au moins une série pour terminer, ou abandonne la séance.';
        return;
      }
      const manquantes = seance.exercices.reduce((total, e) =>
        total + Math.max(0, e.series - seriesDe(e.exerciceId).length), 0);
      if (manquantes > 0 && !await confirmer({
        titre: 'Terminer maintenant ?',
        texte: `Il reste ${manquantes} série${manquantes > 1 ? 's' : ''} à faire. Les séries déjà validées seront gardées.`,
        action: 'Terminer'
      })) return;
      const terminee = await terminerSeance({ seance, profil, programme });
      clearInterval(minuteur);
      dessinerResume(terminee);
    }
  };

  function dessinerResume(terminee) {
    const minutes = Math.max(1, Math.round((new Date(terminee.fin) - new Date(terminee.debut)) / 60000));
    contenu.innerHTML = `
      <p class="date">${echapper(terminee.nom)}</p>
      <h1 tabindex="-1">Séance terminée</h1>
      <p>${series.length} série${series.length > 1 ? 's' : ''} en ${minutes} min. Voici la suite pour chaque exercice.</p>
      <section class="carte">${dessinerDecisions(terminee.decisions)}</section>
      <a class="bouton large" href="#aujourdhui">Fermer</a>
    `;
    window.scrollTo(0, 0);
    contenu.querySelector('h1').focus({ preventScroll: true });
  }

  contenu.addEventListener('click', (evenement) => {
    const pas = evenement.target.closest('[data-pas]');
    if (pas) {
      const champ = contenu.querySelector(`#${pas.dataset.champ}`);
      const valeur = Math.max(0, (lireNombre(champ.value) ?? 0) + Number(pas.dataset.pas));
      champ.value = String(Math.round(valeur * 100) / 100).replace('.', ',');
      return;
    }
    const bouton = evenement.target.closest('[data-action]');
    if (bouton) agir(() => ACTIONS[bouton.dataset.action](bouton));
  });
  contenu.addEventListener('submit', (evenement) => {
    evenement.preventDefault();
    agir(valider);
  });
  contenu.addEventListener('change', (evenement) => {
    if (evenement.target.id !== 'cran') return;
    agir(async () => {
      crans[seance.exercices[seance.position].exerciceId] = Number(evenement.target.value);
      await ecrireReglage('crans', { ...crans });
      for (const bouton of contenu.querySelectorAll('[data-champ="charge"]')) {
        bouton.dataset.pas = Math.sign(bouton.dataset.pas) * Number(evenement.target.value);
      }
    });
  });

  dessiner();
}
