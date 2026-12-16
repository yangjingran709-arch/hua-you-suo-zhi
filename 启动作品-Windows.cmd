@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
if /I "%PROCESSOR_ARCHITECTURE%"=="ARM64" goto arm
if /I "%PROCESSOR_ARCHITEW6432%"=="ARM64" goto arm
"%~dp0runtime\windows-amd64\huayou-server.exe" --root "%~dp0."
goto done
:arm
"%~dp0runtime\windows-arm64\huayou-server.exe" --root "%~dp0."
:done
if errorlevel 1 pause
endlocal
