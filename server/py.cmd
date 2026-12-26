@echo off
rem Chay Python cua du an trong thu muc server, vi du: py dev.py
cd /d "%~dp0"
set PYTHONUTF8=1
"%USERPROFILE%\.vuon-lung-troi\venv\Scripts\python" %*
