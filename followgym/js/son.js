// Son de fin de repos : une voix dit « Next round, keep pushing bro! ».
// iOS n'autorise le son qu'après un appui : on le prépare à la validation d'une série.

const ADRESSE = 'sons/fin-repos.mp3';

let audio = null;
let voix = null; // promesse du son décodé, ou de null s'il est illisible

export function preparerSon() {
  try {
    audio ??= new AudioContext();
    audio.resume().catch(() => {});
    voix ??= chargerVoix();
  } catch { /* Pas de son sur cet appareil : le minuteur reste visible. */ }
}

async function chargerVoix() {
  try {
    const reponse = await fetch(ADRESSE);
    if (!reponse.ok) throw new Error(`Son introuvable (${reponse.status})`);
    return await audio.decodeAudioData(await reponse.arrayBuffer());
  } catch (erreur) {
    console.error(erreur);
    voix = null; // on réessaiera à la prochaine série
    return null;
  }
}

// Renvoie « voix », « bip » si la voix manque, ou « rien » si le son est bloqué.
export async function jouerFinRepos() {
  if (audio?.state !== 'running') return 'rien';
  const son = await voix;
  if (son) {
    const lecture = audio.createBufferSource();
    lecture.buffer = son;
    lecture.connect(audio.destination);
    lecture.start();
    return 'voix';
  }
  const bip = audio.createOscillator();
  const volume = audio.createGain();
  volume.gain.value = 0.2;
  bip.connect(volume).connect(audio.destination);
  bip.start();
  bip.stop(audio.currentTime + 0.4);
  return 'bip';
}

// Bouton « Écouter » des réglages.
export async function essayerSon() {
  preparerSon();
  await audio?.resume();
  return jouerFinRepos();
}

// ---------- Mode « écran verrouillé » ----------

// iOS met l'app en pause quand l'écran se verrouille, sauf si elle joue un son. Pendant le
// repos, on joue donc une piste faite de silence, puis de la voix. Elle coupe la musique
// des autres apps : ce mode est au choix de l'utilisateur.

const FREQUENCE = 22050;
let echantillons = null; // la voix, prête à être ajoutée à une piste
let adressePiste = null; // adresse de la piste en cours

export async function preparerPiste() {
  if (echantillons) return;
  const reponse = await fetch(ADRESSE);
  if (!reponse.ok) throw new Error(`Son introuvable (${reponse.status})`);
  const decodeur = new OfflineAudioContext(1, 1, FREQUENCE);
  echantillons = (await decodeur.decodeAudioData(await reponse.arrayBuffer())).getChannelData(0);
}

// Fichier WAV : « secondes » de silence, puis la voix.
export function creerPiste(secondes, voixFinale, frequence = FREQUENCE) {
  const silence = Math.round(secondes * frequence);
  const taille = (silence + voixFinale.length) * 2;
  const vue = new DataView(new ArrayBuffer(44 + taille));
  const ecrireTexte = (place, texte) => [...texte].forEach((c, i) => vue.setUint8(place + i, c.charCodeAt(0)));
  ecrireTexte(0, 'RIFF');
  vue.setUint32(4, 36 + taille, true);
  ecrireTexte(8, 'WAVEfmt ');
  vue.setUint32(16, 16, true);
  vue.setUint16(20, 1, true); // son non compressé
  vue.setUint16(22, 1, true); // un seul canal
  vue.setUint32(24, frequence, true);
  vue.setUint32(28, frequence * 2, true);
  vue.setUint16(32, 2, true);
  vue.setUint16(34, 16, true);
  ecrireTexte(36, 'data');
  vue.setUint32(40, taille, true);
  voixFinale.forEach((valeur, i) =>
    vue.setInt16(44 + (silence + i) * 2, Math.max(-1, Math.min(1, valeur)) * 32767, true));
  return vue.buffer;
}

// Un seul lecteur, réutilisé : iOS le laisse rejouer une fois lancé par un premier appui.
let lecteur = null;
let surAvance = null;

function creerLecteur() {
  const nouveau = new Audio();
  nouveau.addEventListener('timeupdate', () => surAvance?.());
  nouveau.addEventListener('ended', arreterPiste);
  return nouveau;
}

// À appeler pendant un appui. « avancer » est appelé régulièrement, même écran verrouillé.
export function lancerPiste(secondes, texte, avancer) {
  arreterPiste();
  if (!echantillons) return;
  lecteur ??= creerLecteur();
  adressePiste = URL.createObjectURL(new Blob([creerPiste(secondes, echantillons)], { type: 'audio/wav' }));
  surAvance = avancer;
  lecteur.src = adressePiste;
  lecteur.play().catch((erreur) => {
    if (erreur.name === 'AbortError') return; // une autre piste a pris sa place
    console.error(erreur);
    arreterPiste(); // la voix habituelle prend le relais
  });
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: 'Repos', artist: texte, album: 'FollowGym' });
  }
}

export function arreterPiste() {
  if (!adressePiste) return;
  lecteur.pause();
  URL.revokeObjectURL(adressePiste);
  adressePiste = null;
  surAvance = null;
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = null;
}

export const pisteEnCours = () => Boolean(adressePiste) && !lecteur.paused;
