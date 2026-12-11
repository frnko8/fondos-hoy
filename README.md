# Fondos Hoy

Sitio web con los fondos y becas audiovisuales de Chile e internacionales, y un foro donde la comunidad publica avisos y comenta.

- **Next.js** (App Router) para la página.
- **Supabase** como base de datos del foro (avisos y comentarios, con actualización en vivo).
- Listo para publicar en **Vercel**.

## Estructura

```
app/            layout, página principal y estilos (tema oscuro)
components/     Home, FundsList (fondos y becas), Forum (foro)
lib/funds.js    lista de fondos: edita aquí para agregar o actualizar fondos
lib/supabase.js conexión con Supabase
supabase/schema.sql  tablas, seguridad y funciones del foro
```

## 1. Crear la base de datos en Supabase

1. Entra a [supabase.com](https://supabase.com), crea una cuenta y luego un proyecto nuevo (elige la región São Paulo, que es la más cercana a Chile).
2. En el proyecto, abre **SQL Editor → New query**, pega todo el contenido de `supabase/schema.sql` y presiona **Run**.
   Esto crea las tablas `avisos` y `comentarios`, las reglas de seguridad, las funciones de borrado, la actualización en vivo y un aviso de bienvenida fijado.
3. Ve a **Project Settings → API** y copia dos datos:
   - **Project URL**
   - **anon public key**

## 2. Probar en tu computador (opcional)

Necesitas tener instalado [Node.js](https://nodejs.org) 20 o superior.

```bash
npm install
cp .env.example .env.local   # luego pega tu URL y tu clave anon en .env.local
npm run dev
```

Abre http://localhost:3000.

## 3. Publicar en Vercel

1. Sube esta carpeta a un repositorio de GitHub. Puedes hacerlo con GitHub Desktop, o desde la web arrastrando los archivos (no subas `node_modules` ni `.env.local`).
2. Entra a [vercel.com](https://vercel.com) con tu cuenta de GitHub y elige **Add New → Project**. Luego importa el repositorio.
3. Antes de presionar **Deploy**, abre **Environment Variables** y agrega:
   - `NEXT_PUBLIC_SUPABASE_URL` = tu Project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = tu anon public key
4. Presiona **Deploy**. En uno o dos minutos tendrás una dirección del tipo `fondos-hoy.vercel.app`.

Cada vez que subas un cambio a GitHub, Vercel publica la nueva versión automáticamente. Si cambias las variables de entorno después, vuelve a desplegar desde Vercel (Deployments → Redeploy).

## Cómo funciona el foro

- Cualquier persona puede leer, publicar avisos y comentar, sin crear una cuenta.
- Quien publica puede borrar su aviso o comentario desde el mismo navegador. Al publicar, se guarda un código secreto solo en su navegador, y en la base de datos queda únicamente su hash.
- Nadie puede editar ni borrar avisos ajenos desde la web.
- **Moderación:** el equipo puede borrar cualquier aviso desde Supabase en **Table Editor → avisos**: selecciona la fila y elimínala. Sus comentarios se borran junto con el aviso.
- Para fijar un aviso arriba del foro, cambia su columna `pinned` a `true` en el Table Editor.

Como no exige cuenta, el foro puede recibir spam. Si pasa, conviene agregar inicio de sesión con Supabase Auth o un captcha.

## Actualizar los fondos

Los fondos están en `lib/funds.js`. Cada fondo tiene:

- `d`: la próxima fecha `[año, mes, día]`, o `null` si la ventana es variable (en ese caso se explica en `when`).
- `k`: `'abre'` o `'cierra'`.
- `est`: `1` si la fecha es estimada.
- Además: nombre, institución, tipo, etapas, monto, cofinanciamiento, quién postula y el enlace oficial (`url`).

Cuando un fondo publique sus fechas oficiales, actualiza `d` y quita `est`. La información se revisó el 10 de diciembre de 2026.
