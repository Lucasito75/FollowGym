// Onglet « Historique » : séances terminées, détail, correction et suppression.

import { toutLire } from '../db.js';
import { EXERCICES, avecCharge } from '../exercices.js';
import { corrigerSeance, supprimerSeance } from '../seance.js';
import {
  confirmer, dessinerDecisions, echapper, formaterCharge, formaterDate, formaterJour
} from '../interface.js';
import { lireSerie } from './seance.js';

export async function afficherHistorique(contenu, { profil, programme, allerVers }) {
  const { seances, series } = await toutLire();
  const terminees = seances
    .filter((s) => s.statut === 'terminee')
    .sort((a, b) => b.debut.localeCompare(a.debut));

  const seriesDe = (seance) => {
    const ordre = seance.exercices.map((e) => e.exerciceId);
    return series
      .filter((s) => s.seanceId === seance.id)
      .sort((a, b) => ordre.indexOf(a.exerciceId) - ordre.indexOf(b.exerciceId) || a.numero - b.numero);
  };

  function dessinerListe(message = '') {
    contenu.innerHTML = `
      <h1 tabindex="-1">Historique</h1>
      <p class="succes" role="status">${message}</p>
      ${terminees.length === 0 ? `
        <section class="carte">
          <h2>Aucune séance terminée</h2>
          <p class="doux">Chaque séance terminée apparaîtra ici avec sa date et ses charges.</p>
        </section>` : `
        <ul class="liste-seances">
          ${terminees.map((s, i) => {
            const nombre = seriesDe(s).length;
            return `
              <li><button type="button" class="ligne-seance" data-ouvrir="${i}">
                <span><strong>${nomComplet(s)}</strong>
                <span class="detail doux">${formaterDate(s.debut)} · ${nombre} série${nombre > 1 ? 's' : ''}</span></span>
                <span aria-hidden="true" class="doux">›</span>
              </button></li>`;
          }).join('')}
        </ul>`}
    `;
    for (const bouton of contenu.querySelectorAll('[data-ouvrir]')) {
      bouton.addEventListener('click', () => dessinerDetail(terminees[bouton.dataset.ouvrir]));
    }
  }

  function montrer(html) {
    contenu.innerHTML = html;
    window.scrollTo(0, 0);
    contenu.querySelector('h1').focus({ preventScroll: true });
    contenu.querySelector('#retour').addEventListener('click', () => dessinerListe());
  }

  function dessinerDetail(seance, message = '') {
    const minutes = Math.max(1, Math.round((new Date(seance.fin) - new Date(seance.debut)) / 60000));
    montrer(`
      <button type="button" class="lien gauche" id="retour">‹ Toutes les séances</button>
      <p class="date">${formaterJour(new Date(seance.debut))} · ${minutes} min</p>
      <h1 tabindex="-1">${nomComplet(seance)}</h1>
      <p class="succes" role="status">${message}</p>
      <section class="carte">
        <h2>Séries réalisées</h2>
        <ul class="exercices">${dessinerSeries(seance, seriesDe(seance))}</ul>
      </section>
      <section class="carte">
        <h2>Décisions pour la suite</h2>
        ${dessinerDecisions(seance.decisions)}
      </section>
      <p id="erreur-generale" class="erreur" role="alert"></p>
      <div class="pile">
        <button type="button" class="secondaire" id="corriger">Corriger cette séance</button>
        <button type="button" class="secondaire" id="supprimer">Supprimer cette séance</button>
      </div>
    `);
    contenu.querySelector('#corriger').addEventListener('click', () => dessinerCorrection(seance));
    contenu.querySelector('#supprimer').addEventListener('click', () => supprimer(seance));
  }

  function dessinerCorrection(seance) {
    const lignes = seriesDe(seance);
    montrer(`
      <button type="button" class="lien gauche" id="retour">‹ Toutes les séances</button>
      <p class="date">${formaterDate(seance.debut)}</p>
      <h1 tabindex="-1">Corriger la séance</h1>
      <form novalidate>
        ${seance.exercices.map(({ exerciceId }) => {
          const exercice = EXERCICES.get(exerciceId);
          const faites = lignes.filter((s) => s.exerciceId === exerciceId);
          if (faites.length === 0) return '';
          return `
            <fieldset class="carte essai">
              <legend>${exercice.nom}</legend>
              ${faites.map((s) => dessinerChamps(s, exercice, lignes.indexOf(s))).join('')}
            </fieldset>`;
        }).join('')}
        <p id="erreur-generale" class="erreur" role="alert"></p>
        <div class="actions">
          <button type="button" class="secondaire" id="annuler">Annuler</button>
          <button type="submit">Enregistrer</button>
        </div>
      </form>
    `);
    contenu.querySelector('#annuler').addEventListener('click', () => dessinerDetail(seance));
    contenu.querySelector('form').addEventListener('submit', (evenement) => {
      evenement.preventDefault();
      corriger(seance, lignes);
    });
  }

  async function corriger(seance, lignes) {
    let premierFaux = null;
    const corrigees = lignes.map((ligne, i) => {
      const lue = lireSerie(EXERCICES.get(ligne.exerciceId),
        contenu.querySelector(`#charge-${i}`)?.value, contenu.querySelector(`#repetitions-${i}`).value);
      contenu.querySelector(`#erreur-${i}`).textContent = lue.erreur ?? '';
      if (lue.erreur) premierFaux ??= contenu.querySelector(`#${lue.champ}-${i}`);
      return { ...ligne, chargeRealisee: lue.charge, repetitionsRealisees: lue.repetitions };
    });
    if (premierFaux) {
      premierFaux.focus();
      return;
    }

    try {
      const complet = await corrigerSeance({ seance, series: corrigees, profil, programme });
      const frais = await toutLire();
      series.splice(0, series.length, ...frais.series);
      const aJour = frais.seances.find((s) => s.id === seance.id);
      terminees[terminees.indexOf(seance)] = aJour;
      programme = frais.programme[0];
      dessinerDetail(aJour, complet
        ? 'Séance corrigée. Tes prochaines charges sont recalculées.'
        : 'Séance corrigée. Les charges décidées depuis par une autre séance ou un nouveau RM n\'ont pas changé.');
    } catch (erreur) {
      signaler(erreur, 'La correction n\'a pas pu être enregistrée. Ta saisie est toujours affichée : réessaie.');
    }
  }

  async function supprimer(seance) {
    const accord = await confirmer({
      titre: 'Supprimer cette séance ?',
      texte: 'Ses séries seront effacées définitivement. Si c\'est la dernière à avoir changé une charge, l\'ancienne charge revient.',
      action: 'Supprimer'
    });
    if (!accord) return;
    try {
      await supprimerSeance({ seance, programme });
      allerVers('historique');
    } catch (erreur) {
      signaler(erreur, 'La séance n\'a pas pu être supprimée. Rien n\'a changé : réessaie.');
    }
  }

  function signaler(erreur, texte) {
    console.error(erreur);
    contenu.querySelector('#erreur-generale').textContent = texte;
  }

  dessinerListe();
}

function nomComplet(seance) {
  return echapper(seance.nom) + (seance.lieu === 'maison' ? ' à la maison' : '');
}

function dessinerSeries(seance, faites) {
  return seance.exercices.map(({ exerciceId }) => {
    const exercice = EXERCICES.get(exerciceId);
    const texte = faites.filter((s) => s.exerciceId === exerciceId).map((s) => (avecCharge(exercice)
      ? `${formaterCharge(s.chargeRealisee)} × ${s.repetitionsRealisees}`
      : `${s.repetitionsRealisees} rép.`)).join(', ');
    return texte && `<li><strong>${exercice.nom}</strong><span class="detail">${texte}</span></li>`;
  }).join('');
}

function dessinerChamps(serie, exercice, i) {
  const champ = (nom, libelle, valeur, clavier) => `
    <div class="champ">
      <label for="${nom}-${i}">${libelle}</label>
      <input id="${nom}-${i}" type="text" inputmode="${clavier}" autocomplete="off" maxlength="6"
        value="${String(valeur).replace('.', ',')}" aria-describedby="erreur-${i}">
    </div>`;
  const unite = exercice.materiel === 'halteres' ? 'kg par haltère' : 'kg';
  return `
    <div class="correction">
      <div class="duo">
        ${avecCharge(exercice) ? champ('charge', `Série ${serie.numero}, ${unite}`, serie.chargeRealisee, 'decimal') : ''}
        ${champ('repetitions', `Série ${serie.numero}, répétitions`, serie.repetitionsRealisees, 'numeric')}
      </div>
      <p class="erreur" id="erreur-${i}"></p>
    </div>`;
}
