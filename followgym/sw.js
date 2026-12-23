// Service worker : il garde une copie des fichiers de l'app sur l'iPhone,
// pour que FollowGym s'ouvre même sans réseau.
//
// À CHAQUE modification d'un fichier de l'app, change le numéro de VERSION.
// Sans cela, l'iPhone continue d'utiliser l'ancienne copie.

const VERSION = '2.0.0';
const PREFIXE = 'followgym-';
const CACHE = PREFIXE + VERSION;

// Tous les fichiers nécessaires hors ligne. Un nouveau fichier doit être ajouté ici.
const FICHIERS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './js/app.js',
  './js/calculs.js',
  './js/calendrier.js',
  './js/db.js',
  './js/echauffement.js',
  './js/exercices.js',
  './js/graphique.js',
  './js/interface.js',
  './js/profil.js',
  './js/programme.js',
  './js/progression.js',
  './js/sauvegarde.js',
  './js/seance.js',
  './js/ecrans/aujourdhui.js',
  './js/ecrans/calendrier.js',
  './js/ecrans/demarrage.js',
  './js/ecrans/programme.js',
  './js/ecrans/historique.js',
  './js/ecrans/reglages.js',
  './js/ecrans/remplacer.js',
  './js/ecrans/rm.js',
  './js/ecrans/seance.js',
  './icones/icone-180.png',
  './icones/icone-192.png',
  './icones/icone-512.png'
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

// Messages envoyés par l'app.
self.addEventListener('message', (evenement) => {
  if (evenement.data === 'ACTIVER') {
    self.skipWaiting();
  }
  if (evenement.data === 'VERSION' && evenement.ports[0]) {
    evenement.ports[0].postMessage(VERSION);
  }
});
