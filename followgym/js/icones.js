// Icônes dessinées au trait, dans la couleur du texte qui les entoure.

const TRACES = {
  age: '<path d="M4 20h16M5 20v-7h14v7M5 16c2 1.6 3 1.6 4.7 0 1.6 1.6 3 1.6 4.6 0 1.7 1.6 2.7 1.6 4.7 0M12 13V9M12 6.2V5"/>',
  poids: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8 9.5a5.5 5.5 0 0 1 8 0l-2 2h-4zM12 11.5l1-2.5"/>',
  taille: '<path d="M8 3h8v18H8zM8 7h3M8 11h4M8 15h3M8 19h4"/>',
  lieu: '<path d="M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  niveau: '<path d="M5 20v-5M12 20V10M19 20V4"/>',
  objectif: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8"/>',
  jours: '<path d="M4 6h16v14H4zM4 10.5h16M8 3.5v4M16 3.5v4M8 14h2M14 14h2"/>',
  duree: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 2M9.5 2.5h5"/>',
  typeProgramme: '<path d="M12 3l9 5-9 5-9-5zM3 12.5l9 5 9-5M3 16.5l9 5 9-5"/>',
  typesParJour: '<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>',
  heures: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 20.5h4"/>',
  haltere: '<path d="M3 9.5v5M6 7v10M18 7v10M21 9.5v5M6 12h12"/>',
  repos: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>',
  coche: '<path d="M5 12.5l4.5 4.5L19 7.5"/>'
};

export function icone(nom) {
  return `<svg class="icone" viewBox="0 0 24 24" aria-hidden="true">${TRACES[nom]}</svg>`;
}
