@echo off
rem Chuan bi moi truong Python, chi can chay mot lan.
python -m venv "%USERPROFILE%\.vuon-lung-troi\venv" && "%USERPROFILE%\.vuon-lung-troi\venv\Scripts\python" -m pip install -r "%~dp0requirements-dev.txt"
