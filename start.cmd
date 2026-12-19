@echo off
cd /d "%~dp0"
if not exist node_modules\express (
 call npm ci
 if errorlevel 1 goto failed
)
set FITWISE_OPEN=1
call npm start
:failed
pause

