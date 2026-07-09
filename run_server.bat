@echo off
cd /d "%~dp0"
title PawKeep Server
echo ====================================================
echo             PAWKEEP LOCAL STATIC SERVER
echo ====================================================
echo.
echo  Server is starting up...
echo.
echo  Open this link in your browser:
echo  http://localhost:8000/pawkeep.html
echo.
echo  Keep this window open while using PawKeep!
echo ====================================================
echo.
powershell -NoProfile -ExecutionPolicy Bypass -Command "$listener = New-Object System.Net.HttpListener; $listener.Prefixes.Add('http://localhost:8000/'); $listener.Start(); while ($listener.IsListening) { $context = $listener.GetContext(); $path = Join-Path (Get-Location) ($context.Request.Url.AbsolutePath.TrimStart('/') -replace '^$', 'pawkeep.html'); if (Test-Path $path -PathType Leaf) { $bytes = [System.IO.File]::ReadAllBytes($path); $ext = [System.IO.Path]::GetExtension($path).ToLower(); $context.Response.ContentType = if ($ext -eq '.html') { 'text/html' } elseif ($ext -eq '.css') { 'text/css' } elseif ($ext -eq '.js') { 'application/javascript' } else { 'application/octet-stream' }; $context.Response.OutputStream.Write($bytes, 0, $bytes.Length) } else { $context.Response.StatusCode = 404 }; $context.Response.Close() }"
pause
