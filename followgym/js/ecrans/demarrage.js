// Création du profil en trois étapes. Ensuite, chaque réponse se change dans parametre.js.

import { ecrire, ecrireReglage, lireReglage, supprimer, toutRemplacer } from '../db.js';
import { conseilProgramme, validerProfil } from '../profil.js';
import { verifierSauvegarde } from '../sauvegarde.js';
import { dessinerChamp, dessinerTypes, lireFormulaire } from './champs.js';

const ETAPES = [
  { titre: 'Toi', champs: ['age', 'poids', 'taille'] },
  { titre: 'Ton entraînement', champs: ['lieu', 'niveau', 'objectif'] },
  { titre: 'Ton organisation', champs: ['jours', 'duree', 'typeProgramme'] }
];

// « terminer » reçoit le profil créé, ou rien après un import.
export async function afficherDemarrage(contenu, { terminer }) {
  const reponses = { ...await lireReglage('brouillon') };
  let etape = 0;

  function dessiner(erreurs = {}) {
    const { titre, champs } = ETAPES[etape];
    const derniere = etape === ETAPES.length - 1;

    contenu.innerHTML = `
      <p class="date">Étape ${etape + 1} sur ${ETAPES.length}</p>
      <progress class="avancee" value="${etape + 1}" max="${ETAPES.length}" aria-hidden="true"></progress>
      <h1 tabindex="-1">${titre}</h1>
      ${etape === 0 ? '<p>Bienvenue dans FollowGym. Tes réponses servent à préparer ton programme et restent sur cet appareil.</p>' : ''}
      <form novalidate>
        ${champs.map((champ) => dessinerChamp(champ, reponses, erreurs[champ])).join('')}
        <div id="types-ppl"></div>
        <p id="conseil" class="conseil" role="status"></p>
        <p id="erreur-generale" class="erreur" role="alert"></p>
        <div class="actions">
          ${etape > 0 ? '<button type="button" class="secondaire" id="retour">Retour</button>' : ''}
          <button type="submit">${derniere ? 'Créer mon profil' : 'Continuer'}</button>
        </div>
      </form>
      ${etape === 0 ? `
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
      if (!jour) afficherTypes();
      afficherConseil();
      // Les réponses sont gardées même si l'app se ferme.
      ecrireReglage('brouillon', { ...reponses }).catch(() => {});
    });
    formulaire.addEventListener('submit', (evenement) => {
      evenement.preventDefault();
      valider();
    });
    contenu.querySelector('#retour')?.addEventListener('click', () => changerEtape(etape - 1));
    contenu.querySelector('#fichier')?.addEventListener('change', importer);
    afficherTypes();
    afficherConseil();
  }

  // En PPL : une liste push / pull / legs pour chaque jour choisi.
  function afficherTypes() {
    if (etape !== 2) return;
    const jours = [...(reponses.jours || [])].sort();
    const visible = reponses.typeProgramme === 'ppl' && jours.length > 0;
    contenu.querySelector('#types-ppl').innerHTML = visible ? dessinerTypes(jours, reponses.typesParJour) : '';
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
        creeLe: new Date().toISOString()
      });
    } catch (erreur) {
      console.error(erreur);
      contenu.querySelector('#erreur-generale').textContent =
        'Ton profil n\'a pas pu être enregistré. Tes réponses sont toujours affichées : réessaie.';
      return;
    }
    supprimer('reglages', 'brouillon').catch(() => {});
    // Demande au navigateur de ne pas effacer les données automatiquement.
    navigator.storage?.persist?.().catch(() => {});
    terminer(resultat.profil);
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
