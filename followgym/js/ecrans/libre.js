// Écran « Créer ma séance » : l'utilisateur choisit ses exercices, sans toucher au programme.

import { lireReglage, toutLire } from '../db.js';
import { dureeEstimee, prescrire } from '../calculs.js';
import { MINUTES_ECHAUFFEMENT } from '../echauffement.js';
import { EXERCICES, GROUPES, MATERIELS, MUSCLES, avecCharge, groupeDe } from '../exercices.js';
import { confirmer, echapper, vignette } from '../interface.js';
import {
  MAX_EXERCICES_LIBRES, MAX_NOM, NOM_PAR_DEFAUT, garderSeanceLibre, lireSeancesLibres, supprimerSeanceLibre
} from '../libre.js';
import { commencerSeanceLibre, seanceEnCours } from '../seance.js';

export async function afficherLibre(contenu, { profil, allerVers }) {
  if (seanceEnCours((await toutLire()).seances)) {
    contenu.innerHTML = `
      <a class="retour" href="#aujourdhui">‹ Aujourd'hui</a>
      <h1>Créer ma séance</h1>
      <p>Une séance est déjà en cours. Termine-la avant d'en créer une autre.</p>
      <a class="bouton large" href="#seance">Reprendre la séance</a>`;
    return;
  }

  const repos = await lireReglage('repos');
  let gardees = await lireSeancesLibres();
  const vide = () => ({ id: null, nom: '', lieu: profil.lieu, exercices: [] });
  let brouillon = vide();
  let groupe = 'poussee';

  const possible = (exercice) => brouillon.lieu === 'salle' || !avecCharge(exercice);

  function dessiner() {
    contenu.innerHTML = `
      <a class="retour" href="#aujourdhui">‹ Aujourd'hui</a>
      <h1 tabindex="-1">${brouillon.id ? 'Modifier ma séance' : 'Créer ma séance'}</h1>
      ${gardees.length && !brouillon.id ? `
        <section class="carte">
          <h2>Mes séances</h2>
          <ul class="exercices">
            ${gardees.map((s, i) => `
              <li>
                <div class="ligne">
                  <span><strong>${echapper(s.nom)}</strong>
                    <span class="detail doux">${s.exercices.map((id) => EXERCICES.get(id).nom).join(', ')}</span></span>
                  <button type="button" data-action="lancer" data-rang="${i}" aria-label="Commencer ${echapper(s.nom)}">Commencer</button>
                </div>
                <div class="liens">
                  <button type="button" class="lien" data-action="modifier" data-rang="${i}" aria-label="Modifier ${echapper(s.nom)}">Modifier</button>
                  <button type="button" class="lien" data-action="supprimer" data-rang="${i}" aria-label="Supprimer ${echapper(s.nom)}">Supprimer</button>
                </div>
              </li>`).join('')}
          </ul>
        </section>
        <h2>Nouvelle séance</h2>` : ''}
      <div class="champ">
        <label for="nom">Nom de la séance</label>
        <input id="nom" type="text" maxlength="${MAX_NOM}" autocomplete="off" placeholder="${NOM_PAR_DEFAUT}" value="${echapper(brouillon.nom)}">
      </div>
      <div class="segments" role="group" aria-label="Lieu">
        <button type="button" data-action="lieu" data-lieu="salle" aria-pressed="${brouillon.lieu === 'salle'}">À la salle</button>
        <button type="button" data-action="lieu" data-lieu="maison" aria-pressed="${brouillon.lieu === 'maison'}">À la maison</button>
      </div>
      <section id="choisis" aria-live="polite"></section>
      <h2>Ajouter des exercices</h2>
      <div class="segments" role="group" aria-label="Groupe de travail">
        ${Object.entries(GROUPES).map(([cle, nom]) => `
          <button type="button" data-action="groupe" data-groupe="${cle}" aria-pressed="${cle === groupe}">${nom}</button>`).join('')}
      </div>
      <div id="catalogue"></div>
      <div class="barre-libre">
        <p id="erreur-generale" class="erreur" role="alert"></p>
        <div class="actions">
          ${brouillon.id ? '<button type="button" class="secondaire" data-action="annuler">Annuler</button>' : ''}
          <button type="button" class="secondaire" data-action="garder">Enregistrer</button>
          <button type="button" data-action="commencer">Commencer</button>
        </div>
      </div>
    `;
    dessinerChoisis();
    dessinerCatalogue();
  }

  function dessinerChoisis() {
    const ids = brouillon.exercices;
    const minutes = dureeEstimee(ids.map((id) => prescrire(EXERCICES.get(id), profil.objectif, profil.niveau)), repos)
      + MINUTES_ECHAUFFEMENT;
    contenu.querySelector('#choisis').innerHTML = ids.length ? `
      <h2>Ma séance <span class="doux">· ${ids.length} exercice${ids.length > 1 ? 's' : ''}, environ ${minutes} min</span></h2>
      <ol class="choisis">
        ${ids.map((id) => `
          <li><span>${EXERCICES.get(id).nom}</span>
            <button type="button" class="lien" data-action="retirer" data-id="${id}" aria-label="Retirer ${EXERCICES.get(id).nom}">Retirer</button></li>`).join('')}
      </ol>` : '<p class="doux">Choisis tes exercices ci-dessous. Les séries et les charges s\'adaptent à ton objectif.</p>';
  }

  function dessinerCatalogue() {
    const liste = [...EXERCICES.values()].filter((e) => groupeDe(e) === groupe && possible(e));
    contenu.querySelector('#catalogue').innerHTML = `
      ${groupe === 'tirage' && brouillon.lieu === 'maison' ? '<p class="doux">Sans matériel, les biceps ne sont pas ciblés.</p>' : ''}
      ${liste.map((e) => `
        <label class="case exercice-libre">
          <input type="checkbox" value="${e.id}" ${brouillon.exercices.includes(e.id) ? 'checked' : ''}>
          ${vignette(e.id)}
          <span>${e.nom}<span class="detail doux">${MUSCLES[e.muscle]} · ${MATERIELS[e.materiel].libelle}${e.aVerifier ? ' · à vérifier dans ta salle' : ''}</span></span>
        </label>`).join('')}`;
  }

  function montrerErreur(texte) {
    contenu.querySelector('#erreur-generale').textContent = texte;
  }

  // Renvoie la séance prête, ou null avec un message.
  function valider() {
    if (brouillon.exercices.length === 0) {
      montrerErreur('Choisis au moins un exercice.');
      return null;
    }
    return { ...brouillon, id: brouillon.id ?? new Date().toISOString(), nom: brouillon.nom.trim() || NOM_PAR_DEFAUT };
  }

  async function lancer({ nom, lieu, exercices }) {
    await commencerSeanceLibre({ nom, lieu, ids: exercices, profil });
    allerVers('seance');
  }

  function revenirEnHaut() {
    dessiner();
    window.scrollTo(0, 0);
    contenu.querySelector('h1').focus({ preventScroll: true });
  }

  const ACTIONS = {
    lancer: ({ rang }) => lancer(gardees[rang]),
    modifier: ({ rang }) => {
      brouillon = structuredClone(gardees[rang]);
      groupe = groupeDe(EXERCICES.get(brouillon.exercices[0]));
      revenirEnHaut();
    },
    supprimer: async ({ rang }) => {
      const { id, nom } = gardees[rang];
      if (!await confirmer({
        titre: 'Supprimer cette séance ?',
        texte: `« ${nom} » ne sera plus proposée. Tes séances déjà faites restent dans l'historique.`,
        action: 'Supprimer'
      })) return;
      await supprimerSeanceLibre(id);
      gardees = await lireSeancesLibres();
      revenirEnHaut();
    },
    lieu: ({ lieu }) => {
      brouillon.lieu = lieu;
      brouillon.exercices = brouillon.exercices.filter((id) => possible(EXERCICES.get(id)));
      dessiner();
      contenu.querySelector(`[data-lieu="${lieu}"]`).focus({ preventScroll: true });
    },
    groupe: ({ groupe: choisi }) => {
      groupe = choisi;
      for (const b of contenu.querySelectorAll('[data-groupe]')) b.setAttribute('aria-pressed', b.dataset.groupe === groupe);
      dessinerCatalogue();
    },
    retirer: ({ id }) => {
      brouillon.exercices = brouillon.exercices.filter((e) => e !== id);
      dessinerChoisis();
      dessinerCatalogue();
    },
    annuler: () => {
      brouillon = vide();
      revenirEnHaut();
    },
    garder: async () => {
      const seance = valider();
      if (!seance) return;
      await garderSeanceLibre(seance);
      gardees = await lireSeancesLibres();
      brouillon = vide();
      revenirEnHaut();
    },
    commencer: async () => {
      const seance = valider();
      if (!seance) return;
      if (brouillon.id) await garderSeanceLibre(seance);
      await lancer(seance);
    }
  };

  contenu.addEventListener('input', (evenement) => {
    if (evenement.target.id === 'nom') brouillon.nom = evenement.target.value;
  });
  contenu.addEventListener('change', (evenement) => {
    const champ = evenement.target;
    if (champ.type !== 'checkbox') return;
    if (champ.checked && brouillon.exercices.length === MAX_EXERCICES_LIBRES) {
      champ.checked = false;
      montrerErreur(`${MAX_EXERCICES_LIBRES} exercices au maximum.`);
      return;
    }
    montrerErreur('');
    brouillon.exercices = champ.checked
      ? [...brouillon.exercices, champ.value]
      : brouillon.exercices.filter((id) => id !== champ.value);
    dessinerChoisis();
  });

  let occupe = false; // évite un double appui pendant un enregistrement
  contenu.addEventListener('click', async (evenement) => {
    const bouton = evenement.target.closest('[data-action]');
    if (!bouton || occupe) return;
    occupe = true;
    try {
      await ACTIONS[bouton.dataset.action](bouton.dataset);
    } catch (erreur) {
      console.error(erreur);
      montrerErreur('L\'enregistrement a échoué. Rien n\'a été perdu : réessaie.');
    } finally {
      occupe = false;
    }
  });

  dessiner();
}
