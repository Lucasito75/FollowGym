// Questions du profil, partagées par la création du profil et les réglages.

import { CHOIX, JOURS, TYPES_PPL, completerTypes } from '../profil.js';
import { echapper } from '../interface.js';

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

// En PPL : une liste push / pull / legs pour chaque jour choisi.
export function dessinerTypes(jours, typesParJour) {
  const types = completerTypes(jours, typesParJour);
  return `
    <fieldset class="types">
      <legend>Quelle séance chaque jour ?</legend>
      ${jours.map((jour) => `
        <label class="jour-type">
          <span>${JOURS.find((j) => j.valeur === jour).libelle}</span>
          <select data-jour="${jour}">
            ${TYPES_PPL.map((t) => `<option value="${t.valeur}" ${t.valeur === types[jour] ? 'selected' : ''}>${t.libelle}</option>`).join('')}
          </select>
        </label>`).join('')}
    </fieldset>`;
}

// Lit les réponses affichées.
export function lireFormulaire(formulaire, champs) {
  const donnees = new FormData(formulaire);
  const lues = {};
  for (const champ of champs) {
    if (champ === 'jours') lues.jours = donnees.getAll('jours').map(Number);
    else lues[champ] = donnees.get(champ) ?? undefined;
  }
  return lues;
}

export function dessinerChamp(champ, reponses, erreur) {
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
