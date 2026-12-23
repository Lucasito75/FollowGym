@echo off
title FollowGym
if not exist "%~dp0outils\serveur.ps1" (
  echo Les fichiers de FollowGym sont introuvables.
  echo Fais d'abord un clic droit sur le ZIP, puis "Extraire tout".
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0outils\serveur.ps1"
pause
