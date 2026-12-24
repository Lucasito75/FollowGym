// Fenêtre « Ajouter un exercice », pour une séance en cours ou le programme.

import { EXERCICES, GROUPES, MATERIELS, MUSCLES, avecCharge, groupeDe } from '../exercices.js';
import { vignette } from '../interface.js';

export const MAX_EXERCICES_SEANCE = 15;

export function exercicesAjoutables(groupe, dejaPresents, lieu) {
  return [...EXERCICES.values()].filter((e) => groupeDe(e) === groupe
    && !dejaPresents.includes(e.id) && (lieu === 'salle' || !avecCharge(e)));
}

// Renvoie l'id choisi, ou null si l'utilisateur annule.
export function choisirExercice({ dejaPresents, lieu }) {
  return new Promise((resoudre) => {
    // La fenêtre s'ouvre sur le groupe du premier exercice de la séance.
    let groupe = dejaPresents.length ? groupeDe(EXERCICES.get(dejaPresents[0])) : 'poussee';
    const dialogue = document.createElement('dialog');
    dialogue.setAttribute('aria-labelledby', 'ajouter-titre');
    dialogue.innerHTML = `
      <h2 id="ajouter-titre">Ajouter un exercice</h2>
      <div class="segments" role="group" aria-label="Groupe de travail">
        ${Object.entries(GROUPES).map(([cle, nom]) => `<button type="button" data-groupe="${cle}">${nom}</button>`).join('')}
      </div>
      <div class="pile" id="ajouter-liste"></div>
      <button type="button" class="large" data-id="">Annuler</button>
    `;

    function dessiner() {
      for (const b of dialogue.querySelectorAll('[data-groupe]')) b.setAttribute('aria-pressed', b.dataset.groupe === groupe);
      const liste = exercicesAjoutables(groupe, dejaPresents, lieu);
      dialogue.querySelector('#ajouter-liste').innerHTML = liste.map((e) => `
        <button type="button" class="secondaire choix-exercice" data-id="${e.id}">
          ${vignette(e.id)}
          <span>${e.nom}<br><small>${MUSCLES[e.muscle]} · ${MATERIELS[e.materiel].libelle}${e.aVerifier ? ' · à vérifier dans ta salle' : ''}</small></span>
        </button>`).join('') || '<p class="doux">Tous les exercices de ce groupe sont déjà dans la séance.</p>';
    }

    dialogue.addEventListener('click', (evenement) => {
      const bouton = evenement.target.closest('[data-groupe], [data-id]');
      if (!bouton) return;
      if (bouton.dataset.groupe) {
        groupe = bouton.dataset.groupe;
        dessiner();
      } else dialogue.close(bouton.dataset.id);
    });
    dialogue.addEventListener('close', () => {
      dialogue.remove();
      resoudre(dialogue.returnValue || null);
    });
    dessiner();
    document.body.append(dialogue);
    dialogue.showModal();
  });
}
