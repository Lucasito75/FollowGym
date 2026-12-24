// Point de départ de l'app : affiche les écrans et active le mode hors ligne.

import { lire } from './db.js';
import { assurerProgramme } from './programme.js';
import { afficherDemarrage } from './ecrans/demarrage.js';
import { afficherAujourdhui } from './ecrans/aujourdhui.js';
import { afficherProgramme } from './ecrans/programme.js';
import { afficherHistorique } from './ecrans/historique.js';
import { afficherReglages } from './ecrans/reglages.js';
import { afficherRM } from './ecrans/rm.js';
import { afficherCalendrier } from './ecrans/calendrier.js';
import { afficherLibre } from './ecrans/libre.js';
import { afficherSeance } from './ecrans/seance.js';

// À chaque nom correspond la fonction qui dessine l'écran.
const ECRANS = {
  aujourdhui: afficherAujourdhui,
  programme: afficherProgramme,
  historique: afficherHistorique,
  reglages: afficherReglages,
  rm: afficherRM,
  seance: afficherSeance,
  libre: afficherLibre,
  calendrier: afficherCalendrier
};

const contenu = document.getElementById('contenu');
const barreOnglets = document.querySelector('.onglets');
let affichage = 0; // numéro du dernier affichage demandé
let options = {};  // précisions données à l'écran suivant, par exemple la séance à ouvrir

// Le nom de l'écran est lu dans l'adresse, par exemple « #programme ».
function ecranDemande() {
  const nom = location.hash.slice(1);
  return Object.hasOwn(ECRANS, nom) ? nom : 'aujourdhui';
}

// « surPlace » redessine l'écran après un changement, sans bouger la page.
async function afficherEcran({ lireTitre = false, surPlace = false } = {}) {
  const numero = ++affichage;
  const precisions = options;
  options = {};
  const page = document.createElement('div');

  try {
    const profil = await lire('profil', 'moi');
    if (numero !== affichage) return; // un autre écran a été demandé entre-temps

    const nom = ecranDemande();
    const formulaire = !profil;
    barreOnglets.hidden = formulaire || nom === 'seance';
    for (const lien of document.querySelectorAll('[data-onglet]')) {
      const actif = { rm: 'programme', calendrier: 'programme', libre: 'aujourdhui' }[nom] ?? nom; // écran d'origine
      if (lien.dataset.onglet === actif) lien.setAttribute('aria-current', 'page');
      else lien.removeAttribute('aria-current');
    }
    if (!surPlace) {
      contenu.replaceChildren(page);
      window.scrollTo(0, 0);
    }

    if (formulaire) {
      await afficherDemarrage(page, {
        // « nouveau » est le profil enregistré, ou rien après un import.
        terminer: (nouveau) => allerVers(nouveau?.lieu === 'salle' ? 'rm' : 'aujourdhui')
      });
    } else {
      const programme = await assurerProgramme(profil);
      await ECRANS[nom](page, {
        profil,
        programme,
        ...precisions,
        allerVers,
        rafraichir: () => afficherEcran({ surPlace: true }),
        recharger: () => allerVers('aujourdhui')
      });
      if (surPlace && numero === affichage) {
        const defilement = window.scrollY;
        contenu.replaceChildren(page);
        window.scrollTo(0, defilement);
      }
    }
  } catch (erreur) {
    console.error(erreur);
    if (numero === affichage) afficherErreur();
    return;
  }

  // VoiceOver lit le titre du nouvel écran.
  const titre = page.querySelector('h1');
  if (lireTitre && titre && numero === affichage) {
    titre.tabIndex = -1;
    titre.focus({ preventScroll: true });
  }
}

function allerVers(nom, precisions = {}) {
  options = precisions;
  if (location.hash === `#${nom}`) afficherEcran({ lireTitre: true });
  else location.hash = nom; // déclenche « hashchange »
}

function afficherErreur() {
  contenu.innerHTML = `
    <h1>Données inaccessibles</h1>
    <section class="carte">
      <p>FollowGym n'arrive pas à lire les données de cet appareil. Rien n'a été effacé.</p>
      <p class="doux">Ferme l'app et rouvre-la. En navigation privée, l'enregistrement peut être bloqué.</p>
      <button type="button" id="reessayer">Réessayer</button>
    </section>
  `;
  contenu.querySelector('#reessayer').addEventListener('click', () => afficherEcran());
}

window.addEventListener('hashchange', () => {
  // Une fenêtre encore ouverte appartient à l'écran quitté : elle se ferme sans rien changer.
  for (const dialogue of document.querySelectorAll('dialog[open]')) dialogue.close();
  afficherEcran({ lireTitre: true });
});

// Au retour dans l'app, la date affichée peut avoir changé.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !barreOnglets.hidden && ecranDemande() === 'aujourdhui') afficherEcran();
});

// Certaines versions d'iOS zooment encore au double appui malgré « touch-action ».
document.addEventListener('dblclick', (evenement) => {
  if (!evenement.target.closest('input')) evenement.preventDefault();
}, { passive: false });

afficherEcran();

// ---------- Mode hors ligne et mises à jour ----------

const bandeau = document.getElementById('bandeau-maj');
let miseAJourDemandee = false;

async function activerModeHorsLigne() {
  if (!('serviceWorker' in navigator)) return;

  const enregistrement = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });

  // Le bandeau apparaît seulement s'il existe déjà une version en cours d'utilisation.
  const signaler = () => {
    if (enregistrement.waiting && navigator.serviceWorker.controller) bandeau.hidden = false;
  };
  signaler();
  enregistrement.addEventListener('updatefound', () => {
    const nouveau = enregistrement.installing;
    if (nouveau) nouveau.addEventListener('statechange', signaler);
  });

  document.getElementById('bouton-maj').addEventListener('click', () => {
    if (!enregistrement.waiting) return;
    miseAJourDemandee = true;
    enregistrement.waiting.postMessage('ACTIVER');
  });

  // Une app installée peut rester ouverte longtemps : on revérifie à chaque retour.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) enregistrement.update().catch(() => {});
  });
}

if ('serviceWorker' in navigator) {
  // La page se recharge uniquement si l'utilisateur a appuyé sur « Mettre à jour ».
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (miseAJourDemandee) location.reload();
    else if (!barreOnglets.hidden && ecranDemande() === 'reglages') afficherEcran(); // rafraîchit l'état affiché
  });
}

activerModeHorsLigne().catch((erreur) => {
  // L'app reste utilisable en ligne. L'écran Réglages indique l'état du mode hors ligne.
  console.error('Mode hors ligne indisponible :', erreur);
});
