@echo off
chcp 65001 >nul
cd /d %~dp0
if not exist node_modules (
  echo Instalando dependencias...
  call npm install
)
if not exist dist (
  echo Compilando o React...
  call npm run build
)
echo.
call npm start
pause
