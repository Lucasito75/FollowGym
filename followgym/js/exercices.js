// Catalogue des exercices.
//
// materiel   : machine, poulie, barre, halteres ou corps (sans charge)
// principal  : vrai pour un exercice qui fait travailler plusieurs muscles à la fois
// aVerifier  : machine pas confirmée par Basic-Fit. Le programme ne la choisit jamais seul.
// Pour les haltères, la charge est toujours celle d'UN haltère.

export const MUSCLES = {
  pectoraux: 'Pectoraux',
  dos: 'Dos',
  epaules: 'Épaules',
  biceps: 'Biceps',
  triceps: 'Triceps',
  quadriceps: 'Cuisses (avant)',
  ischios: 'Cuisses (arrière)',
  fessiers: 'Fessiers',
  mollets: 'Mollets',
  abdos: 'Abdominaux'
};

// Groupes de travail, comme dans le programme PPL.
export const GROUPES = {
  poussee: 'Push',
  tirage: 'Pull',
  jambes: 'Legs',
  abdos: 'Abdos'
};

const GROUPE_DU_MUSCLE = {
  pectoraux: 'poussee', epaules: 'poussee', triceps: 'poussee',
  dos: 'tirage', biceps: 'tirage',
  quadriceps: 'jambes', ischios: 'jambes', fessiers: 'jambes', mollets: 'jambes',
  abdos: 'abdos'
};

// L'arrière des épaules se travaille avec le dos.
const ARRIERE_EPAULES = ['oiseau_halteres', 'oiseau_machine', 'face_pull', 'elevations_y'];

export function groupeDe(exercice) {
  return ARRIERE_EPAULES.includes(exercice.id) ? 'tirage' : GROUPE_DU_MUSCLE[exercice.muscle];
}

// Chaque image montre le départ à gauche et l'arrivée à droite. Le muscle visé est en noir.
export const imageDe = (id) => `images/exercices/${id}.webp`;

// cran : plus petite augmentation possible. minimum : charge la plus légère. En kg.
export const MATERIELS = {
  machine: { libelle: 'Machine', cran: 5, minimum: 5 },
  poulie: { libelle: 'Poulie', cran: 5, minimum: 5 },
  barre: { libelle: 'Barre', cran: 2.5, minimum: 20 },
  halteres: { libelle: 'Haltères', cran: 2, minimum: 2 },
  corps: { libelle: 'Poids du corps', cran: 0, minimum: 0 }
};

const LISTE = [
  // ---------- Salle : haut du corps ----------
  { id: 'presse_pectoraux', nom: 'Presse à pectoraux', muscle: 'pectoraux', materiel: 'machine', principal: true },
  { id: 'developpe_couche', nom: 'Développé couché', muscle: 'pectoraux', materiel: 'barre', principal: true },
  { id: 'developpe_incline_halteres', nom: 'Développé incliné', muscle: 'pectoraux', materiel: 'halteres', principal: true },
  { id: 'ecarte_pectoraux', nom: 'Écarté pectoraux', muscle: 'pectoraux', materiel: 'machine' },
  { id: 'ecarte_poulie', nom: 'Écarté à la poulie', muscle: 'pectoraux', materiel: 'poulie' },

  { id: 'tirage_vertical', nom: 'Tirage vertical', muscle: 'dos', materiel: 'machine', principal: true },
  { id: 'tirage_horizontal', nom: 'Tirage horizontal', muscle: 'dos', materiel: 'machine', principal: true },
  { id: 'rowing_barre', nom: 'Rowing buste penché', muscle: 'dos', materiel: 'barre', principal: true },
  { id: 'rowing_haltere', nom: 'Rowing à un bras', muscle: 'dos', materiel: 'halteres', principal: true },
  { id: 'tirage_poulie_basse', nom: 'Tirage à la poulie basse', muscle: 'dos', materiel: 'poulie', principal: true },

  { id: 'developpe_epaules_machine', nom: 'Développé épaules', muscle: 'epaules', materiel: 'machine', principal: true },
  { id: 'developpe_epaules_halteres', nom: 'Développé épaules', muscle: 'epaules', materiel: 'halteres', principal: true },
  { id: 'elevations_laterales', nom: 'Élévations latérales', muscle: 'epaules', materiel: 'halteres' },
  { id: 'oiseau_halteres', nom: 'Oiseau', muscle: 'epaules', materiel: 'halteres' },
  { id: 'face_pull', nom: 'Tirage vers le visage', muscle: 'epaules', materiel: 'poulie' },
  { id: 'oiseau_machine', nom: 'Oiseau', muscle: 'epaules', materiel: 'machine', aVerifier: true },

  { id: 'curl_machine', nom: 'Curl biceps', muscle: 'biceps', materiel: 'machine' },
  { id: 'curl_halteres', nom: 'Curl biceps', muscle: 'biceps', materiel: 'halteres' },
  { id: 'curl_poulie', nom: 'Curl à la poulie', muscle: 'biceps', materiel: 'poulie' },
  { id: 'extension_poulie', nom: 'Extension triceps à la poulie', muscle: 'triceps', materiel: 'poulie' },
  { id: 'extension_nuque', nom: 'Extension triceps derrière la nuque', muscle: 'triceps', materiel: 'halteres' },
  { id: 'dips_assis', nom: 'Dips assis', muscle: 'triceps', materiel: 'machine', aVerifier: true },

  // ---------- Salle : bas du corps ----------
  { id: 'presse_cuisses', nom: 'Presse à cuisses', muscle: 'quadriceps', materiel: 'machine', principal: true },
  { id: 'squat_barre', nom: 'Squat', muscle: 'quadriceps', materiel: 'barre', principal: true },
  { id: 'fentes_halteres', nom: 'Fentes', muscle: 'quadriceps', materiel: 'halteres', principal: true },
  { id: 'extension_jambes', nom: 'Extension des jambes', muscle: 'quadriceps', materiel: 'machine' },
  { id: 'squat_guide', nom: 'Squat guidé (Smith machine)', muscle: 'quadriceps', materiel: 'barre', principal: true, aVerifier: true },

  { id: 'terre_roumain_barre', nom: 'Soulevé de terre roumain', muscle: 'ischios', materiel: 'barre', principal: true },
  { id: 'terre_roumain_halteres', nom: 'Soulevé de terre roumain', muscle: 'ischios', materiel: 'halteres', principal: true },
  { id: 'curl_jambes', nom: 'Curl jambes allongé', muscle: 'ischios', materiel: 'machine' },

  { id: 'hip_thrust_barre', nom: 'Hip thrust', muscle: 'fessiers', materiel: 'barre', principal: true },
  { id: 'hip_thrust_machine', nom: 'Hip thrust', muscle: 'fessiers', materiel: 'machine', principal: true, aVerifier: true },
  { id: 'abducteurs_machine', nom: 'Abducteurs', muscle: 'fessiers', materiel: 'machine', aVerifier: true },

  { id: 'mollets_presse', nom: 'Mollets à la presse', muscle: 'mollets', materiel: 'machine' },
  { id: 'mollets_halteres', nom: 'Mollets debout', muscle: 'mollets', materiel: 'halteres' },
  { id: 'mollets_machine', nom: 'Mollets debout', muscle: 'mollets', materiel: 'machine', aVerifier: true },

  { id: 'abdos_machine', nom: 'Machine à abdominaux', muscle: 'abdos', materiel: 'machine' },
  { id: 'crunch_poulie', nom: 'Crunch à la poulie', muscle: 'abdos', materiel: 'poulie' },

  // ---------- Maison, sans matériel ----------
  { id: 'pompes_genoux', nom: 'Pompes sur les genoux', muscle: 'pectoraux', materiel: 'corps', principal: true },
  { id: 'pompes', nom: 'Pompes', muscle: 'pectoraux', materiel: 'corps', principal: true },
  { id: 'pompes_pieds_sureleves', nom: 'Pompes, pieds surélevés', muscle: 'pectoraux', materiel: 'corps', principal: true },
  { id: 'pompes_mains_surelevees', nom: 'Pompes, mains surélevées', muscle: 'pectoraux', materiel: 'corps', principal: true },
  { id: 'pompes_larges', nom: 'Pompes, mains écartées', muscle: 'pectoraux', materiel: 'corps', principal: true },

  { id: 'superman', nom: 'Superman au sol', muscle: 'dos', materiel: 'corps' },
  { id: 'nageur', nom: 'Nageur au sol', muscle: 'dos', materiel: 'corps' },
  { id: 'ange_inverse', nom: 'Ange inversé au sol', muscle: 'dos', materiel: 'corps' },

  { id: 'pompes_piquees', nom: 'Pompes piquées', muscle: 'epaules', materiel: 'corps', principal: true },
  { id: 'pompes_piquees_surelevees', nom: 'Pompes piquées, pieds surélevés', muscle: 'epaules', materiel: 'corps', principal: true },
  { id: 'elevations_y', nom: 'Élévations en Y au sol', muscle: 'epaules', materiel: 'corps' },
  { id: 'pompes_serrees_genoux', nom: 'Pompes serrées sur les genoux', muscle: 'triceps', materiel: 'corps' },
  { id: 'pompes_serrees', nom: 'Pompes serrées', muscle: 'triceps', materiel: 'corps' },

  { id: 'squat', nom: 'Squat sans charge', muscle: 'quadriceps', materiel: 'corps', principal: true },
  { id: 'fentes', nom: 'Fentes sans charge', muscle: 'quadriceps', materiel: 'corps', principal: true },
  { id: 'squat_bulgare', nom: 'Squat bulgare, pied arrière sur une chaise', muscle: 'quadriceps', materiel: 'corps', principal: true },
  { id: 'pont_talons', nom: 'Pont, talons éloignés', muscle: 'ischios', materiel: 'corps' },
  { id: 'curl_glisse', nom: 'Curl jambes glissé, talons sur une serviette', muscle: 'ischios', materiel: 'corps' },
  { id: 'pont_fessier', nom: 'Pont fessier', muscle: 'fessiers', materiel: 'corps' },
  { id: 'pont_une_jambe', nom: 'Pont fessier sur une jambe', muscle: 'fessiers', materiel: 'corps' },
  { id: 'mollets_sol', nom: 'Montées sur la pointe des pieds', muscle: 'mollets', materiel: 'corps' },
  { id: 'mollets_une_jambe', nom: 'Montées sur la pointe d\'un pied', muscle: 'mollets', materiel: 'corps' },
  { id: 'crunch', nom: 'Crunch', muscle: 'abdos', materiel: 'corps' },
  { id: 'bicyclette', nom: 'Crunch bicyclette', muscle: 'abdos', materiel: 'corps' },
  { id: 'releve_jambes', nom: 'Relevé de jambes au sol', muscle: 'abdos', materiel: 'corps' }
];

export const EXERCICES = new Map(LISTE.map((e) => [e.id, { principal: false, aVerifier: false, ...e }]));

// Vrai si l'exercice se fait avec une charge en kg.
export function avecCharge(exercice) {
  return exercice.materiel !== 'corps';
}
