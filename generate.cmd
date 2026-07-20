@echo off
node "%~dp0..\..\ProjectsInHtmlEngine\build\generate.js" --config "%~dp0config\scan-config.json" %*
