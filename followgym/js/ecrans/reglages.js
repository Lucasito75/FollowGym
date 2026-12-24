// Onglet « Réglages » : profil, sauvegarde, effacement et état de l'app.

import { ecrireReglage, lireReglage, toutEffacer, toutLire, toutRemplacer } from '../db.js';
import { libelle, libelleJours } from '../profil.js';
import { creerCsv, creerSauvegarde, enregistrerFichier, verifierSauvegarde } from '../sauvegarde.js';
import { demanderNotifications, etatNotifications, garderAlerte, lireAlerte } from '../notification.js';
import { essayerSon } from '../son.js';
import { confirmer, dateLocale, echapper, formaterDate, formaterRepos } from '../interface.js';

const CHOIX_REPOS = [30, 45, 60, 75, 90, 120, 150, 180, 240, 300];

// Demande au service worker quelle version il a enregistrée.
function lireVersionHorsLigne() {
  return new Promise((resoudre) => {
    const actif = 'serviceWorker' in navigator && navigator.serviceWorker.controller;
    if (!actif) {
      resoudre(null);
      return;
    }
    const canal = new MessageChannel();
    const delai = setTimeout(() => resoudre(null), 2000);
    canal.port1.onmessage = (evenement) => {
      clearTimeout(delai);
      resoudre(evenement.data);
    };
    actif.postMessage('VERSION', [canal.port2]);
  });
}

function ligne(nom, valeur, id = '') {
  return `<div><dt>${nom}</dt><dd ${id ? `id="${id}"` : ''}>${echapper(valeur)}</dd></div>`;
}

function texteDernierExport(date) {
  return date ? `Dernière sauvegarde : ${formaterDate(date)}.` : 'Aucune sauvegarde pour le moment.';
}

// « recharger » redessine l'app après un import ou un effacement.
export async function afficherReglages(contenu, { profil, recharger }) {
  const repos = (await lireReglage('repos')) || {};
  const dernierExport = await lireReglage('dernierExport');
  const alerte = (await lireAlerte()) ?? { actif: false, verrouille: false };

  contenu.innerHTML = `
    <h1>Réglages</h1>
    <section class="carte">
      <h2>Mon profil</h2>
      <dl class="infos">
        ${ligne('Âge', `${profil.age} ans`)}
        ${ligne('Poids', `${profil.poids.toLocaleString('fr-FR')} kg`)}
        ${ligne('Taille', `${profil.taille} cm`)}
        ${ligne('Lieu', libelle('lieu', profil.lieu))}
        ${ligne('Niveau', libelle('niveau', profil.niveau))}
        ${ligne('Objectif', libelle('objectif', profil.objectif))}
        ${ligne('Jours', libelleJours(profil))}
        ${ligne('Durée', libelle('duree', profil.duree))}
        ${ligne('Programme', libelle('typeProgramme', profil.typeProgramme))}
      </dl>
      <a class="bouton secondaire" href="#profil">Modifier mon profil</a>
    </section>
    <section class="carte">
      <h2>Minuteur de repos</h2>
      <label class="ligne-reglage">Repos entre les séries
        <select id="repos-defaut">
          <option value="">Conseillé par l'app</option>
          ${[...new Set([...CHOIX_REPOS, ...(repos.defaut ? [repos.defaut] : [])])].sort((a, b) => a - b).map((s) => `
            <option value="${s}" ${s === repos.defaut ? 'selected' : ''}>${formaterRepos(s)}</option>`).join('')}
        </select>
      </label>
      <p class="doux">Ce choix s'applique à tous les exercices. Tu peux ensuite l'ajuster exercice par exercice pendant la séance.</p>
      <button type="button" class="secondaire" id="ecouter">Écouter le son de fin de repos</button>
      <p class="doux">Sur iPhone, garde le mode silencieux désactivé pour l'entendre.</p>
      <label class="case"><input type="checkbox" id="alerte-actif" ${alerte.actif && etatNotifications() === 'autorise' ? 'checked' : ''}>
        <span>Notification à la fin du repos</span></label>
      <label class="case"><input type="checkbox" id="alerte-verrouille" ${alerte.verrouille ? 'checked' : ''}>
        <span>Continuer quand l'écran est verrouillé (à l'essai)
          <span class="detail doux">Coupe ta musique pendant chaque repos : l'iPhone ne laisse l'app active que si elle joue un son.</span></span></label>
      <p id="message-repos" role="status"></p>
    </section>
    <section class="carte">
      <h2>Mes données</h2>
      <p class="doux" id="dernier-export">${texteDernierExport(dernierExport)}</p>
      <div class="pile">
        <button type="button" id="export-json">Sauvegarder mes données (JSON)</button>
        <button type="button" class="secondaire" id="export-csv">Exporter mes séries (CSV)</button>
        <label class="bouton secondaire">Importer une sauvegarde
          <input type="file" id="fichier" accept=".json,application/json">
        </label>
        <button type="button" class="secondaire" id="effacer">Effacer toutes mes données</button>
      </div>
      <p id="message" role="status"></p>
    </section>
    <section class="carte">
      <h2>État de l'app</h2>
      <dl class="infos">
        ${ligne('Mode hors ligne', 'Vérification…', 'etat-hors-ligne')}
        ${ligne('Stockage protégé', 'Vérification…', 'etat-stockage')}
        ${ligne('Version', 'Vérification…', 'etat-version')}
      </dl>
    </section>
    <section class="carte">
      <details>
        <summary>Installer sur iPhone</summary>
        <ol>
          <li>Ouvre cette page dans Safari.</li>
          <li>Touche le bouton Partager.</li>
          <li>Choisis « Sur l'écran d'accueil », puis « Ajouter ».</li>
        </ol>
      </details>
    </section>
  `;

  const message = contenu.querySelector('#message');
  function annoncer(texte, estErreur = false) {
    message.className = estErreur ? 'erreur' : 'succes';
    message.textContent = texte;
  }

  // Chaque bouton passe par ici : une erreur affiche toujours un message.
  function relier(id, evenement, action) {
    contenu.querySelector(id).addEventListener(evenement, async (e) => {
      annoncer('');
      try {
        await action(e);
      } catch (erreur) {
        annoncer(erreur.message || 'Une erreur est survenue. Tes données n\'ont pas changé.', true);
      }
    });
  }

  const caseActif = contenu.querySelector('#alerte-actif');
  const caseVerrouille = contenu.querySelector('#alerte-verrouille');
  async function changerAlerte() {
    const zone = contenu.querySelector('#message-repos');
    zone.className = 'erreur';
    zone.textContent = '';
    try {
      if (caseActif.checked && !await demanderNotifications()) {
        caseActif.checked = false;
        zone.textContent = etatNotifications() === 'absent'
          ? 'Les notifications demandent iOS 16.4 ou plus, et FollowGym ouvert depuis l\'écran d\'accueil.'
          : 'Les notifications sont refusées. Autorise FollowGym dans les réglages de l\'iPhone, rubrique Notifications.';
      }
      await garderAlerte({ actif: caseActif.checked, verrouille: caseVerrouille.checked });
    } catch (erreur) {
      console.error(erreur);
      zone.textContent = 'Ce choix n\'a pas pu être enregistré. Réessaie.';
    }
  }
  caseActif.addEventListener('change', changerAlerte);
  caseVerrouille.addEventListener('change', changerAlerte);

  contenu.querySelector('#ecouter').addEventListener('click', async () => {
    const zone = contenu.querySelector('#message-repos');
    const resultat = await essayerSon().catch(() => 'rien');
    zone.className = resultat === 'voix' ? 'succes' : 'erreur';
    zone.textContent = resultat === 'voix' ? '' : 'Le son n\'a pas pu être lu sur cet appareil.';
  });

  contenu.querySelector('#repos-defaut').addEventListener('change', async (evenement) => {
    const zone = contenu.querySelector('#message-repos');
    try {
      await ecrireReglage('repos', { defaut: Number(evenement.target.value) || null, exercices: {} });
      zone.className = 'succes';
      zone.textContent = 'Enregistré pour tes prochaines séances.';
    } catch (erreur) {
      console.error(erreur);
      zone.className = 'erreur';
      zone.textContent = 'Le repos n\'a pas pu être enregistré. Réessaie.';
    }
  });

  relier('#export-json', 'click', async () => {
    const maintenant = new Date();
    const texte = creerSauvegarde(await toutLire(), maintenant);
    const nom = `followgym-${dateLocale(maintenant)}.json`;
    if (!await enregistrerFichier(nom, texte, 'application/json')) {
      annoncer('Sauvegarde annulée.');
      return;
    }
    await ecrireReglage('dernierExport', maintenant.toISOString());
    contenu.querySelector('#dernier-export').textContent = texteDernierExport(maintenant);
    annoncer(`Fichier ${nom} créé. Garde-le dans un endroit sûr.`);
  });

  relier('#export-csv', 'click', async () => {
    const donnees = await toutLire();
    if (donnees.series.length === 0) {
      annoncer('Aucune série à exporter pour le moment.');
      return;
    }
    const nom = `followgym-series-${dateLocale(new Date())}.csv`;
    const cree = await enregistrerFichier(nom, creerCsv(donnees), 'text/csv');
    annoncer(cree ? `Fichier ${nom} créé.` : 'Export annulé.');
  });

  relier('#fichier', 'change', async (evenement) => {
    const champ = evenement.target;
    const fichier = champ.files[0];
    if (!fichier) return;
    try {
      const donnees = verifierSauvegarde(await fichier.text());
      const accord = await confirmer({
        titre: 'Remplacer tes données ?',
        texte: `La sauvegarde du ${formaterDate(donnees.reglages.at(-1).valeur)} remplacera tout ce qui est dans l'app.`,
        action: 'Remplacer'
      });
      if (!accord) return;
      await toutRemplacer(donnees);
      recharger();
    } finally {
      champ.value = '';
    }
  });

  relier('#effacer', 'click', async () => {
    const accord = await confirmer({
      titre: 'Effacer toutes tes données ?',
      texte: 'Ton profil et toutes tes séances seront supprimés de cet appareil. Sans sauvegarde JSON, tu ne pourras pas les retrouver.',
      action: 'Tout effacer'
    });
    if (!accord) return;
    await toutEffacer();
    recharger();
  });

  const [numero, protege] = await Promise.all([
    lireVersionHorsLigne(),
    navigator.storage?.persisted ? navigator.storage.persisted().catch(() => false) : false
  ]);
  contenu.querySelector('#etat-hors-ligne').textContent =
    numero ? 'Prêt' : 'Pas encore prêt : ferme et rouvre l\'app avec Internet';
  contenu.querySelector('#etat-stockage').textContent = protege ? 'Oui' : 'Non garanti';
  contenu.querySelector('#etat-version').textContent = numero || 'Inconnue';
}
