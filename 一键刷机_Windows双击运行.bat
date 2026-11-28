@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\flash_windows.ps1" %*
