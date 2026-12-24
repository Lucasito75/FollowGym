// Onglet « Historique » : séances terminées, détail, correction et suppression.

import { teinteDe, totaux } from '../agenda.js';
import { ecrireReglage, lireReglage, toutLire } from '../db.js';
import { EXERCICES, GROUPES, MATERIELS, avecCharge, groupeDe } from '../exercices.js';
import { COULEURS, dessinerGraphique, pointsParExercice, trait } from '../graphique.js';
import { calculerBilan } from '../bilan.js';
import { corrigerSeance, supprimerSeance } from '../seance.js';
import {
  confirmer, dateLocale, dessinerBilan, dessinerDecisions, echapper, formaterCharge, formaterDate, formaterDuree, formaterJour
} from '../interface.js';
import { lireSerie } from './seance.js';

const FORMAT_MOIS = new Intl.DateTimeFormat('fr-FR', { month: 'short' });

export async function afficherHistorique(contenu, { profil, programme, allerVers, ouvrir }) {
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

  // Exercices affichés sur le graphique : Map(id → couleur). Chacun garde sa couleur.
  const affiches = new Map();
  function afficherExercice(id) {
    const libre = COULEURS.find((c) => ![...affiches.values()].includes(c));
    if (libre) affiches.set(id, libre);
  }

  // Exercices suivis d'un groupe de travail, du plus souvent fait au moins souvent.
  const suivisDuGroupe = (points, groupe) => [...points]
    .filter(([id]) => groupeDe(EXERCICES.get(id)) === groupe)
    .sort((a, b) => b[1].length - a[1].length)
    .map(([id]) => id);

  // Choix gardé : { groupe, exercices: { poussee: [ids], … } }.
  const memorise = await lireReglage('graphique');
  const choix = memorise?.exercices ? memorise : { groupe: null, exercices: {} };

  function choisirGroupe(groupe) {
    choix.groupe = groupe;
    affiches.clear();
    const suivis = suivisDuGroupe(pointsParExercice(terminees, series), groupe);
    const gardes = (choix.exercices[groupe] ?? []).filter((id) => suivis.includes(id));
    for (const id of gardes.length ? gardes : suivis) afficherExercice(id);
  }

  function garderChoix() {
    ecrireReglage('graphique', choix).catch(() => {});
  }

  // Au départ : le dernier groupe regardé, sinon celui de la dernière séance.
  {
    const points = pointsParExercice(terminees, series);
    const groupes = Object.keys(GROUPES).filter((g) => suivisDuGroupe(points, g).length);
    const recent = terminees.flatMap((s) => s.exercices)
      .find((e) => points.has(e.exerciceId) && groupeDe(EXERCICES.get(e.exerciceId)) !== 'abdos');
    choisirGroupe(groupes.includes(choix.groupe) ? choix.groupe
      : recent ? groupeDe(EXERCICES.get(recent.exerciceId)) : groupes[0] ?? 'poussee');
  }

  function dessinerEvolution() {
    const zone = contenu.querySelector('#evolution');
    const points = pointsParExercice(terminees, series);
    for (const id of affiches.keys()) if (!points.has(id)) affiches.delete(id);
    if (points.size === 0) return;
    const suivis = suivisDuGroupe(points, choix.groupe);
    const groupes = Object.keys(GROUPES).filter((g) => g !== 'abdos' || suivisDuGroupe(points, g).length);
    const lignes = [...affiches].map(([id, couleur]) => ({ id, couleur, points: points.get(id) }));
    const ouvert = zone.querySelector('#choix-exercices')?.open;
    const nomLong = (id) => {
      const e = EXERCICES.get(id);
      return `${e.nom} <span class="doux">· ${MATERIELS[e.materiel].libelle}</span>`;
    };

    zone.innerHTML = `
      <h2>Évolution des charges <span class="doux">(kg)</span></h2>
      <div class="segments" role="group" aria-label="Groupe de travail">
        ${groupes.map((g) => `
          <button type="button" data-groupe="${g}" aria-pressed="${g === choix.groupe}">${GROUPES[g]}</button>`).join('')}
      </div>
      <ul class="legende">
        ${lignes.map((l) => {
          const ecart = Math.round((l.points.at(-1).charge - l.points[0].charge) * 100) / 100;
          return `<li>${trait(l.couleur)}<span>${nomLong(l.id)}</span>
            <strong>${formaterCharge(l.points.at(-1).charge)}</strong>
            <span class="doux">${ecart > 0 ? '+' : ''}${ecart ? formaterCharge(ecart) : 'stable'}</span></li>`;
        }).join('')}
      </ul>
      <div id="graphique">${lignes.length ? '' : `<p class="doux">${suivis.length
        ? 'Choisis au moins un exercice.'
        : `Aucun exercice ${GROUPES[choix.groupe]} avec charge pour le moment.`}</p>`}</div>
      ${suivis.length ? `      <details id="choix-exercices" ${ouvert ? 'open' : ''}>
        <summary>Choisir les exercices</summary>
        <p class="doux">${COULEURS.length} au maximum.</p>
        ${suivis.map((id) => `
          <label class="case"><input type="checkbox" value="${id}" ${affiches.has(id) ? 'checked' : ''}
            ${!affiches.has(id) && affiches.size === COULEURS.length ? 'disabled' : ''}> <span>${nomLong(id)}</span></label>`).join('')}
      </details>` : ''}
      ${lignes.length ? `
        <details>
          <summary>Voir les valeurs</summary>
          ${lignes.map((l) => `
            <table>
              <caption>${nomLong(l.id)}</caption>
              <tr><th scope="col">Date</th><th scope="col">Charge maximale</th></tr>
              ${l.points.map((p) => `<tr><td>${formaterDate(`${p.date}T12:00:00`)}</td><td>${formaterCharge(p.charge)}</td></tr>`).join('')}
            </table>`).join('')}
        </details>` : ''}
    `;
    if (lignes.length) dessinerGraphique(zone.querySelector('#graphique'), lignes);
    for (const bouton of zone.querySelectorAll('[data-groupe]')) {
      bouton.addEventListener('click', () => {
        choisirGroupe(bouton.dataset.groupe);
        garderChoix();
        dessinerEvolution();
        contenu.querySelector(`[data-groupe="${choix.groupe}"]`).focus({ preventScroll: true });
      });
    }
    zone.querySelector('#choix-exercices')?.addEventListener('change', (evenement) => {
      const { value: id, checked } = evenement.target;
      if (checked) afficherExercice(id);
      else affiches.delete(id);
      choix.exercices[choix.groupe] = [...affiches.keys()];
      garderChoix();
      dessinerEvolution();
      contenu.querySelector(`#choix-exercices input[value="${id}"]`).focus({ preventScroll: true });
    });
  }

  // Totaux du mois en cours.
  function dessinerMois() {
    const mois = dateLocale(new Date()).slice(0, 7);
    const { seances: nombre, kilos, minutes } = totaux(terminees.filter((s) => s.date.startsWith(mois)), series, profil);
    return `
      <h2>Ce mois-ci</h2>
      <dl class="bilan">
        <div class="fort"><dt>séance${nombre > 1 ? 's' : ''}</dt><dd>${nombre}</dd></div>
        <div><dt>soulevés</dt><dd>${formaterCharge(kilos)}</dd></div>
        <div><dt>en séance</dt><dd>${formaterDuree(minutes)}</dd></div>
      </dl>`;
  }

  function dessinerListe(message = '') {
    contenu.innerHTML = `
      <h1 tabindex="-1">Historique</h1>
      <p class="succes" role="status">${message}</p>
      ${terminees.length === 0 ? `
        <section class="carte">
          <h2>Aucune séance terminée</h2>
          <p class="doux">Chaque séance terminée apparaîtra ici avec sa date et ses charges.</p>
        </section>` : `
        ${dessinerMois()}
        <section id="evolution" class="panneau"></section>
        <h2>Séances</h2>
        <ul class="liste-seances">
          ${terminees.map((s, i) => {
            const nombre = seriesDe(s).length;
            const jour = new Date(s.debut);
            return `
              <li><button type="button" class="ligne-seance" data-ouvrir="${i}">
                <span class="pastille ${teinteDe(s.cle)}" aria-hidden="true"><strong>${jour.getDate()}</strong>${FORMAT_MOIS.format(jour)}</span>
                <span class="nom"><strong>${nomComplet(s)}</strong>
                <span class="detail doux">${formaterDate(s.debut)} · ${nombre} série${nombre > 1 ? 's' : ''}</span></span>
                <span aria-hidden="true" class="doux">›</span>
              </button></li>`;
          }).join('')}
        </ul>`}
    `;
    if (terminees.length) dessinerEvolution();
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
    montrer(`
      <button type="button" class="lien gauche" id="retour">‹ Toutes les séances</button>
      <p class="date">${formaterJour(new Date(seance.debut))}</p>
      <h1 tabindex="-1">${nomComplet(seance)}</h1>
      <p class="succes" role="status">${message}</p>
      <section class="carte">
        <h2>Bilan</h2>
        ${dessinerBilan(calculerBilan(seance, seriesDe(seance), profil))}
      </section>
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

  const demandee = terminees.find((s) => s.id === ouvrir); // depuis le calendrier
  if (demandee) dessinerDetail(demandee);
  else dessinerListe();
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
