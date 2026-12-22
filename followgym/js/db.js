// Accès à IndexedDB, la base de données intégrée au navigateur.
// Tout reste sur l'appareil.

const NOM_BASE = 'followgym';
const VERSION_BASE = 1;

// Chaque table, avec le nom du champ qui identifie une ligne.
export const TABLES = {
  profil: 'id',
  programme: 'id',
  progression: 'exerciceId',
  seances: 'id',
  series: 'id',
  reglages: 'cle'
};

let connexion = null; // promesse de la base ouverte

function ouvrir() {
  if (connexion) return connexion;

  connexion = new Promise((resoudre, rejeter) => {
    const demande = indexedDB.open(NOM_BASE, VERSION_BASE);

    demande.onupgradeneeded = () => {
      const base = demande.result;
      for (const [table, cle] of Object.entries(TABLES)) {
        if (!base.objectStoreNames.contains(table)) {
          const magasin = base.createObjectStore(table, { keyPath: cle });
          if (table === 'series') magasin.createIndex('seanceId', 'seanceId');
        }
      }
    };

    demande.onsuccess = () => {
      const base = demande.result;
      // Si iOS ferme la base ou si une autre page la met à jour, on la rouvrira.
      base.onclose = () => { connexion = null; };
      base.onversionchange = () => { base.close(); connexion = null; };
      resoudre(base);
    };
    demande.onerror = () => rejeter(demande.error);
  });

  connexion.catch(() => { connexion = null; });
  return connexion;
}

// Exécute une action dans une transaction : tout est enregistré, ou rien.
async function essayer(tables, mode, action) {
  const base = await ouvrir();
  return new Promise((resoudre, rejeter) => {
    const transaction = base.transaction(tables, mode);
    let demande;
    transaction.oncomplete = () => resoudre(demande ? demande.result : undefined);
    transaction.onabort = () => rejeter(transaction.error || new Error('Enregistrement annulé'));
    try {
      demande = action(transaction);
    } catch (erreur) {
      transaction.abort();
      rejeter(erreur);
    }
  });
}

async function executer(tables, mode, action) {
  try {
    return await essayer(tables, mode, action);
  } catch (erreur) {
    // iOS peut couper la connexion quand l'app passe en arrière-plan : on rouvre une fois.
    if (erreur.name !== 'InvalidStateError' && erreur.name !== 'UnknownError') throw erreur;
    connexion = null;
    return essayer(tables, mode, action);
  }
}

export function lire(table, cle) {
  return executer([table], 'readonly', (t) => t.objectStore(table).get(cle));
}

export function ecrire(table, ligne) {
  return executer([table], 'readwrite', (t) => t.objectStore(table).put(ligne));
}

export function supprimer(table, cle) {
  return executer([table], 'readwrite', (t) => t.objectStore(table).delete(cle));
}

// Plusieurs changements en une seule fois : tous sont enregistrés, ou aucun.
// Chaque élément vaut { table, ligne } pour écrire, ou { table, supprimer: cle }.
export function ecrirePlusieurs(ecritures) {
  const tables = [...new Set(ecritures.map((e) => e.table))];
  return executer(tables, 'readwrite', (t) => {
    for (const { table, ligne, supprimer: cle } of ecritures) {
      if (ligne) t.objectStore(table).put(ligne);
      else t.objectStore(table).delete(cle);
    }
  });
}

// Séries d'une seule séance.
export function lireSeries(seanceId) {
  return executer(['series'], 'readonly', (t) => t.objectStore('series').index('seanceId').getAll(seanceId));
}

// Renvoie le contenu de toutes les tables : { profil: [...], seances: [...], ... }
export async function toutLire() {
  const noms = Object.keys(TABLES);
  const demandes = {};
  await executer(noms, 'readonly', (t) => {
    for (const nom of noms) demandes[nom] = t.objectStore(nom).getAll();
  });
  return Object.fromEntries(noms.map((nom) => [nom, demandes[nom].result]));
}

// Remplace tout le contenu en une seule fois. En cas d'erreur, rien ne change.
export function toutRemplacer(donnees) {
  const noms = Object.keys(TABLES);
  return executer(noms, 'readwrite', (t) => {
    for (const nom of noms) {
      const magasin = t.objectStore(nom);
      magasin.clear();
      for (const ligne of donnees[nom]) magasin.put(ligne);
    }
  });
}

export function toutEffacer() {
  return toutRemplacer(Object.fromEntries(Object.keys(TABLES).map((nom) => [nom, []])));
}

// Les réglages sont de simples couples clé / valeur.
export async function lireReglage(cle) {
  const ligne = await lire('reglages', cle);
  return ligne ? ligne.valeur : undefined;
}

export function ecrireReglage(cle, valeur) {
  return ecrire('reglages', { cle, valeur });
}
