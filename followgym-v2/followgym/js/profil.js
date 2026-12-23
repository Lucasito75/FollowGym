// Règles du profil : choix possibles, limites et contrôle des saisies.

export const CHOIX = {
  lieu: [
    { valeur: 'salle', libelle: 'À la salle de sport' },
    { valeur: 'maison', libelle: 'À la maison, sans matériel' }
  ],
  niveau: [
    { valeur: 'debutant', libelle: 'Débutant' },
    { valeur: 'intermediaire', libelle: 'Intermédiaire' },
    { valeur: 'avance', libelle: 'Avancé' }
  ],
  objectif: [
    { valeur: 'volume', libelle: 'Volume musculaire' },
    { valeur: 'force', libelle: 'Force' },
    { valeur: 'endurance', libelle: 'Endurance' }
  ],
  duree: [
    { valeur: 30, libelle: '30 min' },
    { valeur: 45, libelle: '45 min' },
    { valeur: 60, libelle: '1 h' },
    { valeur: 90, libelle: '1 h 30' }
  ],
  typeProgramme: [
    { valeur: 'haut_bas', libelle: 'Haut / bas du corps' },
    { valeur: 'ppl', libelle: 'PPL : push, pull, legs' }
  ]
};

export const JOURS = [
  { valeur: 1, court: 'Lun', libelle: 'Lundi' },
  { valeur: 2, court: 'Mar', libelle: 'Mardi' },
  { valeur: 3, court: 'Mer', libelle: 'Mercredi' },
  { valeur: 4, court: 'Jeu', libelle: 'Jeudi' },
  { valeur: 5, court: 'Ven', libelle: 'Vendredi' },
  { valeur: 6, court: 'Sam', libelle: 'Samedi' },
  { valeur: 7, court: 'Dim', libelle: 'Dimanche' }
];

// Types de séance du programme PPL.
export const TYPES_PPL = [
  { valeur: 'poussee', nom: 'Push', libelle: 'Push : pectoraux, épaules, triceps' },
  { valeur: 'tirage', nom: 'Pull', libelle: 'Pull : dos, biceps' },
  { valeur: 'jambes', nom: 'Legs', libelle: 'Legs : jambes, fessiers' }
];

// Séance de chaque jour en PPL, par exemple { 1: 'poussee', 3: 'tirage' }.
// Un jour sans choix reçoit push, pull ou legs, dans cet ordre.
export function completerTypes(jours, choix) {
  return Object.fromEntries(jours.map((jour, i) => {
    const choisi = TYPES_PPL.find((t) => t.valeur === choix?.[jour]);
    return [jour, (choisi ?? TYPES_PPL[i % TYPES_PPL.length]).valeur];
  }));
}

export const MIN_JOURS = 2;
export const MAX_JOURS = 6;

const NOMBRES = {
  age: { min: 14, max: 99, entier: true, message: 'Entre un âge entre 14 et 99 ans.' },
  poids: { min: 30, max: 300, entier: false, message: 'Entre un poids entre 30 et 300 kg, par exemple 72,5.' },
  taille: { min: 120, max: 230, entier: true, message: 'Entre une taille entre 120 et 230 cm, par exemple 178.' }
};

const MESSAGES_CHOIX = {
  lieu: 'Choisis où tu t\'entraînes.',
  niveau: 'Choisis ton niveau.',
  objectif: 'Choisis ton objectif.',
  duree: 'Choisis la durée de tes séances.',
  typeProgramme: 'Choisis ton type de programme.'
};

// Convertit « 72,5 » ou « 72.5 » en nombre. Renvoie null si ce n'est pas un nombre.
export function lireNombre(saisie) {
  const texte = String(saisie ?? '').trim().replace(',', '.');
  return /^\d+(\.\d+)?$/.test(texte) ? Number(texte) : null;
}

// Contrôle toutes les réponses. « erreurs » contient un message par champ incorrect.
// « profil » est le profil propre, ou null s'il reste une erreur.
export function validerProfil(saisie) {
  const erreurs = {};
  const profil = {};

  for (const [champ, regle] of Object.entries(NOMBRES)) {
    const nombre = lireNombre(saisie[champ]);
    const correct = nombre !== null && nombre >= regle.min && nombre <= regle.max
      && (!regle.entier || Number.isInteger(nombre));
    if (correct) profil[champ] = nombre;
    else erreurs[champ] = regle.message;
  }

  for (const [champ, options] of Object.entries(CHOIX)) {
    const option = options.find((o) => String(o.valeur) === String(saisie[champ]));
    if (option) profil[champ] = option.valeur;
    else erreurs[champ] = MESSAGES_CHOIX[champ];
  }

  const demandes = Array.isArray(saisie.jours) ? saisie.jours.map(Number) : [];
  const jours = JOURS.map((j) => j.valeur).filter((valeur) => demandes.includes(valeur));
  if (jours.length >= MIN_JOURS && jours.length <= MAX_JOURS) profil.jours = jours;
  else erreurs.jours = `Choisis entre ${MIN_JOURS} et ${MAX_JOURS} jours, pour garder au moins un jour de repos.`;

  if (profil.typeProgramme === 'ppl' && profil.jours) {
    profil.typesParJour = completerTypes(profil.jours, saisie.typesParJour);
  }

  return { erreurs, profil: Object.keys(erreurs).length === 0 ? profil : null };
}

// Conseil du coach selon le nombre de jours et le type de programme, ou texte vide.
export function conseilProgramme(jours, typeProgramme, choix) {
  if (typeProgramme === 'ppl' && jours.length === 2) {
    return 'Avec 2 séances par semaine, le programme haut / bas est plus adapté : le PPL demande 3 séances pour travailler tout le corps.';
  }
  if (typeProgramme === 'ppl' && jours.length > 2) {
    const prevus = Object.values(completerTypes(jours, choix));
    const oublies = TYPES_PPL.filter((t) => !prevus.includes(t.valeur)).map((t) => t.nom);
    if (oublies.length) return `Aucun jour prévu pour : ${oublies.join(' et ')}. Ces muscles ne seront pas travaillés.`;
  }
  return '';
}

export function libelle(champ, valeur) {
  const option = CHOIX[champ].find((o) => o.valeur === valeur);
  return option ? option.libelle : '';
}

// En PPL, ajoute la séance de chaque jour : « Lundi (Push), Mercredi (Pull) ».
export function libelleJours({ jours, typeProgramme, typesParJour }) {
  const types = typeProgramme === 'ppl' ? completerTypes(jours, typesParJour) : {};
  return JOURS.filter((j) => jours.includes(j.valeur)).map((j) => {
    const type = TYPES_PPL.find((t) => t.valeur === types[j.valeur]);
    return type ? `${j.libelle} (${type.nom})` : j.libelle;
  }).join(', ');
}
