@echo off
setlocal
cd /d "%~dp0backend\gateway"

if not exist "node_modules" (
  echo Installing gateway dependencies...
  call npm install --no-audit --no-fund
)

if not exist "..\orbithub-xray\node_modules" (
  echo Installing X-Ray dependencies...
  pushd "..\orbithub-xray"
  call npm install --no-audit --no-fund
  popd
)

if not exist "..\orbithub-branch\ts\node_modules" (
  echo Installing Branch dependencies...
  pushd "..\orbithub-branch\ts"
  call npm install --no-audit --no-fund
  popd
)

if not exist "..\orbithub-profile\node_modules" (
  echo Installing Profile dependencies...
  pushd "..\orbithub-profile"
  call npm install --no-audit --no-fund
  popd
)

node --import tsx server.mjs
endlocal
