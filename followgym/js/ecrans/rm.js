// Écran « Mes RM » : une charge et des répétitions réussies pour chaque exercice.

import { ecrirePlusieurs, toutLire } from '../db.js';
import { MATERIELS } from '../exercices.js';
import { lireNombre } from '../profil.js';
import { MAX_REPETITIONS_RM, chargeDepart, estimerRM } from '../calculs.js';
import { exercicesACharger } from '../programme.js';
import { formaterCharge } from '../interface.js';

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

export async function afficherRM(contenu, { profil, programme, allerVers }) {
  const exercices = exercicesACharger(programme);
  if (exercices.length === 0) {
    contenu.innerHTML = `
      <h1>Mes RM</h1>
      <section class="carte">
        <h2>Pas besoin de RM à la maison</h2>
        <p class="doux">Ton programme n'utilise que le poids du corps.</p>
        <a class="bouton" href="#programme">Voir mon programme</a>
      </section>`;
    return;
  }

  const connus = new Map((await toutLire()).progression.map((ligne) => [ligne.exerciceId, ligne]));
  const principaux = exercices.filter((e) => e.principal);
  const autres = exercices.filter((e) => !e.principal);

  contenu.innerHTML = `
    <h1>Mes RM</h1>
    <p>Pour chaque exercice, entre une charge que tu as déjà soulevée et le nombre de répétitions réussies. FollowGym estime ton RM, la charge maximale pour une seule répétition.</p>
    <p class="doux">Laisse vide ce que tu ne connais pas : la première séance servira à trouver ta charge. Ne tente pas de record juste pour remplir cette page.</p>
    <form novalidate>
      ${principaux.map((e) => dessinerExercice(e, connus.get(e.id))).join('')}
      ${autres.length === 0 ? '' : `
        <details ${autres.some((e) => connus.has(e.id)) ? 'open' : ''}>
          <summary>Autres exercices (facultatif)</summary>
          ${autres.map((e) => dessinerExercice(e, connus.get(e.id))).join('')}
        </details>`}
      <p id="erreur-generale" class="erreur" role="alert"></p>
      <div class="actions">
        <button type="button" class="secondaire" id="passer">${connus.size ? 'Annuler' : 'Je ne sais pas'}</button>
        <button type="submit">Enregistrer</button>
      </div>
    </form>
  `;

  const formulaire = contenu.querySelector('form');
  const champ = (exercice, nom) => formulaire.elements[`${nom}-${exercice.id}`];
  const lireLigne = (e) => lireEssai(champ(e, 'charge').value, champ(e, 'repetitions').value);

  // Affiche l'estimation pendant la saisie, sans signaler d'erreur trop tôt.
  function afficherResultat(exercice, montrerErreur) {
    const essai = lireLigne(exercice);
    const erreur = montrerErreur && essai.erreur ? essai.erreur : '';
    for (const nom of ['charge', 'repetitions']) {
      champ(exercice, nom).setAttribute('aria-invalid', String(Boolean(erreur) && essai.champ === nom));
    }
    contenu.querySelector(`#erreur-${exercice.id}`).textContent = erreur;
    contenu.querySelector(`#resultat-${exercice.id}`).textContent = essai.rm
      ? `RM estimé : ${formaterCharge(Math.round(essai.rm))}. Charge de départ : ${formaterCharge(chargeDepart(essai.rm, profil.objectif, exercice))}.`
      : '';
    return essai;
  }

  for (const exercice of exercices) {
    for (const nom of ['charge', 'repetitions']) {
      champ(exercice, nom).addEventListener('input', () => afficherResultat(exercice, false));
    }
    afficherResultat(exercice, false);
  }

  contenu.querySelector('#passer').addEventListener('click', () => allerVers('programme'));

  formulaire.addEventListener('submit', async (evenement) => {
    evenement.preventDefault();
    const essais = exercices.map((exercice) => ({ exercice, essai: afficherResultat(exercice, true) }));
    const faux = essais.find(({ essai }) => essai.erreur);
    if (faux) {
      const premier = champ(faux.exercice, faux.essai.champ);
      premier.closest('details')?.setAttribute('open', '');
      premier.focus();
      return;
    }

    const ecritures = [];
    for (const { exercice, essai } of essais) {
      const ancien = connus.get(exercice.id);
      if (essai.vide) {
        if (ancien) ecritures.push({ table: 'progression', supprimer: exercice.id });
      } else if (!ancien || ancien.essaiCharge !== essai.charge || ancien.essaiRepetitions !== essai.repetitions) {
        // Une ligne inchangée est ignorée, pour ne pas perdre la progression en cours.
        ecritures.push({
          table: 'progression',
          ligne: {
            exerciceId: exercice.id,
            essaiCharge: essai.charge,
            essaiRepetitions: essai.repetitions,
            rm: Math.round(essai.rm * 10) / 10,
            charge: chargeDepart(essai.rm, profil.objectif, exercice),
            reussites: 0,
            echecs: 0
          }
        });
      }
    }

    try {
      if (ecritures.length) await ecrirePlusieurs(ecritures);
      allerVers('programme');
    } catch (erreur) {
      console.error(erreur);
      contenu.querySelector('#erreur-generale').textContent =
        'Tes RM n\'ont pas pu être enregistrés. Ta saisie est toujours affichée : réessaie.';
    }
  });
}

function dessinerExercice(exercice, connu) {
  const { id, nom, materiel } = exercice;
  const valeur = (nombre) => (nombre === undefined ? '' : String(nombre).replace('.', ','));
  return `
    <fieldset class="carte essai">
      <legend>${nom} <span class="doux">· ${MATERIELS[materiel].libelle}</span></legend>
      <div class="duo">
        <div class="champ">
          <label for="charge-${id}">${materiel === 'halteres' ? 'Kg par haltère' : 'Charge (kg)'}</label>
          <input id="charge-${id}" name="charge-${id}" type="text" inputmode="decimal" autocomplete="off"
            maxlength="6" value="${valeur(connu?.essaiCharge)}" aria-describedby="erreur-${id} resultat-${id}">
        </div>
        <div class="champ">
          <label for="repetitions-${id}">Répétitions</label>
          <input id="repetitions-${id}" name="repetitions-${id}" type="text" inputmode="numeric" autocomplete="off"
            maxlength="3" value="${valeur(connu?.essaiRepetitions)}" aria-describedby="erreur-${id} resultat-${id}">
        </div>
      </div>
      <p class="erreur" id="erreur-${id}"></p>
      <p class="resultat" id="resultat-${id}" role="status"></p>
    </fieldset>`;
}
