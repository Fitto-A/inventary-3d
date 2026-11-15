@echo off
rem Doble clic para levantar Capas 3D en desarrollo (web + móvil). Ver dev.ps1 para las opciones.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0dev.ps1" %*
