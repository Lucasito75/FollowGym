// Fenêtre « Remplacer un exercice » : alternatives pour le même muscle.

import { EXERCICES, MATERIELS, MUSCLES, avecCharge } from '../exercices.js';
import { vignette } from '../interface.js';

// Alternatives, d'abord celles du lieu choisi, puis les machines à vérifier dans la salle.
// À égalité, celles du même type (plusieurs muscles à la fois, ou un seul) passent devant.
export function alternatives(exerciceId, dejaPresents, lieu) {
  const { muscle, principal } = EXERCICES.get(exerciceId);
  const rang = (e) => (avecCharge(e) === (lieu === 'salle') ? 0 : 2) + (e.aVerifier ? 1 : 0)
    + (e.principal === principal ? 0 : 0.5);
  return [...EXERCICES.values()]
    .filter((e) => e.muscle === muscle && !dejaPresents.includes(e.id))
    .filter((e) => lieu === 'salle' || !avecCharge(e))
    .sort((a, b) => rang(a) - rang(b));
}

// Renvoie { nouveauId, durable }, ou null si l'utilisateur annule.
export function choisirAlternative({ exerciceId, dejaPresents, lieu, proposerDurable }) {
  const exercice = EXERCICES.get(exerciceId);
  const choix = alternatives(exerciceId, dejaPresents, lieu);

  return new Promise((resoudre) => {
    const dialogue = document.createElement('dialog');
    dialogue.setAttribute('aria-labelledby', 'remplacer-titre');
    dialogue.innerHTML = `
      <h2 id="remplacer-titre">Remplacer « ${exercice.nom} »</h2>
      <p class="doux">${choix.length
        ? `Autres exercices pour : ${MUSCLES[exercice.muscle].toLowerCase()}. Les séries et la charge s'adaptent.`
        : 'Aucune autre possibilité pour ce muscle.'}</p>
      ${proposerDurable && choix.length ? `
        <label class="case"><input type="checkbox" id="durable"> Garder aussi dans mon programme</label>` : ''}
      <div class="pile">
        ${choix.map((e) => `
          <button type="button" class="secondaire choix-exercice" data-id="${e.id}">
            ${vignette(e.id)}
            <span>${e.nom} · ${MATERIELS[e.materiel].libelle}${e.aVerifier ? '<br><small>À vérifier dans ta salle</small>' : ''}</span>
          </button>`).join('')}
        <button type="button" data-id="">Annuler</button>
      </div>
    `;
    dialogue.addEventListener('click', (evenement) => {
      const bouton = evenement.target.closest('[data-id]');
      if (bouton) dialogue.close(bouton.dataset.id);
    });
    dialogue.addEventListener('close', () => {
      const durable = !proposerDurable || Boolean(dialogue.querySelector('#durable')?.checked);
      dialogue.remove();
      resoudre(dialogue.returnValue ? { nouveauId: dialogue.returnValue, durable } : null);
    });
    document.body.append(dialogue);
    dialogue.showModal();
  });
}
