// Graphique de l'historique : charge soulevée au fil du temps, une ligne par exercice.

import { EXERCICES, avecCharge } from './exercices.js';
import { formaterCharge } from './interface.js';

// Six couleurs distinctes, y compris pour les principales formes de daltonisme.
export const COULEURS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17'];
const HAUTEUR = 240;
const FORMAT_DATE = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' });

// Charge la plus lourde de chaque jour, par exercice : Map(id → [{ date, charge }]).
export function pointsParExercice(seances, series) {
  const dates = new Map(seances.filter((s) => s.statut === 'terminee').map((s) => [s.id, s.date]));
  const parExercice = new Map();
  for (const { seanceId, exerciceId, chargeRealisee, repetitionsRealisees } of series) {
    const date = dates.get(seanceId);
    if (!date || !avecCharge(EXERCICES.get(exerciceId)) || repetitionsRealisees === 0) continue;
    if (!parExercice.has(exerciceId)) parExercice.set(exerciceId, new Map());
    const jours = parExercice.get(exerciceId);
    jours.set(date, Math.max(jours.get(date) ?? 0, chargeRealisee));
  }
  return new Map([...parExercice].map(([id, jours]) => [id,
    [...jours].map(([date, charge]) => ({ date, charge })).sort((a, b) => a.date.localeCompare(b.date))]));
}

// Graduations rondes qui encadrent les valeurs, par exemple 40, 60, 80, 100.
export function graduations(min, max) {
  const ecart = Math.max(max - min, 5);
  const pas = [1, 2, 5, 10, 20, 25, 50, 100, 200].find((p) => ecart / p <= 4) ?? 250;
  const debut = Math.max(0, Math.floor(min / pas) * pas);
  const valeurs = [debut];
  while (valeurs.at(-1) < max) valeurs.push(valeurs.at(-1) + pas);
  if (valeurs.length === 1) valeurs.push(debut + pas);
  return valeurs;
}

const enTemps = (date) => new Date(`${date}T12:00:00`).getTime();
export const dateCourte = (date) => FORMAT_DATE.format(new Date(`${date}T12:00:00`));

// lignes : [{ id, couleur, points }]. Dessine dans « zone » et relie le toucher et le clavier.
export function dessinerGraphique(zone, lignes) {
  const largeur = Math.max(260, zone.clientWidth);
  const texte = Math.min(16, parseFloat(getComputedStyle(document.documentElement).fontSize) * 0.72);
  const marge = { haut: 12, droite: 12, bas: texte + 14, gauche: texte * 2.3 + 8 };
  const dates = [...new Set(lignes.flatMap((l) => l.points.map((p) => p.date)))].sort();
  const charges = lignes.flatMap((l) => l.points.map((p) => p.charge));
  const repere = graduations(Math.min(...charges), Math.max(...charges));

  const [t0, t1] = [enTemps(dates[0]), enTemps(dates.at(-1))];
  const utile = largeur - marge.gauche - marge.droite - 12;
  const x = (date) => marge.gauche + 6 + (t1 === t0 ? utile / 2 : ((enTemps(date) - t0) / (t1 - t0)) * utile);
  const y = (charge) => marge.haut + (HAUTEUR - marge.haut - marge.bas)
    * (1 - (charge - repere[0]) / (repere.at(-1) - repere[0]));

  // Première date, dernière date, et celle du milieu s'il y a la place.
  const milieu = dates.find((d) => x(d) > largeur * 0.42 && x(d) < largeur * 0.62);
  const etiquettes = [...new Set([dates[0], ...(dates.length > 2 && milieu ? [milieu] : []), dates.at(-1)])];
  const ancre = (date) => (dates.length === 1 || date === milieu ? 'middle' : date === dates[0] ? 'start' : 'end');

  zone.innerHTML = `
    <svg width="${largeur}" height="${HAUTEUR}" viewBox="0 0 ${largeur} ${HAUTEUR}" tabindex="0" role="img"
      aria-label="Évolution des charges du ${dateCourte(dates[0])} au ${dateCourte(dates.at(-1))}. Les valeurs sont dans le tableau.">
      ${repere.map((v) => `
        <line x1="${marge.gauche}" x2="${largeur - marge.droite}" y1="${y(v)}" y2="${y(v)}" stroke="#e7e7e7"/>
        <text x="${marge.gauche - 8}" y="${y(v) + texte * 0.35}" text-anchor="end" font-size="${texte}" fill="#5c5c61">${v}</text>`).join('')}
      ${etiquettes.map((d) => `
        <text x="${x(d)}" y="${HAUTEUR - 4}" text-anchor="${ancre(d)}" font-size="${texte}" fill="#5c5c61">${dateCourte(d)}</text>`).join('')}
      <line id="curseur" y1="${marge.haut}" y2="${HAUTEUR - marge.bas}" stroke="#85858b" visibility="hidden"/>
      ${lignes.map((l) => `
        <polyline points="${l.points.map((p) => `${x(p.date)},${y(p.charge)}`).join(' ')}"
          fill="none" stroke="${l.couleur}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
        ${l.points.map((p) => `<circle cx="${x(p.date)}" cy="${y(p.charge)}" r="4.5" fill="${l.couleur}" stroke="#ffffff" stroke-width="2"/>`).join('')}`).join('')}
    </svg>
    <div class="lecture" role="status"><span class="doux">Touche le graphique pour lire les charges.</span></div>
  `;

  const svg = zone.querySelector('svg');
  const curseur = zone.querySelector('#curseur');
  let position = dates.length - 1;

  function lire(index) {
    position = Math.max(0, Math.min(dates.length - 1, index));
    const date = dates[position];
    curseur.setAttribute('x1', x(date));
    curseur.setAttribute('x2', x(date));
    curseur.setAttribute('visibility', 'visible');
    const valeurs = lignes
      .map((l) => ({ ...l, point: l.points.find((p) => p.date === date) }))
      .filter((l) => l.point);
    zone.querySelector('.lecture').innerHTML = `
      <span class="doux">${dateCourte(date)}</span>
      ${valeurs.map((l) => `<span>${trait(l.couleur)}<strong>${formaterCharge(l.point.charge)}</strong> ${EXERCICES.get(l.id).nom}</span>`).join('')}`;
  }

  function viser(evenement) {
    const souris = evenement.clientX - svg.getBoundingClientRect().left;
    const proche = dates.reduce((a, b) => (Math.abs(x(b) - souris) < Math.abs(x(a) - souris) ? b : a));
    lire(dates.indexOf(proche));
  }
  svg.addEventListener('pointerdown', viser);
  svg.addEventListener('pointermove', viser);
  svg.addEventListener('keydown', (evenement) => {
    const sens = { ArrowLeft: -1, ArrowRight: 1 }[evenement.key];
    if (!sens) return;
    evenement.preventDefault();
    lire(position + sens);
  });
}

// Petit trait de couleur pour la légende.
export function trait(couleur) {
  return `<svg class="trait" width="18" height="10" aria-hidden="true"><line x1="1" x2="17" y1="5" y2="5" stroke="${couleur}" stroke-width="3" stroke-linecap="round"/></svg>`;
}
