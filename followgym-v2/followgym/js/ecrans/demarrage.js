// Création du profil en trois étapes. Le même écran sert à le modifier.

import { ecrire, ecrireReglage, lireReglage, supprimer, toutRemplacer } from '../db.js';
import { CHOIX, JOURS, TYPES_PPL, completerTypes, conseilProgramme, validerProfil } from '../profil.js';
import { verifierSauvegarde } from '../sauvegarde.js';
import { confirmer, echapper } from '../interface.js';

const ETAPES = [
  { titre: 'Toi', champs: ['age', 'poids', 'taille'] },
  { titre: 'Ton entraînement', champs: ['lieu', 'niveau', 'objectif'] },
  { titre: 'Ton organisation', champs: ['jours', 'duree', 'typeProgramme'] }
];

const QUESTIONS = {
  age: 'Âge (ans)',
  poids: 'Poids (kg)',
  taille: 'Taille (cm)',
  lieu: 'Où t\'entraînes-tu ?',
  niveau: 'Quel est ton niveau ?',
  objectif: 'Quel est ton objectif ?',
  jours: 'Quels jours t\'entraînes-tu ?',
  duree: 'Combien de temps dure une séance ?',
  typeProgramme: 'Quel type de programme veux-tu ?'
};

// « profil » vaut null à la création. « terminer » est appelée à la fin ou en cas d'annulation.
export async function afficherDemarrage(contenu, { profil, terminer, etape: premiere = 0 }) {
  const creation = !profil;
  const depart = creation ? (await lireReglage('brouillon')) || {} : { ...profil };
  const reponses = { ...depart };
  let etape = premiere;
  let modifie = false;

  function dessiner(erreurs = {}) {
    const { titre, champs } = ETAPES[etape];
    const derniere = etape === ETAPES.length - 1;

    contenu.innerHTML = `
      <p class="date">Étape ${etape + 1} sur ${ETAPES.length}</p>
      <h1 tabindex="-1">${titre}</h1>
      ${creation && etape === 0 ? '<p>Bienvenue dans FollowGym. Tes réponses servent à préparer ton programme et restent sur cet appareil.</p>' : ''}
      ${creation ? '' : '<p class="doux">Changer le lieu, le niveau, l\'objectif, la durée ou les séances recrée ton programme. Tes charges et ton historique sont gardés, mais pas tes exercices remplacés.</p>'}
      <form novalidate>
        ${champs.map((champ) => dessinerChamp(champ, reponses, erreurs[champ])).join('')}
        <div id="types-ppl"></div>
        <p id="conseil" class="conseil" role="status"></p>
        <p id="erreur-generale" class="erreur" role="alert"></p>
        <div class="actions">
          ${etape > 0 ? '<button type="button" class="secondaire" id="retour">Retour</button>' : ''}
          <button type="submit">${derniere ? (creation ? 'Créer mon profil' : 'Enregistrer') : 'Continuer'}</button>
        </div>
      </form>
      ${creation ? '' : '<button type="button" class="lien" id="annuler">Annuler les modifications</button>'}
      ${creation && etape === 0 ? `
        <section class="carte">
          <h2>Tu as déjà une sauvegarde ?</h2>
          <p class="doux">Choisis ton fichier JSON pour retrouver ton profil et tes séances.</p>
          <label class="bouton secondaire">Importer une sauvegarde
            <input type="file" id="fichier" accept=".json,application/json">
          </label>
          <p id="erreur-import" class="erreur" role="alert"></p>
        </section>` : ''}
    `;

    const formulaire = contenu.querySelector('form');
    formulaire.addEventListener('input', (evenement) => {
      const { jour } = evenement.target.dataset;
      if (jour) reponses.typesParJour = { ...reponses.typesParJour, [jour]: evenement.target.value };
      Object.assign(reponses, lireFormulaire(formulaire, champs));
      modifie = true;
      if (!jour) afficherTypes();
      afficherConseil();
      // À la création, les réponses sont gardées même si l'app se ferme.
      if (creation) ecrireReglage('brouillon', { ...reponses }).catch(() => {});
    });
    formulaire.addEventListener('submit', (evenement) => {
      evenement.preventDefault();
      valider();
    });
    contenu.querySelector('#retour')?.addEventListener('click', () => changerEtape(etape - 1));
    contenu.querySelector('#annuler')?.addEventListener('click', annuler);
    contenu.querySelector('#fichier')?.addEventListener('change', importer);
    afficherTypes();
    afficherConseil();
  }

  // En PPL : une liste push / pull / legs pour chaque jour choisi.
  function afficherTypes() {
    if (etape !== 2) return;
    const jours = [...(reponses.jours || [])].sort();
    const types = completerTypes(jours, reponses.typesParJour);
    const visible = reponses.typeProgramme === 'ppl' && jours.length > 0;
    contenu.querySelector('#types-ppl').innerHTML = !visible ? '' : `
      <fieldset class="choix">
        <legend>Quelle séance chaque jour ?</legend>
        <div class="options">
          ${jours.map((jour) => `
            <label class="jour-type">
              <span>${JOURS.find((j) => j.valeur === jour).libelle}</span>
              <select data-jour="${jour}">
                ${TYPES_PPL.map((t) => `<option value="${t.valeur}" ${t.valeur === types[jour] ? 'selected' : ''}>${t.libelle}</option>`).join('')}
              </select>
            </label>`).join('')}
        </div>
      </fieldset>`;
  }

  function afficherConseil() {
    if (etape !== 2) return;
    contenu.querySelector('#conseil').textContent =
      conseilProgramme([...(reponses.jours || [])].sort(), reponses.typeProgramme, reponses.typesParJour);
  }

  function changerEtape(nouvelle) {
    etape = nouvelle;
    dessiner();
    window.scrollTo(0, 0);
    contenu.querySelector('h1').focus({ preventScroll: true });
  }

  async function valider() {
    const resultat = validerProfil(reponses);
    const champFaux = ETAPES[etape].champs.find((champ) => resultat.erreurs[champ]);
    if (champFaux) {
      dessiner(resultat.erreurs);
      contenu.querySelector(`[name="${champFaux}"]`).focus();
      return;
    }
    if (etape < ETAPES.length - 1) {
      changerEtape(etape + 1);
      return;
    }
    // Une étape précédente peut être incorrecte, par exemple avec un ancien brouillon.
    if (!resultat.profil) {
      etape = ETAPES.findIndex((e) => e.champs.some((champ) => resultat.erreurs[champ]));
      dessiner(resultat.erreurs);
      return;
    }

    try {
      await ecrire('profil', {
        ...resultat.profil,
        id: 'moi',
        creeLe: creation ? new Date().toISOString() : profil.creeLe
      });
    } catch (erreur) {
      console.error(erreur);
      contenu.querySelector('#erreur-generale').textContent =
        'Ton profil n\'a pas pu être enregistré. Tes réponses sont toujours affichées : réessaie.';
      return;
    }
    if (creation) {
      supprimer('reglages', 'brouillon').catch(() => {});
      // Demande au navigateur de ne pas effacer les données automatiquement.
      navigator.storage?.persist?.().catch(() => {});
    }
    terminer(resultat.profil);
  }

  async function annuler() {
    const abandon = !modifie || await confirmer({
      titre: 'Annuler les modifications ?',
      texte: 'Ton profil restera comme avant.',
      action: 'Oui, annuler'
    });
    if (abandon) terminer();
  }

  async function importer(evenement) {
    const fichier = evenement.target.files[0];
    if (!fichier) return;
    try {
      await toutRemplacer(verifierSauvegarde(await fichier.text()));
      terminer();
    } catch (erreur) {
      contenu.querySelector('#erreur-import').textContent = erreur.message;
      evenement.target.value = '';
    }
  }

  dessiner();
}

// Lit les réponses de l'étape affichée.
function lireFormulaire(formulaire, champs) {
  const donnees = new FormData(formulaire);
  const lues = {};
  for (const champ of champs) {
    if (champ === 'jours') lues.jours = donnees.getAll('jours').map(Number);
    else lues[champ] = donnees.get(champ) ?? undefined;
  }
  return lues;
}

function dessinerChamp(champ, reponses, erreur) {
  const messageErreur = `<p class="erreur" id="erreur-${champ}">${echapper(erreur)}</p>`;
  const lienErreur = erreur ? `aria-invalid="true" aria-describedby="erreur-${champ}"` : '';

  if (champ in CHOIX || champ === 'jours') {
    const plusieurs = champ === 'jours';
    const options = plusieurs ? JOURS : CHOIX[champ];
    const choisies = (plusieurs ? reponses.jours || [] : [reponses[champ]]).map(String);
    return `
      <fieldset class="${plusieurs ? 'jours' : 'choix'}" ${erreur ? `aria-describedby="erreur-${champ}"` : ''}>
        <legend>${QUESTIONS[champ]}</legend>
        <div class="options">
          ${options.map((option) => `
            <label>
              <input type="${plusieurs ? 'checkbox' : 'radio'}" name="${champ}" value="${option.valeur}"
                ${plusieurs ? `aria-label="${option.libelle}"` : ''}
                ${choisies.includes(String(option.valeur)) ? 'checked' : ''}>
              <span>${plusieurs ? option.court : option.libelle}</span>
            </label>`).join('')}
        </div>
        ${messageErreur}
      </fieldset>`;
  }

  const clavier = champ === 'poids' ? 'decimal' : 'numeric';
  const valeur = typeof reponses[champ] === 'number'
    ? String(reponses[champ]).replace('.', ',')
    : reponses[champ];
  return `
    <div class="champ">
      <label for="champ-${champ}">${QUESTIONS[champ]}</label>
      <input id="champ-${champ}" name="${champ}" type="text" inputmode="${clavier}"
        autocomplete="off" maxlength="6" value="${echapper(valeur)}" ${lienErreur}>
      ${messageErreur}
    </div>`;
}
