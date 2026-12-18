@echo off
setlocal
cd /d "%~dp0"
if not exist "D:\." (
 echo INKORA Sync requires a D: drive. See README.txt for an alternative.
 pause
 exit /b 1
)
if not exist "node.exe" (
 echo Please extract the whole INKORA Sync ZIP before starting.
 pause
 exit /b 1
)
set "NODE_OPTIONS="
set "NODE_PATH="
start "INKORA Sync" /min "%~dp0node.exe" "%~dp0server.cjs"
