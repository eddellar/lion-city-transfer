@echo off
chcp 65001 >nul
setlocal
title 《狮城转学生：校园大侦探》便携版 - 新加坡中四 O-Level 英语词汇冒险
cd /d "%~dp0"

if not exist "%~dp0app\index.html" (
  echo.
  echo [错误] 找不到程序目录 app\index.html 。
  echo 请先把压缩包完整解压到一个文件夹中，再双击 Start-LionCityTransfer.bat 启动！
  echo.
  pause
  exit /b 1
)

where powershell.exe >nul 2>nul
if errorlevel 1 (
  echo [错误] 当前系统缺少 Windows PowerShell，无法启动本地便携服务。
  pause
  exit /b 1
)

echo.
echo 正在启动《狮城转学生：校园大侦探》便携版（免安装 / 自动本地存档）...
echo 你的剧情进度、伙伴羁绊与 2,150 词记忆曲线将自动保存在 userdata\save.json 中。
echo.

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0app-server.ps1"
if errorlevel 1 (
  echo.
  echo [提示] 本地服务未能正常启动，请查看上方提示信息。
  pause
  exit /b 1
)

endlocal
