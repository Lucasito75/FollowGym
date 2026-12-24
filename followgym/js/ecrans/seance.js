// Écran « Séance en cours » : un bloc par exercice, à faire dans l'ordre voulu, puis le résumé.

import { teinteDe } from '../agenda.js';
import { ecrireReglage, lireReglage, lireSeries, toutLire } from '../db.js';
import { EXERCICES, MATERIELS, MUSCLES, avecCharge, imageDe } from '../exercices.js';
import { PAS_REPOS, changerRepos } from '../calculs.js';
import { MINUTES_ECHAUFFEMENT, echauffement } from '../echauffement.js';
import { icone } from '../icones.js';
import { lireNombre } from '../profil.js';
import { chargeSuivante, cranDe } from '../progression.js';
import {
  LIMITES_SERIES, SEANCE_LIBRE, abandonnerSeance, ajouterExercice, changerReposExercice, changerSeries, enregistrerEtat, enregistrerSerie, remplacerExercice, seanceEnCours,
  supprimerExercice, terminerSeance
} from '../seance.js';
import { calculerBilan } from '../bilan.js';
import {
  demanderNotifications, effacerNotification, etatNotifications, garderAlerte, lireAlerte, notifierFinRepos
} from '../notification.js';
import { arreterPiste, jouerFinRepos, lancerPiste, pisteEnCours, preparerPiste, preparerSon } from '../son.js';
import { MAX_EXERCICES_SEANCE, choisirExercice } from './ajouter.js';
import { alternatives, choisirAlternative } from './remplacer.js';
import {
  confirmer, dessinerBilan, dessinerDecisions, dessinerExercices, echapper, formaterCharge, formaterChrono, formaterRepos, vignette
} from '../interface.js';

const CRANS = [0.5, 1, 1.25, 2, 2.5, 5, 7, 10];
const CHARGE_MAX = 500;
const REPETITIONS_MAX = 100;
const RETARD_MAX = 10000; // au-delà, une notification de fin de repos n'aide plus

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
  let alerte = await lireAlerte();
  if (alerte?.verrouille) preparerPiste().catch((erreur) => console.error(erreur));
  let modifiee = null; // numéro de la série en cours de correction
  let ouvert = true;   // le bloc de seance.position est déplié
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
    const mouvements = echauffement(seance.cle, seance.lieu, seance.exercices.map((e) => e.exerciceId));
    contenu.innerHTML = `
      <p class="date">${echapper(seance.nom)}</p>
      <h1 tabindex="-1">Échauffement</h1>
      <p class="doux">${MINUTES_ECHAUFFEMENT} min, à ton rythme</p>
      <ul class="exercices">${mouvements.map((m) => `<li>${m}</li>`).join('')}</ul>
      <p id="erreur-generale" class="erreur" role="alert"></p>
      <div class="actions"><button type="button" data-action="echauffe">Je suis prêt</button></div>
      <h2>Ensuite, au programme</h2>
      ${dessinerExercices(seance.exercices, new Map(seance.exercices
        .filter((e) => e.chargePrevue !== null).map((e) => [e.exerciceId, e.chargePrevue])))}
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
    const finis = seance.exercices.filter(estFini).length;
    const toutFini = finis === seance.exercices.length;
    contenu.innerHTML = `
      <p class="date">${finis} exercice${finis > 1 ? 's' : ''} terminé${finis > 1 ? 's' : ''} sur ${seance.exercices.length}</p>
      <h1 tabindex="-1">${echapper(seance.nom)}</h1>
      <progress class="avancee" value="${finis}" max="${seance.exercices.length}" aria-hidden="true"></progress>
      <p class="doux">Touche un exercice pour l'ouvrir. Tu peux les faire dans l'ordre que tu veux.</p>
      ${alerte === null && ['demander', 'autorise'].includes(etatNotifications()) ? `
        <div class="rappel">
          <span>Recevoir une notification à la fin du repos ?</span>
          <div class="duo-boutons">
            <button type="button" class="secondaire" data-action="alerte" data-actif="non">Non</button>
            <button type="button" data-action="alerte" data-actif="oui">Activer</button>
          </div>
        </div>` : ''}
      <ol class="blocs">
        ${seance.exercices.map((prescription, i) => dessinerBloc(prescription, i, toutFini)).join('')}
      </ol>
      <button type="button" class="secondaire large" data-action="ajouter">Ajouter un exercice</button>
      <p id="erreur-generale" class="erreur" role="alert"></p>
      <div class="actions">
        <button type="button" class="${toutFini ? '' : 'secondaire'}" data-action="terminer">Terminer la séance</button>
      </div>
      <button type="button" class="lien" data-action="pause">Quitter et reprendre plus tard</button>
      <button type="button" class="lien" data-action="abandonner">Abandonner la séance</button>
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

  // Un bloc replié montre l'essentiel. Le bloc ouvert contient l'image, les séries et la variante.
  function dessinerBloc(prescription, position, toutFini) {
    const exercice = EXERCICES.get(prescription.exerciceId);
    const faites = seriesDe(exercice.id);
    const fini = estFini(prescription);
    const deplie = ouvert && position === seance.position;
    const charge = faites.at(-1)?.chargeRealisee ?? prescription.chargePrevue;
    return `
      <li class="bloc ${deplie ? 'ouvert' : ''} ${fini ? 'fini' : ''}">
        <button type="button" class="tete-bloc" data-action="ouvrir" data-position="${position}" aria-expanded="${deplie}">
          ${vignette(exercice.id)}
          <span class="nom"><strong>${exercice.nom}</strong>
            <span class="detail doux">${prescription.series} × ${prescription.repetitionsMin} à ${prescription.repetitionsMax}${avecCharge(exercice) ? ` · ${charge === null ? 'à trouver' : formaterCharge(charge)}` : ''}</span></span>
          <span class="etat">${fini ? '<span aria-hidden="true">✓</span><span class="invisible">Terminé</span>' : `${faites.length}/${prescription.series}<span class="invisible"> séries faites</span>`}</span>
        </button>
        ${deplie ? dessinerDetail(prescription, exercice, faites, fini && !toutFini) : ''}
      </li>`;
  }

  function dessinerDetail(prescription, exercice, faites, passerAuSuivant) {
    const active = modifiee ?? (faites.length < prescription.series ? faites.length + 1 : null);
    const suivant = passerAuSuivant && EXERCICES.get(seance.exercices[positionSuivante()].exerciceId);
    return `
      <div class="detail-bloc">
        <figure>
          <img src="${imageDe(exercice.id)}" width="960" height="480" alt="${exercice.nom} : position de départ à gauche, position d'arrivée à droite">
          <figcaption class="doux">${MATERIELS[exercice.materiel].libelle} · en noir : ${MUSCLES[exercice.muscle].toLowerCase()}</figcaption>
        </figure>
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
        ${suivant ? `<button type="button" class="large" data-action="suivant">Suivant : ${suivant.nom}</button>` : ''}
        ${dessinerVariante(prescription, faites)}
        <div class="reglage-repos">
          <span id="libelle-series">Nombre de séries</span>
          <div class="compteur" role="group" aria-labelledby="libelle-series">
            <button type="button" class="secondaire" data-action="series" data-ecart="-1" aria-label="Une série de moins" ${prescription.series <= Math.max(LIMITES_SERIES[0], faites.length) ? 'disabled' : ''}>−</button>
            <output>${prescription.series}</output>
            <button type="button" class="secondaire" data-action="series" data-ecart="1" aria-label="Une série de plus" ${prescription.series >= LIMITES_SERIES[1] ? 'disabled' : ''}>+</button>
          </div>
        </div>
        <div class="reglage-repos">
          <span id="libelle-repos">Repos entre les séries</span>
          <div class="compteur" role="group" aria-labelledby="libelle-repos">
            <button type="button" class="secondaire" data-action="repos" data-ecart="${-PAS_REPOS}" aria-label="Moins de repos">−</button>
            <output id="duree-repos">${formaterRepos(prescription.repos)}</output>
            <button type="button" class="secondaire" data-action="repos" data-ecart="${PAS_REPOS}" aria-label="Plus de repos">+</button>
          </div>
        </div>
        ${avecCharge(exercice) ? `
          <label class="ligne-reglage">Plus petite augmentation possible
            <select id="cran">
              ${[...new Set([...CRANS, cranDe(exercice, crans)])].sort((a, b) => a - b).map((c) => `
                <option value="${c}" ${c === cranDe(exercice, crans) ? 'selected' : ''}>${formaterCharge(c)}</option>`).join('')}
            </select>
          </label>` : ''}
        ${seance.exercices.length > 1 ? '<button type="button" class="lien gauche" data-action="supprimer">Supprimer cet exercice</button>' : ''}
      </div>`;
  }

  const variantesDe = (prescription) =>
    alternatives(prescription.exerciceId, seance.exercices.map((e) => e.exerciceId), seance.lieu);

  // Une variante remplace l'exercice : on la propose tant qu'aucune série n'est faite.
  function dessinerVariante(prescription, faites) {
    if (faites.length) return '';
    const [proposee, ...autres] = variantesDe(prescription);
    if (!proposee) return '<p class="doux">Pas d\'autre variante pour ce muscle.</p>';
    return `
      <section class="variante" aria-label="Variante">
        ${vignette(proposee.id)}
        <span class="nom">Variante<strong class="detail">${proposee.nom}</strong>
          <span class="detail doux">${MATERIELS[proposee.materiel].libelle}${proposee.aVerifier ? ' · à vérifier dans ta salle' : ''}</span></span>
        <button type="button" class="secondaire" data-action="variante" data-id="${proposee.id}" aria-label="Faire ${proposee.nom} à la place">Choisir</button>
        ${autres.length ? '<button type="button" class="lien gauche" data-action="remplacer">Voir les autres variantes</button>' : ''}
      </section>`;
  }

  // Prochain exercice à finir après celui qui est ouvert, en revenant au début de la liste.
  function positionSuivante() {
    const nombre = seance.exercices.length;
    for (let ecart = 1; ecart < nombre; ecart += 1) {
      const position = (seance.position + ecart) % nombre;
      if (!estFini(seance.exercices[position])) return position;
    }
    return seance.position;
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
      const retard = Date.now() - seance.finRepos;
      seance.finRepos = null;
      enregistrerEtat(seance).catch(() => {});
      contenu.querySelector('#annonce').textContent = 'Repos terminé. Série suivante.';
      // En mode « écran verrouillé », la voix est déjà dans la piste en cours.
      if (!pisteEnCours()) jouerFinRepos().catch(() => {});
      if (alerte?.actif && retard < RETARD_MAX) notifierFinRepos(texteSuite()).catch((erreur) => console.error(erreur));
    }
  }

  // Ce qu'il faut faire après le repos : la série suivante, ou l'exercice suivant.
  function texteSuite() {
    const ouverte = seance.exercices[seance.position];
    const prescription = estFini(ouverte) ? seance.exercices[positionSuivante()] : ouverte;
    if (estFini(prescription)) return 'Tous tes exercices sont faits.';
    const exercice = EXERCICES.get(prescription.exerciceId);
    const numero = seriesDe(exercice.id).length + 1;
    const { charge } = proposer(prescription, numero);
    return `${prescription === ouverte ? '' : 'Exercice suivant : '}${exercice.nom}, série ${numero} sur ${prescription.series}${charge ? `, ${formaterCharge(charge)}` : ''}`;
  }

  // Pendant un appui : (re)lance la piste qui garde l'app active, écran verrouillé.
  function suivreRepos() {
    const reste = (seance.finRepos - Date.now()) / 1000;
    if (alerte?.verrouille && seance.finRepos && reste > 0) lancerPiste(reste, texteSuite(), afficherRepos);
    else arreterPiste();
  }

  const minuteur = setInterval(() => {
    if (contenu.isConnected) {
      afficherRepos();
      return;
    }
    clearInterval(minuteur);
    arreterPiste();
  }, 500);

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
    const ancienne = seriesDe(exercice.id).find((s) => s.numero === numero);
    await enregistrerSerie(suivante, prescription, numero, lue.charge, lue.repetitions, ancienne?.valideeLe);
    seance = suivante;
    series = await lireSeries(seance.id);
    if (!correction) {
      suivreRepos();
      effacerNotification().catch(() => {});
    }
    modifiee = null;
    dessiner();
  }

  async function allerExercice(position) {
    const suivante = { ...seance, position };
    await enregistrerEtat(suivante);
    seance = suivante;
    modifiee = null;
    ouvert = true;
    dessiner();
    montrerBloc();
  }

  function montrerBloc() {
    const tete = contenu.querySelectorAll('.tete-bloc')[seance.position];
    tete.focus({ preventScroll: true });
    tete.scrollIntoView({ block: 'start' });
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
      suivreRepos();
      afficherRepos();
    },
    // Toucher le bloc ouvert le replie, pour voir toute la séance d'un coup d'œil.
    ouvrir: async (bouton) => {
      const position = Number(bouton.dataset.position);
      if (!ouvert || position !== seance.position) {
        await allerExercice(position);
        return;
      }
      ouvert = false;
      modifiee = null;
      dessiner();
      contenu.querySelectorAll('.tete-bloc')[position].focus({ preventScroll: true });
    },
    suivant: () => allerExercice(positionSuivante()),
    // Variante proposée : pour cette séance seulement.
    variante: async (bouton) => {
      seance = await remplacerExercice({
        seance, position: seance.position, nouveauId: bouton.dataset.id, durable: false, profil, programme
      });
      dessiner();
      montrerBloc();
    },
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
      suivreRepos();
      afficherRepos();
    },
    alerte: async (bouton) => {
      const actif = bouton.dataset.actif === 'oui' && await demanderNotifications();
      alerte = { actif, verrouille: false };
      await garderAlerte(alerte);
      dessiner();
    },
    // Pour cette séance seulement. Le programme se modifie dans l'onglet Programme.
    series: async (bouton) => {
      const { ecart } = bouton.dataset;
      const { series: actuel } = seance.exercices[seance.position];
      seance = await changerSeries(seance, seance.position, actuel + Number(ecart));
      modifiee = null;
      dessiner();
      contenu.querySelector(`[data-action="series"][data-ecart="${ecart}"]`).focus({ preventScroll: true });
    },
    ajouter: async () => {
      if (seance.exercices.length >= MAX_EXERCICES_SEANCE) {
        contenu.querySelector('#erreur-generale').textContent = `${MAX_EXERCICES_SEANCE} exercices au maximum.`;
        return;
      }
      const exerciceId = await choisirExercice({
        dejaPresents: seance.exercices.map((e) => e.exerciceId), lieu: seance.lieu
      });
      if (!exerciceId) return;
      seance = await ajouterExercice({ seance, exerciceId, profil });
      modifiee = null;
      ouvert = true;
      dessiner();
      montrerBloc();
    },
    supprimer: async () => {
      const { position } = seance;
      const { exerciceId } = seance.exercices[position];
      const nombre = seriesDe(exerciceId).length;
      const effacees = nombre > 1 ? ` Ses ${nombre} séries validées seront effacées.` : ' Sa série validée sera effacée.';
      if (!await confirmer({
        titre: 'Supprimer cet exercice ?',
        texte: `« ${EXERCICES.get(exerciceId).nom} » sera retiré de cette séance.${nombre ? effacees : ''} Ton programme ne change pas.`,
        action: 'Supprimer'
      })) return;
      seance = await supprimerExercice(seance, position);
      series = await lireSeries(seance.id);
      modifiee = null;
      ouvert = false;
      dessiner();
      contenu.querySelector('h1').focus({ preventScroll: true });
    },
    remplacer: async () => {
      const position = seance.position;
      const proposerDurable = seance.lieu === profil.lieu && seance.cle !== SEANCE_LIBRE;
      const choix = await choisirAlternative({
        exerciceId: seance.exercices[position].exerciceId,
        dejaPresents: seance.exercices.map((e) => e.exerciceId),
        lieu: seance.lieu,
        proposerDurable
      });
      if (!choix) return;
      const durable = proposerDurable && choix.durable;
      seance = await remplacerExercice({ seance, position, nouveauId: choix.nouveauId, durable, profil, programme });
      if (durable) allerVers('seance'); // recharge le programme modifié
      else {
        dessiner();
        montrerBloc();
      }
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
      arreterPiste();
      dessinerResume(terminee);
    }
  };

  function dessinerResume(terminee) {
    contenu.innerHTML = `
      <section class="affiche fin ${teinteDe(terminee.cle)}">
        <div class="affiche-texte">
          <p class="surtitre">${echapper(terminee.nom)}</p>
          <h1 tabindex="-1">Séance terminée</h1>
        </div>
        <span class="grand-signe" aria-hidden="true">${icone('coche')}</span>
      </section>
      <section class="carte">
        <h2>Bilan <span class="doux">· ${series.length} série${series.length > 1 ? 's' : ''}</span></h2>
        ${dessinerBilan(calculerBilan(terminee, series, profil))}
      </section>
      <section class="carte">
        <h2>La suite pour chaque exercice</h2>
        ${dessinerDecisions(terminee.decisions)}
      </section>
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
