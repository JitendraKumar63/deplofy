@echo off
setlocal

:: Use the directory this script lives in as the project root
set "ROOT=%~dp0.."

echo.
echo ===================================
echo  DeployNow - Starting all services
echo ===================================
echo.

echo [1/3] Starting Redis ^& Nginx via Docker...
docker compose -f "%ROOT%\docker\docker-compose.yml" up -d
if errorlevel 1 (
  echo [WARNING] Docker services may not have started.
  echo           Make sure Docker Desktop is running and try again.
)
echo.

echo [2/3] Starting Backend Server (port 3001)...
start "DeployNow Backend" cmd /k "cd /d "%ROOT%\server" && node server.js"
echo.

echo [3/3] Starting Frontend Dev Server (port 5173)...
start "DeployNow Frontend" cmd /k "cd /d "%ROOT%\client" && npm run dev"
echo.

:: Give servers a moment to start
timeout /t 3 /nobreak > nul

echo ===================================
echo  All services started!
echo.
echo  App:      http://localhost:5173
echo  Backend:  http://localhost:3001
echo  Nginx:    http://localhost:8080
echo  Health:   http://localhost:3001/health
echo.
echo  Deployed apps available at:
echo    http://localhost:8080/SLUG/
echo ===================================
echo.
pause
