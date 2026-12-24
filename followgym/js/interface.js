// Petits outils d'affichage partagés par les écrans.

import { icone } from './icones.js';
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

// 424 devient « 7 h 04 ».
export function formaterDuree(minutes) {
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;
}

// Petite image d'un exercice : seule la position d'arrivée est visible.
export function vignette(id) {
  return `<img class="vignette" src="${imageDe(id)}" alt="" width="112" height="56" loading="lazy" decoding="async">`;
}

// Confirmation courte en bas de l'écran, qui disparaît seule.
export function bref(texte) {
  document.querySelector('.bref')?.remove();
  const zone = document.createElement('p');
  zone.className = 'bref';
  zone.setAttribute('role', 'status');
  document.body.append(zone);
  zone.textContent = texte;
  setTimeout(() => zone.remove(), 2500);
}

// Grande carte de couleur : une séance, avec l'image d'un de ses exercices.
// « infos » contient des paires [icône, texte], « suite » le HTML des boutons.
export function dessinerAffiche({ teinte, surtitre, titre, exerciceId, infos = [], suite = '', niveau = 'h2' }) {
  return `
    <section class="affiche ${teinte}">
      ${exerciceId ? `<img src="${imageDe(exerciceId)}" alt="" width="960" height="480">` : ''}
      <div class="affiche-texte">
        ${surtitre ? `<p class="surtitre">${echapper(surtitre)}</p>` : ''}
        <${niveau}>${echapper(titre)}</${niveau}>
        ${infos.length ? `<ul class="puces">${infos.map(([nom, texte]) => `<li>${icone(nom)}${echapper(texte)}</li>`).join('')}</ul>` : ''}
      </div>
      ${suite}
    </section>`;
}

// Liste des exercices d'une séance. « charges » associe un exercice à sa charge.
// « remplacable » ajoute les outils de modification, avec la clé de la séance.
export function dessinerExercices(exercices, charges, remplacable = null) {
  return `
    <ul class="exercices tuiles">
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
            ${remplacable ? `
              <div class="outils-exercice" data-seance="${remplacable}" data-id="${e.exerciceId}" hidden>
                <div class="compteur" role="group" aria-label="Séries de ${exercice.nom}">
                  <button type="button" class="secondaire" data-outil="moins" aria-label="Une série de moins">−</button>
                  <output>${e.series} série${e.series > 1 ? 's' : ''}</output>
                  <button type="button" class="secondaire" data-outil="plus" aria-label="Une série de plus">+</button>
                </div>
                <button type="button" class="lien" data-outil="remplacer" aria-label="Remplacer ${exercice.nom}">Remplacer</button>
                <button type="button" class="lien" data-outil="supprimer" aria-label="Supprimer ${exercice.nom}">Supprimer</button>
              </div>` : ''}
          </li>`;
      }).join('')}
    </ul>`;
}

// Kilos, durée et calories d'une séance. « bilan » vient de calculerBilan.
export function dessinerBilan(bilan) {
  const heures = Math.floor(bilan.minutes / 60);
  const duree = heures ? `${heures} h ${String(bilan.minutes % 60).padStart(2, '0')}` : `${bilan.minutes} min`;
  const corps = bilan.repetitionsCorps
    ? `Les ${bilan.repetitionsCorps} répétitions au poids du corps ne comptent pas dans les kilos. ` : '';
  return `
    <dl class="bilan">
      <div><dt>soulevés</dt><dd>${bilan.kilos.toLocaleString('fr-FR')} kg</dd></div>
      <div><dt>de séance</dt><dd>${duree}</dd></div>
      <div><dt>brûlées</dt><dd>≈ ${bilan.kcal.toLocaleString('fr-FR')} kcal</dd></div>
    </dl>
    <p class="doux">${corps}Les calories sont une estimation, selon tes exercices, ton poids, ta taille et ton âge.</p>`;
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
