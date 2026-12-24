// Fenêtre qui change UN SEUL paramètre du profil, sans toucher aux autres.

import { ecrire, lire } from '../db.js';
import { icone } from '../icones.js';
import { bref, echapper } from '../interface.js';
import { JOURS, TYPES_PPL, completerTypes, conseilProgramme, libelle, validerProfil } from '../profil.js';
import { dessinerChamp, dessinerTypes, lireFormulaire } from './champs.js';

const NOMS = {
  age: 'Âge',
  poids: 'Poids',
  taille: 'Taille',
  lieu: 'Lieu',
  niveau: 'Niveau',
  objectif: 'Objectif',
  jours: 'Jours',
  duree: 'Durée',
  typeProgramme: 'Programme',
  typesParJour: 'Séance de chaque jour'
};

// Ces choix changent les exercices : le programme est recréé.
const RECREENT = ['lieu', 'niveau', 'objectif', 'duree', 'typeProgramme'];

const courts = (jours) => JOURS.filter((j) => jours.includes(j.valeur)).map((j) => j.court).join(' · ');

function valeurDe(profil, champ) {
  if (champ === 'age') return `${profil.age} ans`;
  if (champ === 'poids') return `${profil.poids.toLocaleString('fr-FR')} kg`;
  if (champ === 'taille') return `${profil.taille} cm`;
  if (champ === 'jours') return courts(profil.jours);
  if (champ === 'typeProgramme') return profil.typeProgramme === 'ppl' ? 'Push, pull, legs' : 'Haut / bas';
  if (champ === 'lieu') return profil.lieu === 'salle' ? 'Salle de sport' : 'Maison';
  if (champ === 'typesParJour') {
    return Object.values(completerTypes(profil.jours, profil.typesParJour))
      .map((type) => TYPES_PPL.find((t) => t.valeur === type).nom).join(' · ');
  }
  return libelle(champ, profil[champ]);
}

// Une tuile par paramètre : un appui ouvre sa fenêtre.
export function dessinerTuiles(profil, champs) {
  return champs
    .filter((champ) => champ !== 'typesParJour' || profil.typeProgramme === 'ppl')
    .map((champ) => `
      <button type="button" class="tuile ${['jours', 'typesParJour'].includes(champ) ? 'tuile-large' : ''}" data-parametre="${champ}">
        ${icone(champ)}
        <span class="tuile-nom">${NOMS[champ]}</span>
        <strong>${echapper(valeurDe(profil, champ))}</strong>
      </button>`).join('');
}

// « rafraichir » redessine l'écran après un changement.
export function relierTuiles(contenu, rafraichir) {
  for (const tuile of contenu.querySelectorAll('[data-parametre]')) {
    tuile.addEventListener('click', async () => {
      const champ = tuile.dataset.parametre;
      // Relu à chaque fois : un autre paramètre vient peut-être de changer.
      if (!await reglerParametre(await lire('profil', 'moi'), champ)) return;
      await rafraichir();
      document.querySelector(`[data-parametre="${champ}"]`)?.focus({ preventScroll: true });
      bref(`${NOMS[champ]} : c'est enregistré`);
    });
  }
}

// Renvoie true si la valeur a changé et qu'elle est enregistrée.
function reglerParametre(profil, champ) {
  return new Promise((resoudre) => {
    const types = champ === 'typesParJour';
    const reponses = structuredClone(profil);
    const dialogue = document.createElement('dialog');
    dialogue.setAttribute('aria-label', NOMS[champ]);
    dialogue.innerHTML = `
      <form novalidate>
        <div class="dialogue-tete">${icone(champ)}<span>${NOMS[champ]}</span></div>
        <div id="zone-champ"></div>
        <p id="conseil" class="conseil" role="status"></p>
        <p id="erreur-parametre" class="erreur" role="alert"></p>
        <div class="actions">
          <button type="button" class="secondaire" id="annuler-parametre">Annuler</button>
          <button type="submit">Enregistrer</button>
        </div>
      </form>`;
    const formulaire = dialogue.querySelector('form');

    function dessiner(erreur) {
      dialogue.querySelector('#zone-champ').innerHTML = types
        ? dessinerTypes(profil.jours, reponses.typesParJour)
        : dessinerChamp(champ, reponses, erreur);
    }

    const change = () => String(reponses[champ]) !== String(profil[champ]);

    function conseiller() {
      let texte = '';
      if (['jours', 'typeProgramme', 'typesParJour'].includes(champ)) {
        texte = conseilProgramme([...reponses.jours].sort(), reponses.typeProgramme, reponses.typesParJour);
      }
      if (RECREENT.includes(champ) && change()) {
        const charges = champ === 'objectif'
          ? 'Tes charges seront recalculées et ton historique est gardé'
          : 'Tes charges et ton historique sont gardés';
        texte = `Ton programme sera recréé. ${charges}, mais pas les exercices que tu as modifiés dans le programme. ${texte}`;
      }
      dialogue.querySelector('#conseil').textContent = texte.trim();
    }

    formulaire.addEventListener('input', (evenement) => {
      const { jour } = evenement.target.dataset;
      if (types) {
        reponses.typesParJour = { ...completerTypes(profil.jours, reponses.typesParJour), [jour]: evenement.target.value };
      } else Object.assign(reponses, lireFormulaire(formulaire, [champ]));
      conseiller();
    });

    formulaire.addEventListener('submit', async (evenement) => {
      evenement.preventDefault();
      const { erreurs, profil: nouveau } = validerProfil(reponses);
      if (!nouveau) {
        dessiner(erreurs[champ] ?? Object.values(erreurs)[0]);
        dialogue.querySelector('input, select').focus();
        return;
      }
      if (JSON.stringify({ ...profil, ...nouveau }) === JSON.stringify(profil)) {
        dialogue.close();
        return;
      }
      try {
        await ecrire('profil', { ...nouveau, id: profil.id, creeLe: profil.creeLe });
        dialogue.close('oui');
      } catch (erreur) {
        console.error(erreur);
        dialogue.querySelector('#erreur-parametre').textContent = 'Ce choix n\'a pas pu être enregistré. Réessaie.';
      }
    });

    dialogue.querySelector('#annuler-parametre').addEventListener('click', () => dialogue.close());
    dialogue.addEventListener('close', () => {
      dialogue.remove();
      resoudre(dialogue.returnValue === 'oui');
    });
    dessiner();
    conseiller();
    document.body.append(dialogue);
    dialogue.showModal();
    const texte = dialogue.querySelector('input[type="text"]');
    texte?.focus();
    texte?.select();
  });
}
