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
