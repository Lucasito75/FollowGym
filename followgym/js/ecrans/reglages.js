// Onglet « Réglages » : profil, sauvegarde, effacement et état de l'app.

import { ecrireReglage, lireReglage, toutEffacer, toutLire, toutRemplacer } from '../db.js';
import { libelle, libelleJours } from '../profil.js';
import { creerCsv, creerSauvegarde, enregistrerFichier, verifierSauvegarde } from '../sauvegarde.js';
import { confirmer, dateLocale, echapper, formaterDate } from '../interface.js';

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
  const dernierExport = await lireReglage('dernierExport');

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
      <h2>Mes données</h2>
      <p class="doux">Tes données sont uniquement sur cet appareil. Exporte-les régulièrement pour ne pas les perdre.</p>
      <p id="dernier-export">${texteDernierExport(dernierExport)}</p>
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
