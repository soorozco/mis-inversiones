# 📈 Mis Inversiones

App personal para **gestionar, elegir y dar seguimiento** a inversiones (CETES, acciones/ETFs, cripto, fondos y pagarés), con acceso controlado por usuario y contraseña.

- **Frontend**: página estática en GitHub Pages.
- **Backend**: [Supabase](https://supabase.com) — autenticación y base de datos (plan gratuito).
- **Importante**: la app **no ejecuta órdenes reales**. Te sugiere qué colocar; tú lo haces en tu broker (Cetesdirecto, GBM+, Bitso, tu banco) y aquí le das seguimiento.

## Configuración inicial (una sola vez)

### 1. Crear el proyecto en Supabase
1. Entra a [app.supabase.com](https://app.supabase.com) e inicia sesión (puedes usar tu cuenta de GitHub).
2. **New project** → nombre: `mis-inversiones` → elige una contraseña de base de datos (guárdala) → región: la más cercana → **Create**.

### 2. Crear las tablas
1. En el menú izquierdo: **SQL Editor**.
2. Copia TODO el contenido del archivo [`schema.sql`](schema.sql) de este repo, pégalo y presiona **Run**.

### 3. Crear tu usuario y cerrar el registro
1. Menú izquierdo: **Authentication** → **Users** → **Add user** → "Create new user".
2. Escribe tu correo y una contraseña fuerte. Marca **Auto Confirm User**.
3. Después ve a **Authentication** → **Sign In / Providers** → en *Email* desactiva **"Allow new users to sign up"** → Save. Así nadie más puede crearse una cuenta.

### 4. Conectar la app
1. Menú izquierdo: **Settings** (engrane) → **API** (o "Data API").
2. Copia el **Project URL** y la **anon / public key**.
3. Pégalos en [`config.js`](config.js) y sube el cambio a GitHub.

> 🔒 La *anon key* es pública por diseño — puede ir en el repo sin riesgo.
> La seguridad real está en las políticas RLS (cada usuario solo ve sus datos)
> y en que el registro está deshabilitado.
> La **service role key NUNCA** debe ponerse en el código.

## Seguridad
- Tus datos de inversión viven en Supabase, **no** en GitHub.
- Reglas RLS a nivel base de datos: solo tu usuario autenticado puede leer/escribir sus filas.
- Registro de usuarios deshabilitado: solo existe tu cuenta.
- Sin llaves privadas ni contraseñas en el código.

## Aviso
Herramienta educativa y de organización personal. **No es asesoría financiera.**
