# Instalación automática de arcusur-encuestas (Windows / PowerShell).
# Uso, desde la carpeta del proyecto:   powershell -ExecutionPolicy Bypass -File .\instalar.ps1
# Crea el entorno de Python, instala las dependencias del backend y del frontend,
# prepara los archivos .env (si no existen) y corre las pruebas.

$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $MyInvocation.MyCommand.Path

function Paso($texto) { Write-Host "`n==> $texto" -ForegroundColor Cyan }
function Falla($texto) { Write-Host "ERROR: $texto" -ForegroundColor Red; exit 1 }

Paso 'Verificando requisitos'
if (-not (Get-Command python -ErrorAction SilentlyContinue)) { Falla 'Falta Python 3.12 o superior (https://www.python.org/downloads/). Marque "Add python.exe to PATH" al instalar.' }
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Falla 'Falta Node.js 20 o superior (https://nodejs.org/).' }
$py = (python -c "import sys; print('%d.%d' % sys.version_info[:2])")
if ([version]$py -lt [version]'3.12') { Falla "Python $py es antiguo; se necesita 3.12 o superior." }
$nodo = (node -v).TrimStart('v')
if ([version]$nodo -lt [version]'20.0') { Falla "Node.js $nodo es antiguo; se necesita 20 o superior." }
Write-Host "Python $py · Node.js $nodo"

Paso 'Backend: entorno virtual y dependencias'
Set-Location "$raiz\backend"
if (-not (Test-Path .venv)) { python -m venv .venv }
& .\.venv\Scripts\python.exe -m pip install --upgrade pip --quiet
& .\.venv\Scripts\python.exe -m pip install -r requirements.txt --quiet
if ($LASTEXITCODE -ne 0) { Falla 'No se pudieron instalar las dependencias de Python.' }
if (-not (Test-Path .env)) { Copy-Item .env.example .env; Write-Host 'Se creó backend\.env: complete SUPABASE_URL y SUPABASE_KEY.' -ForegroundColor Yellow }

Paso 'Frontend: dependencias'
Set-Location "$raiz\frontend"
npm ci --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { Falla 'No se pudieron instalar las dependencias de Node.' }
if (-not (Test-Path .env)) { Copy-Item .env.example .env; Write-Host 'Se creó frontend\.env: complete VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY.' -ForegroundColor Yellow }

Paso 'Pruebas automáticas'
Set-Location "$raiz\backend"
& .\.venv\Scripts\python.exe -m pytest -q
if ($LASTEXITCODE -ne 0) { Falla 'Fallaron las pruebas del backend.' }
Set-Location "$raiz\frontend"
npm test
if ($LASTEXITCODE -ne 0) { Falla 'Fallaron las pruebas del frontend.' }

Set-Location $raiz
Write-Host "`nInstalación completa. Para iniciar el sistema:  .\iniciar.ps1" -ForegroundColor Green
