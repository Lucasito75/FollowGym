// Petits outils d'affichage partagés par les écrans.

import { EXERCICES, MATERIELS, avecCharge, imageDe } from './exercices.js';

// Rend un texte sans danger dans du HTML.
export function echapper(texte) {
  return String(texte ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function formaterDate(date) {
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
    .format(new Date(date));
}

// Exemple : « Jeudi 24 décembre ».
export function formaterJour(date) {
  const texte = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(date);
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}

export function formaterCharge(charge) {
  return `${charge.toLocaleString('fr-FR')} kg`;
}

// Date de l'appareil au format 2026-12-22.
export function dateLocale(date) {
  const deux = (nombre) => String(nombre).padStart(2, '0');
  return `${date.getFullYear()}-${deux(date.getMonth() + 1)}-${deux(date.getDate())}`;
}

// 95 devient « 1:35 ».
export function formaterChrono(secondes) {
  return `${Math.floor(secondes / 60)}:${String(secondes % 60).padStart(2, '0')}`;
}

// 90 devient « 1 min 30 ».
export function formaterRepos(secondes) {
  const minutes = Math.floor(secondes / 60);
  const reste = secondes % 60;
  if (minutes === 0) return `${reste} s`;
  return reste ? `${minutes} min ${reste}` : `${minutes} min`;
}

// Petite image d'un exercice : seule la position d'arrivée est visible.
export function vignette(id) {
  return `<img class="vignette" src="${imageDe(id)}" alt="" width="112" height="56" loading="lazy" decoding="async">`;
}

// Liste des exercices d'une séance. « charges » associe un exercice à sa charge.
// « remplacable » ajoute un bouton Remplacer, avec la clé de la séance.
export function dessinerExercices(exercices, charges, remplacable = null) {
  return `
    <ul class="exercices">
      ${exercices.map((e) => {
        const exercice = EXERCICES.get(e.exerciceId);
        const connue = charges.get(e.exerciceId);
        let charge = 'Poids du corps';
        if (avecCharge(exercice)) charge = connue === undefined ? 'À trouver' : formaterCharge(connue);
        return `
          <li>
            <div class="ligne">
              ${vignette(exercice.id)}
              <span class="nom"><strong>${exercice.nom}</strong>
                <span class="detail doux">${avecCharge(exercice) ? `${MATERIELS[exercice.materiel].libelle} · ` : ''}${e.series} × ${e.repetitionsMin} à ${e.repetitionsMax}</span></span>
              <span class="valeur">${charge}${exercice.materiel === 'halteres' && connue !== undefined ? '<span class="detail doux">par haltère</span>' : ''}</span>
            </div>
            ${remplacable ? `<button type="button" class="lien gauche" data-remplacer="${e.exerciceId}" data-seance="${remplacable}" aria-label="Remplacer ${exercice.nom}" hidden>Remplacer</button>` : ''}
          </li>`;
      }).join('')}
    </ul>`;
}

const ACTIONS = {
  trouver: 'Charge trouvée',
  augmenter: 'Augmenter',
  garder: 'Garder',
  baisser: 'Baisser',
  variante: 'Changer de variante'
};

// Ce que l'app a décidé pour chaque exercice à la fin d'une séance.
export function dessinerDecisions(decisions) {
  return `
    <ul class="exercices">
      ${decisions.map((d) => {
        const cible = d.remplacant ? EXERCICES.get(d.remplacant).nom : d.charge && formaterCharge(d.charge);
        return `
          <li>
            <strong>${EXERCICES.get(d.exerciceId).nom}</strong>
            <span class="detail action-${d.action}">${ACTIONS[d.action]}${cible ? ` : ${cible}` : ''}</span>
            <span class="detail doux">${echapper(d.raison)}</span>
          </li>`;
      }).join('')}
    </ul>`;
}

// Demande une confirmation. Renvoie true si l'utilisateur accepte.
export function confirmer({ titre, texte, action }) {
  return new Promise((resoudre) => {
    const dialogue = document.createElement('dialog');
    dialogue.setAttribute('aria-labelledby', 'dialogue-titre');
    dialogue.setAttribute('aria-describedby', 'dialogue-texte');
    dialogue.innerHTML = `
      <h2 id="dialogue-titre">${echapper(titre)}</h2>
      <p id="dialogue-texte">${echapper(texte)}</p>
      <div class="actions">
        <button type="button" class="secondaire" data-reponse="non">Annuler</button>
        <button type="button" data-reponse="oui">${echapper(action)}</button>
      </div>
    `;
    dialogue.addEventListener('click', (evenement) => {
      const bouton = evenement.target.closest('[data-reponse]');
      if (bouton) dialogue.close(bouton.dataset.reponse);
    });
    dialogue.addEventListener('close', () => {
      dialogue.remove();
      resoudre(dialogue.returnValue === 'oui');
    });
    document.body.append(dialogue);
    dialogue.showModal();
  });
}
