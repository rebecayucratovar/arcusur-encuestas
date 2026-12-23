# arcusur-encuestas

Sistema de encuestas y análisis de mercado para la carrera de Ingeniería de Sistemas (UMSS),
según el modelo de acreditación ARCU-SUR. Recoge las encuestas a **titulados** y **empleadores**,
importa las respuestas de Google Forms y ofrece al Comité un panel con estadística descriptiva,
pruebas de hipótesis (chi-cuadrado / Fisher), comparación empleadores vs. titulados y un simulador
de escenarios de demanda de posgrado con **Monte Carlo**.

- Aplicación: https://arcusur-encuestas.vercel.app
- API: https://arcusur-encuestas.onrender.com (documentación en `/docs`)

**Stack:** Python 3.12+ (FastAPI, Pydantic) · React 19 + TypeScript (Vite) · Supabase (PostgreSQL + Auth).
El análisis estadístico y la simulación corren en el navegador (TypeScript, `frontend/src/lib`).

## Estructura

| Carpeta | Contenido |
|---|---|
| `backend/app` | API: encuestas, validación y guardado de respuestas, límite de envíos, panel del Comité, importación CSV |
| `backend/tests` | Pruebas con pytest (no tocan la base real: usan una base en memoria) |
| `backend/scripts` | `crear_admin.py`: crea cuentas del Comité |
| `frontend/src/pages` | Pantallas: formulario público, Resumen, Respuestas, Datos (importar/exportar), Análisis, Escenarios, Comparación |
| `frontend/src/lib` | Lógica: validación, estadística, chi-cuadrado/Fisher, escenarios, Monte Carlo, datos de demostración |
| `database/schema.sql` | Tablas, índices y seguridad (RLS) |
| `database/seeds/catalogo_v1.sql` | Preguntas y opciones de las dos encuestas (generado desde `database/catalogo/*.json`) |
| `database/migrations` | Función `tss_import_csv` para la importación atómica de CSV, con su RUNBOOK |

## Requisitos

| Programa | Versión | Descarga |
|---|---|---|
| Git | cualquiera reciente | https://git-scm.com/downloads |
| Python | 3.12 o superior | https://www.python.org/downloads/ (marcar *Add python.exe to PATH*) |
| Node.js | 20 o superior (incluye npm) | https://nodejs.org/ |
| Editor (opcional) | Visual Studio Code | https://code.visualstudio.com/ |

Además, acceso a un proyecto de [Supabase](https://supabase.com/dashboard) (el del equipo o uno nuevo; ver
"Base de datos desde cero").

## Instalación automática (Windows)

```powershell
git clone https://github.com/rebecayucratovar/arcusur-encuestas.git
cd arcusur-encuestas
powershell -ExecutionPolicy Bypass -File .\instalar.ps1
```

`instalar.ps1` verifica Python y Node.js, crea el entorno virtual, instala las dependencias del backend y del
frontend, crea `backend/.env` y `frontend/.env` a partir de los `.env.example` (si no existen) y corre las
pruebas. Después de completar los `.env` (ver "Variables de entorno"):

```powershell
powershell -ExecutionPolicy Bypass -File .\iniciar.ps1
```

`iniciar.ps1` abre el backend y el frontend en dos ventanas y el navegador en http://localhost:5173.

## Instalación manual

### 1. Clonar el repositorio
```bash
git clone https://github.com/rebecayucratovar/arcusur-encuestas.git
cd arcusur-encuestas
```

### 2. Backend
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1     # Windows (PowerShell)
# source .venv/bin/activate       # Linux / macOS
pip install -r requirements.txt
copy .env.example .env           # luego completarlo (ver "Variables de entorno")
uvicorn app.main:app --reload
```
La API queda en http://localhost:8000 (prueba: http://localhost:8000/health, documentación: http://localhost:8000/docs).

### 3. Frontend
En otra terminal:
```powershell
cd frontend
npm install
copy .env.example .env           # luego completarlo (ver "Variables de entorno")
npm run dev
```
La aplicación queda en http://localhost:5173.

## Variables de entorno

Hay **dos** archivos `.env`, uno por carpeta. Ninguno se sube a GitHub (están en `.gitignore`).

| Archivo | Variable | Valor | Dónde se obtiene |
|---|---|---|---|
| `backend/.env` | `SUPABASE_URL` | `https://<id>.supabase.co` | Supabase → **Project Settings → Data API** → *Project URL* |
| `backend/.env` | `SUPABASE_KEY` | `sb_secret_...` | Supabase → **Project Settings → API Keys** → *Secret keys* |
| `backend/.env` | `CORS_ORIGINS` | `http://localhost:5173` | URL del frontend (en producción, la URL desplegada) |
| `frontend/.env` | `VITE_API_URL` | `http://localhost:8000` | URL del backend |
| `frontend/.env` | `VITE_SUPABASE_URL` | la misma *Project URL* | igual que arriba |
| `frontend/.env` | `VITE_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_...` | Supabase → **Project Settings → API Keys** → *Publishable key* |

> ⚠️ **Nunca** poner la clave secreta (`sb_secret_...`) en `frontend/.env`: todo lo que está en el frontend
> llega al navegador, y esa clave da acceso total a la base de datos. El frontend solo usa la publicable.
> No compartir las claves por el grupo ni en capturas; si una clave secreta se filtra, generar otra en *API Keys*.

Vite lee `frontend/.env` solo al arrancar: después de cambiarlo, detener `npm run dev` y volver a ejecutarlo.

| `backend/.env` | `LIMITE_ENVIOS` | `5/600` (opcional) | Envíos permitidos por conexión y ventana en segundos; `0` lo desactiva |
| `backend/.env` | `TURNSTILE_SECRET` | opcional | Clave secreta de Cloudflare Turnstile; si está vacía no se exige CAPTCHA |
| `frontend/.env` | `VITE_TURNSTILE_SITEKEY` | opcional | Clave del sitio de Turnstile; muestra el CAPTCHA al final de la encuesta |

## Base de datos desde cero

Solo si se usa un proyecto de Supabase nuevo (el del equipo ya está preparado). En Supabase → **SQL Editor**,
ejecutar en este orden, pegando el contenido de cada archivo:

1. `database/schema.sql`: tablas, índices y RLS. Se puede volver a ejecutar sin perder datos.
2. `database/seeds/catalogo_v1.sql`: preguntas y opciones de las dos encuestas.
3. `database/migrations/20261019000000_importacion_csv_atomica.sql`: función `tss_import_csv` que usa
   la pestaña **Datos** (importar CSV). En un proyecto nuevo y vacío se aplica directamente. En el proyecto con datos
   reales seguir `20261019000000_importacion_csv_atomica_RUNBOOK.md` (PRECHECK, respaldo, aplicación y VERIFY).
4. Publicar las encuestas (el formulario público solo muestra versiones publicadas de encuestas activas):
   ```sql
   update public.tss_survey_versions set status = 'published' where version_number = 1;
   update public.tss_surveys set is_active = true;
   ```
5. Crear la primera cuenta del Comité (siguiente sección).

## Datos de prueba

- **Demostración:** el panel tiene el origen *Demostración*, con 186 titulados y 53 empleadores ficticios
  generados a partir del catálogo real (siempre los mismos, por semilla). Sirve para probar todas las pantallas
  sin tocar datos reales: en la barra superior del panel, en "Origen", dejar activo solo *Demostración*.
- **Carga manual:** llenar el formulario público (`/encuestas/titulados` o `/encuestas/empleadores`).
- **Carga por archivo:** pestaña **Datos** del panel, con el CSV exportado de Google Forms.

## Cuentas del Comité (panel `/admin`)

No hay registro público: las cuentas se crean con un script (requiere `backend/.env` completo).
```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python -m scripts.crear_admin nombre@dominio.com    # pide la contraseña sin mostrarla
```
Si el correo ya existe, solo le asigna el rol. Luego se ingresa desde "Acceso administrador" en la portada.

En Supabase, **Authentication → Sign In / Providers → Allow new users to sign up** debe estar desactivado.

## Uso diario
Los pasos de instalación se hacen una sola vez. Para trabajar:

```powershell
# Terminal 1 - backend
cd backend
.\.venv\Scripts\Activate.ps1
uvicorn app.main:app --reload

# Terminal 2 - frontend
cd frontend
npm run dev
```

Después de un `git pull`, si cambió `backend/requirements.txt` ejecutar `pip install -r requirements.txt` (con el venv activado), y si cambió `frontend/package.json` ejecutar `npm install`.

## Pruebas
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest     # backend: validación, guardado, límite de envíos, importación, panel
cd ..\frontend
npm test                                 # frontend (Vitest): validación, estadística, Fisher, Monte Carlo, codificación
npx tsc -b; npx eslint src               # tipos y estilo
```

## Seguridad y privacidad

- Ningún `.env` se sube a GitHub ni se incluye en copias o ZIP del proyecto: cada instalación usa sus propias claves.
- El formulario público rechaza un segundo envío con el mismo correo en la misma encuesta, tiene un campo trampa
  invisible contra robots y, si se configuran las claves de Turnstile, un CAPTCHA.
- El formulario público limita los envíos por conexión (`LIMITE_ENVIOS`, 5 cada 10 minutos por defecto). La IP
  solo se cuenta en memoria y no se guarda en la base.
- Los textos libres tienen largo máximo (2000 caracteres en preguntas abiertas, 300 en respuestas cortas),
  controlado en el formulario y en la API.
- Los datos de contacto se guardan en una tabla aparte (`tss_submission_contacts`) que solo lee el Comité.

## Agregar dependencias de Python
Con el entorno virtual activado y dentro de `backend/`:
```powershell
pip install <paquete>
pip freeze | Out-File -Encoding utf8 requirements.txt
```

## Problemas frecuentes

| Síntoma | Causa y solución |
|---|---|
| `WinError 10013` al iniciar `uvicorn` | El puerto 8000 ya está en uso (otro backend abierto). Cerrar esa terminal o usar `uvicorn app.main:app --reload --port 8001` y ajustar `VITE_API_URL`. |
| El login dice que `frontend/.env` tiene la clave secreta | Reemplazarla por la `sb_publishable_...` y reiniciar `npm run dev`. |
| "Su cuenta no tiene acceso al panel del Comité" | La cuenta existe pero no tiene rol: ejecutar `python -m scripts.crear_admin <correo>`. |
| Las encuestas no cargan ("No se pudo cargar la encuesta") | El backend no está corriendo, o `VITE_API_URL` no apunta a él. |
| `instalar.ps1` no se puede ejecutar ("la ejecución de scripts está deshabilitada") | Usar `powershell -ExecutionPolicy Bypass -File .\instalar.ps1`. |
| "Se recibieron demasiados envíos desde esta conexión" | Se superó `LIMITE_ENVIOS`. Esperar unos minutos; para pruebas locales poner `LIMITE_ENVIOS=0` en `backend/.env`. |
| La importación de CSV (pestaña Datos) falla con `tss_import_csv` | Falta aplicar la migración de `database/migrations` (ver "Base de datos desde cero"). |
