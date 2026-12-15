@echo off
rem Menjalankan backend E-Library beserta basis datanya. Klik dua kali berkas ini.
rem Prasyarat: Node.js 22.13 atau lebih baru (https://nodejs.org).
cd /d "%~dp0server"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js belum terpasang. Unduh dari https://nodejs.org lalu jalankan ulang berkas ini.
  pause
  exit /b 1
)
echo Membuka http://127.0.0.1:8123/ ... tekan Ctrl+C untuk menghentikan server.
rem Peramban dibuka 2 detik kemudian, setelah server siap menerima permintaan.
start "" /b cmd /c "timeout /t 2 /nobreak >nul & start "" http://127.0.0.1:8123/"
node --disable-warning=ExperimentalWarning index.js
pause
