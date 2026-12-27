@echo off
setlocal
powershell.exe -NoProfile -File "%~dp0Create Desktop Shortcut.ps1"
if errorlevel 1 pause
