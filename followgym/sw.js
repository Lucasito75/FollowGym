// Service worker : il garde une copie des fichiers de l'app sur l'iPhone,
// pour que FollowGym s'ouvre même sans réseau.
//
// À CHAQUE modification d'un fichier de l'app, change le numéro de VERSION.
// Sans cela, l'iPhone continue d'utiliser l'ancienne copie.

const VERSION = '2.3.0';
const PREFIXE = 'followgym-';
const CACHE = PREFIXE + VERSION;

// Tous les fichiers nécessaires hors ligne. Un nouveau fichier doit être ajouté ici.
const FICHIERS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './js/agenda.js',
  './js/app.js',
  './js/bilan.js',
  './js/calculs.js',
  './js/calendrier.js',
  './js/db.js',
  './js/echauffement.js',
  './js/exercices.js',
  './js/graphique.js',
  './js/icones.js',
  './js/interface.js',
  './js/libre.js',
  './js/notification.js',
  './js/profil.js',
  './js/programme.js',
  './js/progression.js',
  './js/sauvegarde.js',
  './js/seance.js',
  './js/son.js',
  './js/ecrans/ajouter.js',
  './js/ecrans/aujourdhui.js',
  './js/ecrans/calendrier.js',
  './js/ecrans/champs.js',
  './js/ecrans/demarrage.js',
  './js/ecrans/libre.js',
  './js/ecrans/parametre.js',
  './js/ecrans/programme.js',
  './js/ecrans/historique.js',
  './js/ecrans/reglages.js',
  './js/ecrans/remplacer.js',
  './js/ecrans/rm.js',
  './js/ecrans/seance.js',
  './icones/icone-180.png',
  './icones/icone-192.png',
  './icones/icone-512.png',
  './icones/logo.png',
  './sons/fin-repos.mp3',
  './images/exercices/abdos_machine.webp',
  './images/exercices/abducteurs_machine.webp',
  './images/exercices/ange_inverse.webp',
  './images/exercices/bicyclette.webp',
  './images/exercices/crunch.webp',
  './images/exercices/crunch_poulie.webp',
  './images/exercices/curl_glisse.webp',
  './images/exercices/curl_halteres.webp',
  './images/exercices/curl_jambes.webp',
  './images/exercices/curl_machine.webp',
  './images/exercices/curl_poulie.webp',
  './images/exercices/developpe_couche.webp',
  './images/exercices/developpe_epaules_halteres.webp',
  './images/exercices/developpe_epaules_machine.webp',
  './images/exercices/developpe_incline_halteres.webp',
  './images/exercices/dips_assis.webp',
  './images/exercices/ecarte_pectoraux.webp',
  './images/exercices/ecarte_poulie.webp',
  './images/exercices/elevations_laterales.webp',
  './images/exercices/elevations_y.webp',
  './images/exercices/extension_jambes.webp',
  './images/exercices/extension_nuque.webp',
  './images/exercices/extension_poulie.webp',
  './images/exercices/face_pull.webp',
  './images/exercices/fentes.webp',
  './images/exercices/fentes_halteres.webp',
  './images/exercices/hip_thrust_barre.webp',
  './images/exercices/hip_thrust_machine.webp',
  './images/exercices/mollets_halteres.webp',
  './images/exercices/mollets_machine.webp',
  './images/exercices/mollets_presse.webp',
  './images/exercices/mollets_sol.webp',
  './images/exercices/mollets_une_jambe.webp',
  './images/exercices/nageur.webp',
  './images/exercices/oiseau_halteres.webp',
  './images/exercices/oiseau_machine.webp',
  './images/exercices/pompes.webp',
  './images/exercices/pompes_genoux.webp',
  './images/exercices/pompes_larges.webp',
  './images/exercices/pompes_mains_surelevees.webp',
  './images/exercices/pompes_pieds_sureleves.webp',
  './images/exercices/pompes_piquees.webp',
  './images/exercices/pompes_piquees_surelevees.webp',
  './images/exercices/pompes_serrees.webp',
  './images/exercices/pompes_serrees_genoux.webp',
  './images/exercices/pont_fessier.webp',
  './images/exercices/pont_talons.webp',
  './images/exercices/pont_une_jambe.webp',
  './images/exercices/presse_cuisses.webp',
  './images/exercices/presse_pectoraux.webp',
  './images/exercices/releve_jambes.webp',
  './images/exercices/rowing_barre.webp',
  './images/exercices/rowing_haltere.webp',
  './images/exercices/squat.webp',
  './images/exercices/squat_barre.webp',
  './images/exercices/squat_bulgare.webp',
  './images/exercices/squat_guide.webp',
  './images/exercices/superman.webp',
  './images/exercices/terre_roumain_barre.webp',
  './images/exercices/terre_roumain_halteres.webp',
  './images/exercices/tirage_horizontal.webp',
  './images/exercices/tirage_poulie_basse.webp',
  './images/exercices/tirage_vertical.webp'
];

// Installation : on télécharge tout. Si un seul fichier manque, l'installation
// échoue et l'ancienne version reste en place.
self.addEventListener('install', (evenement) => {
  evenement.waitUntil(
    caches.open(CACHE).then((cache) =>
      cache.addAll(FICHIERS.map((url) => new Request(url, { cache: 'reload' })))
    )
  );
});

// Activation : on supprime les copies des anciennes versions de FollowGym.
self.addEventListener('activate', (evenement) => {
  evenement.waitUntil(
    caches.keys()
      .then((noms) => Promise.all(
        noms
          .filter((nom) => nom.startsWith(PREFIXE) && nom !== CACHE)
          .map((nom) => caches.delete(nom))
      ))
      .then(() => self.clients.claim())
  );
});

// Chaque fichier est lu dans la copie locale, et sur le réseau s'il n'y est pas.
self.addEventListener('fetch', (evenement) => {
  const requete = evenement.request;
  const memeSite = new URL(requete.url).origin === self.location.origin;
  if (requete.method !== 'GET' || !memeSite) return;

  evenement.respondWith(
    caches.open(CACHE)
      .then((cache) => cache.match(requete, { ignoreSearch: true }))
      .then((copie) => copie || fetch(requete))
  );
});

// Un appui sur « Repos terminé » ramène à la séance en cours.
self.addEventListener('notificationclick', (evenement) => {
  evenement.notification.close();
  evenement.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((fenetres) => {
      const app = fenetres.find((f) => f.url.startsWith(self.registration.scope));
      return app ? app.focus() : self.clients.openWindow('./#seance');
    })
  );
});

// Messages envoyés par l'app.
self.addEventListener('message', (evenement) => {
  if (evenement.data === 'ACTIVER') {
    self.skipWaiting();
  }
  if (evenement.data === 'VERSION' && evenement.ports[0]) {
    evenement.ports[0].postMessage(VERSION);
  }
});
