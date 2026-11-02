@echo off
cd /d %~dp0
if not exist node_modules call npm install
start "" http://localhost:7095
node src/index.js
