@echo off
setlocal
set "atlasShell=%LOCALAPPDATA%\Microsoft\WindowsApps\pwsh.exe"
if not exist "%atlasShell%" set "atlasShell=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\native\powershell\pwsh.exe"
if not exist "%atlasShell%" set "atlasShell=pwsh.exe"
"%atlasShell%" -NoLogo -NoProfile -File "%~dp0Publish-Atlas.ps1" -ProjectId office-atlas-lz77t1sj -ShowLogins
pause
