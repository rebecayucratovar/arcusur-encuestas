# Inicia el backend (http://localhost:8000) y el frontend (http://localhost:5173) en dos ventanas.
# Uso:  powershell -ExecutionPolicy Bypass -File .\iniciar.ps1
$raiz = Split-Path -Parent $MyInvocation.MyCommand.Path
foreach ($archivo in 'backend\.env', 'frontend\.env') {
  if (-not (Test-Path "$raiz\$archivo")) { Write-Host "Falta $archivo. Ejecute primero .\instalar.ps1" -ForegroundColor Red; exit 1 }
}
Start-Process powershell -ArgumentList '-NoExit', '-Command', "Set-Location '$raiz\backend'; .\.venv\Scripts\python.exe -m uvicorn app.main:app --reload"
Start-Process powershell -ArgumentList '-NoExit', '-Command', "Set-Location '$raiz\frontend'; npm run dev"
Start-Sleep -Seconds 6
Start-Process 'http://localhost:5173'
