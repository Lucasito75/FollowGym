// Notification de fin de repos.
//
// Une app web ne peut pas programmer une notification à l'avance sans serveur : l'app doit
// encore tourner à la fin du repos. C'est le cas si elle est à l'écran, ou si elle joue un
// son, ce que fait le mode « écran verrouillé » de son.js.

import { ecrireReglage, lireReglage } from './db.js';

const ETIQUETTE = 'repos';

// « absent » (iPhone sans installation sur l'écran d'accueil), « demander », « refuse » ou « autorise ».
export function etatNotifications() {
  if (!('Notification' in window) || !('serviceWorker' in navigator)) return 'absent';
  return { granted: 'autorise', denied: 'refuse' }[Notification.permission] ?? 'demander';
}

// Réglage : { actif, verrouille }. Vaut null tant que l'utilisateur n'a pas choisi.
export async function lireAlerte() {
  const reglage = await lireReglage('alerteRepos');
  return reglage ? { actif: Boolean(reglage.actif), verrouille: Boolean(reglage.verrouille) } : null;
}

export function garderAlerte(alerte) {
  return ecrireReglage('alerteRepos', alerte);
}

// À appeler pendant un appui : iOS l'exige. Renvoie true si l'utilisateur accepte.
export async function demanderNotifications() {
  if (etatNotifications() === 'demander') await Notification.requestPermission();
  return etatNotifications() === 'autorise';
}

export async function notifierFinRepos(texte) {
  if (etatNotifications() !== 'autorise') return false;
  const app = await navigator.serviceWorker.getRegistration();
  if (!app) return false;
  await app.showNotification('Repos terminé', {
    body: texte,
    tag: ETIQUETTE,
    renotify: true,
    icon: 'icones/icone-192.png'
  });
  return true;
}

// Retire la notification devenue inutile.
export async function effacerNotification() {
  const app = await navigator.serviceWorker?.getRegistration();
  for (const notification of await app?.getNotifications?.({ tag: ETIQUETTE }) ?? []) notification.close();
}
