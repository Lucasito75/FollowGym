// Écran « Mes RM » : une tuile par exercice, à renseigner une par une.

import { ecrire, supprimer, toutLire } from '../db.js';
import { MATERIELS, imageDe } from '../exercices.js';
import { lireNombre } from '../profil.js';
import { MAX_REPETITIONS_RM, chargeDepart, estimerRM } from '../calculs.js';
import { exercicesACharger } from '../programme.js';
import { bref, formaterCharge } from '../interface.js';

const CHARGE_MAX = 500;

// Contrôle une ligne. Renvoie { vide }, { erreur, champ } ou { charge, repetitions, rm }.
export function lireEssai(saisieCharge, saisieRepetitions) {
  const texteCharge = saisieCharge.trim();
  const texteRepetitions = saisieRepetitions.trim();
  if (!texteCharge && !texteRepetitions) return { vide: true };

  const charge = lireNombre(texteCharge);
  if (charge === null || charge <= 0 || charge > CHARGE_MAX) {
    return { champ: 'charge', erreur: `Entre une charge entre 1 et ${CHARGE_MAX} kg.` };
  }
  const repetitions = lireNombre(texteRepetitions);
  const rm = repetitions === null ? null : estimerRM(charge, repetitions);
  if (rm === null) {
    return {
      champ: 'repetitions',
      erreur: `Entre 1 à ${MAX_REPETITIONS_RM} répétitions. Au-delà, l'estimation n'est plus fiable : prends une charge plus lourde.`
    };
  }
  return { charge, repetitions, rm };
}

export async function afficherRM(contenu, { profil, programme, rafraichir }) {
  const exercices = exercicesACharger(programme);
  if (exercices.length === 0) {
    contenu.innerHTML = `
      <a class="retour" href="#programme">‹ Programme</a>
      <h1>Mes RM</h1>
      <section class="carte">
        <h2>Pas besoin de RM à la maison</h2>
        <p class="doux">Ton programme n'utilise que le poids du corps.</p>
      </section>`;
    return;
  }

  const connus = new Map((await toutLire()).progression.map((ligne) => [ligne.exerciceId, ligne]));
  const faits = exercices.filter((e) => connus.has(e.id)).length;
  const groupe = (titre, liste) => (liste.length ? `
    <h2>${titre}</h2>
    <div class="grille-tuiles deux">${liste.map((e) => dessinerTuile(e, connus.get(e.id))).join('')}</div>` : '');

  contenu.innerHTML = `
    <a class="retour" href="#programme">‹ Programme</a>
    <h1>Mes RM</h1>
    <progress class="avancee" value="${faits}" max="${exercices.length}" aria-label="${faits} exercices renseignés sur ${exercices.length}"></progress>
    <p>Touche un exercice et entre une charge déjà soulevée. FollowGym estime ton maximum.</p>
    <p class="doux">C'est facultatif : sinon, la première séance trouvera ta charge. Ne tente pas de record juste pour remplir cette page.</p>
    ${groupe('Exercices principaux', exercices.filter((e) => e.principal))}
    ${groupe('Autres exercices', exercices.filter((e) => !e.principal))}
    <a class="bouton large" href="#programme">Voir mon programme</a>
  `;

  for (const tuile of contenu.querySelectorAll('[data-rm]')) {
    tuile.addEventListener('click', async () => {
      const exercice = exercices.find((e) => e.id === tuile.dataset.rm);
      if (!await reglerRM(exercice, connus.get(exercice.id), profil)) return;
      await rafraichir();
      document.querySelector(`[data-rm="${exercice.id}"]`)?.focus({ preventScroll: true });
      bref(`${exercice.nom} : c'est enregistré`);
    });
  }
}

function dessinerTuile({ id, nom, materiel }, connu) {
  return `
    <button type="button" class="tuile tuile-image ${connu ? 'remplie' : ''}" data-rm="${id}">
      <img src="${imageDe(id)}" alt="" width="960" height="480" loading="lazy" decoding="async">
      <strong>${nom}</strong>
      <span class="tuile-nom">${MATERIELS[materiel].libelle}</span>
      <span class="badge">${connu ? `RM ${formaterCharge(Math.round(connu.rm))}` : 'À renseigner'}</span>
    </button>`;
}

// Fenêtre d'un seul exercice. Renvoie true si quelque chose a été enregistré.
function reglerRM(exercice, connu, profil) {
  const { id, nom, materiel } = exercice;
  const valeur = (nombre) => (nombre === undefined ? '' : String(nombre).replace('.', ','));

  return new Promise((resoudre) => {
    const dialogue = document.createElement('dialog');
    dialogue.setAttribute('aria-labelledby', 'rm-titre');
    dialogue.innerHTML = `
      <form novalidate>
        <h2 id="rm-titre">${nom} <span class="doux">· ${MATERIELS[materiel].libelle}</span></h2>
        <div class="duo">
          <div class="champ">
            <label for="charge">${materiel === 'halteres' ? 'Kg par haltère' : 'Charge (kg)'}</label>
            <input id="charge" type="text" inputmode="decimal" autocomplete="off" maxlength="6"
              value="${valeur(connu?.essaiCharge)}" aria-describedby="erreur-rm resultat-rm">
          </div>
          <div class="champ">
            <label for="repetitions">Répétitions</label>
            <input id="repetitions" type="text" inputmode="numeric" autocomplete="off" maxlength="3"
              value="${valeur(connu?.essaiRepetitions)}" aria-describedby="erreur-rm resultat-rm">
          </div>
        </div>
        <p class="erreur" id="erreur-rm" role="alert"></p>
        <p class="resultat" id="resultat-rm" role="status"></p>
        <div class="actions">
          <button type="button" class="secondaire" id="annuler-rm">Annuler</button>
          <button type="submit">Enregistrer</button>
        </div>
        ${connu ? '<button type="button" class="lien" id="oublier-rm">Oublier cette charge</button>' : ''}
      </form>`;
    const champ = (nomChamp) => dialogue.querySelector(`#${nomChamp}`);

    // Affiche l'estimation pendant la saisie, sans signaler d'erreur trop tôt.
    function afficherResultat(montrerErreur) {
      const essai = lireEssai(champ('charge').value, champ('repetitions').value);
      const erreur = montrerErreur && essai.erreur ? essai.erreur : '';
      for (const nomChamp of ['charge', 'repetitions']) {
        champ(nomChamp).setAttribute('aria-invalid', String(Boolean(erreur) && essai.champ === nomChamp));
      }
      champ('erreur-rm').textContent = erreur;
      champ('resultat-rm').textContent = essai.rm
        ? `RM estimé : ${formaterCharge(Math.round(essai.rm))}. Charge de départ : ${formaterCharge(chargeDepart(essai.rm, profil.objectif, exercice))}.`
        : '';
      return essai;
    }

    async function enregistrer(action) {
      try {
        await action();
        dialogue.close('oui');
      } catch (erreur) {
        console.error(erreur);
        champ('erreur-rm').textContent = 'L\'enregistrement a échoué. Ta saisie est toujours affichée : réessaie.';
      }
    }

    dialogue.addEventListener('input', () => afficherResultat(false));
    dialogue.querySelector('form').addEventListener('submit', (evenement) => {
      evenement.preventDefault();
      const essai = afficherResultat(true);
      if (essai.erreur) {
        champ(essai.champ).focus();
        return;
      }
      // Rien de nouveau : on ne perd pas la progression en cours.
      if (essai.vide || (connu?.essaiCharge === essai.charge && connu.essaiRepetitions === essai.repetitions)) {
        dialogue.close();
        return;
      }
      enregistrer(() => ecrire('progression', {
        exerciceId: id,
        essaiCharge: essai.charge,
        essaiRepetitions: essai.repetitions,
        rm: Math.round(essai.rm * 10) / 10,
        charge: chargeDepart(essai.rm, profil.objectif, exercice),
        reussites: 0,
        echecs: 0
      }));
    });
    champ('annuler-rm').addEventListener('click', () => dialogue.close());
    champ('oublier-rm')?.addEventListener('click', () => enregistrer(() => supprimer('progression', id)));
    dialogue.addEventListener('close', () => {
      dialogue.remove();
      resoudre(dialogue.returnValue === 'oui');
    });
    document.body.append(dialogue);
    dialogue.showModal();
    afficherResultat(false);
  });
}
