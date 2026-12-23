# Petit serveur local pour essayer FollowGym sur un PC Windows.
# Il n'est accessible que depuis ce PC. Lance-le avec lancer-followgym.bat.
# (Pas d'accents dans les textes : l'ancien PowerShell les affiche mal.)

# Garde toujours le meme port : le navigateur range les donnees par adresse,
# donc avec un autre port l'app semblerait vide.
param([int]$Port = 8420, [switch]$SansNavigateur)

$racine = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$adresse = "http://localhost:$Port/"

$types = @{
  '.html' = 'text/html; charset=utf-8'
  '.css' = 'text/css; charset=utf-8'
  '.js' = 'text/javascript; charset=utf-8'
  '.webmanifest' = 'application/manifest+json; charset=utf-8'
  '.png' = 'image/png'
  '.webp' = 'image/webp'
  '.mp3' = 'audio/mpeg'
}

$serveur = New-Object System.Net.HttpListener
$serveur.Prefixes.Add($adresse)

# Lit le numero de version dans le texte de sw.js. Renvoie $null si ce n'est pas FollowGym.
function Lire-Version($texte) {
  if ("$texte" -match "followgym-" -and "$texte" -match "VERSION = '([^']+)'") { return $Matches[1] }
  return $null
}

try {
  $serveur.Start()
} catch {
  # L'adresse est deja prise : on regarde par qui.
  $versionOuverte = $null
  try {
    $page = Invoke-WebRequest -Uri "${adresse}sw.js" -UseBasicParsing -TimeoutSec 3
    $versionOuverte = Lire-Version $page.Content
  } catch { }
  $versionIci = Lire-Version ([IO.File]::ReadAllText((Join-Path $racine 'sw.js')))

  if ($versionOuverte -and $versionOuverte -eq $versionIci) {
    Write-Host "FollowGym est deja lance dans une autre fenetre : $adresse"
    Write-Host "Garde l'autre fenetre ouverte. Tu peux fermer celle-ci."
    if (-not $SansNavigateur) { Start-Process $adresse }
    exit 0
  }
  if ($versionOuverte) {
    Write-Host "Une autre version de FollowGym ($versionOuverte) est encore lancee."
    Write-Host "Ferme son autre fenetre noire, puis relance celle-ci."
  } else {
    Write-Host "Un autre programme utilise deja l'adresse $adresse"
    Write-Host "Ferme les autres fenetres noires, ou redemarre le PC, puis recommence."
  }
  Write-Host "Detail : $($_.Exception.Message)"
  exit 1
}

Write-Host "FollowGym est pret : $adresse"
Write-Host "Garde cette fenetre ouverte. Ferme-la pour arreter."
if (-not $SansNavigateur) { Start-Process $adresse }

while ($serveur.IsListening) {
  $attente = $serveur.GetContextAsync()
  while (-not $attente.Wait(200)) { }
  $contexte = $attente.Result
  $reponse = $contexte.Response

  try {
    $chemin = [Uri]::UnescapeDataString($contexte.Request.Url.AbsolutePath).TrimStart('/')
    if ($chemin -eq '' -or $chemin.EndsWith('/')) { $chemin += 'index.html' }
    $fichier = [IO.Path]::GetFullPath((Join-Path $racine $chemin))
    $extension = [IO.Path]::GetExtension($fichier).ToLowerInvariant()

    # On ne sert que les fichiers de l'app, jamais ceux d'un autre dossier.
    $debut = $racine.TrimEnd([IO.Path]::DirectorySeparatorChar) + [IO.Path]::DirectorySeparatorChar
    $autorise = $fichier.StartsWith($debut) -and $types.ContainsKey($extension)

    $reponse.Headers.Add('Cache-Control', 'no-cache')
    if ($autorise -and [IO.File]::Exists($fichier)) {
      $octets = [IO.File]::ReadAllBytes($fichier)
      $reponse.ContentType = $types[$extension]
    } else {
      $octets = [Text.Encoding]::UTF8.GetBytes('Fichier introuvable')
      $reponse.StatusCode = 404
      $reponse.ContentType = 'text/plain; charset=utf-8'
    }
    $reponse.ContentLength64 = $octets.Length
    if ($contexte.Request.HttpMethod -ne 'HEAD') {
      $reponse.OutputStream.Write($octets, 0, $octets.Length)
    }
  } catch {
    Write-Host "Requete ignoree : $($_.Exception.Message)"
  } finally {
    try { $reponse.Close() } catch { }
  }
}
