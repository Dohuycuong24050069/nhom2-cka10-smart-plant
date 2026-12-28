@echo off
chcp 65001 >nul
echo ========================================================
echo   NAP CODE NHANH ESP32-S3 (DUNG CACHE .build - SIEU TOC)
echo ========================================================
set "CLI=D:\aduino2\Arduino IDE\resources\app\lib\backend\resources\arduino-cli.exe"
set "PORT=COM9"
if not "%~1"=="" set "PORT=%~1"

echo [1/3] Dang bien dich code...
"%CLI%" compile --fqbn esp32:esp32:esp32s3:CDCOnBoot=cdc -j 0 --build-path "%~dp0.build" "%~dp0SmartGarden1"
if errorlevel 1 (
    echo [LOI] Bien dich that bai!
    pause
    exit /b 1
)

echo [2/3] Tam nha cong %PORT% tren Backend va nap code...
curl.exe -s -X POST http://127.0.0.1:8080/api/disconnect >nul 2>&1
set "ESPTOOL=C:\Users\ADMIN\AppData\Local\Arduino15\packages\esp32\tools\esptool_py\5.3.1\esptool.exe"
"%ESPTOOL%" --chip esp32s3 --port %PORT% --baud 921600 --before default-reset --after hard-reset --connect-attempts 4 write-flash -z --flash-mode keep --flash-freq keep --flash-size keep 0x10000 "%~dp0.build\SmartGarden1.ino.bin"
if errorlevel 1 (
    "%ESPTOOL%" --chip esp32s3 --port %PORT% --baud 921600 --before no-reset --after hard-reset write-flash -z --flash-mode keep --flash-freq keep --flash-size keep 0x0 "%~dp0.build\SmartGarden1.ino.bootloader.bin" 0x8000 "%~dp0.build\SmartGarden1.ino.partitions.bin" 0xe000 "%~dp0.build\boot_app0.bin" 0x10000 "%~dp0.build\SmartGarden1.ino.bin"
    if errorlevel 1 (
        echo.
        echo [LOI] Hay an giu nut BOOT + bam RST + tha BOOT tren ESP32-S3 roi chay lai file nay!
        pause
        exit /b 1
    )
)

echo.
echo [3/3] Ket noi lai %PORT% vao Backend...
timeout /t 2 >nul
curl.exe -s -X POST http://127.0.0.1:8080/api/connect -H "Content-Type: application/json" -d "{\"port\":\"%PORT%\"}" >nul 2>&1
echo [HOAN TAT] Da nap code thanh cong!
pause
