# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Responde siempre en español. Los nombres de dominio y los textos visibles para el usuario también van en español (ver `readme.md`).

## Stack confirmado

- **Backend:** NestJS 12 (TypeScript, **ESM**: `"type": "module"` y `module: nodenext`) con TypeORM 1.x y SQLite (`better-sqlite3`). Las importaciones relativas llevan extensión `.js` (`from './auth.service.js'`); no hay `__dirname` ni `require` (usar `import.meta.dirname` y `createRequire`). Jest corre en modo ESM (`jest.config.mjs`, `test/jest-e2e.json`, ts-jest con `useESM`); `test/jest-global.mjs` publica el objeto global `jest`.
- **Frontend:** React 19 + Vite 8 + TypeScript, con **ArcGIS Maps SDK for JavaScript** (`@arcgis/core`) para el mapa 2D, igual que el visor de Geomática.
- **Base de datos:** SQLite. No se usa PostgreSQL.
- **Testing:** Jest en `backend/`, Playwright en la raíz.

## Estructura

Tres proyectos npm independientes, cada uno con su `package.json` y `node_modules`. No hay workspaces.

- `backend/` — API NestJS. Su `AGENTS.md` tiene guía adicional sobre NestJS.
- `FRONTEND/` — aplicación React. Todavía es la plantilla de Vite sin cambios.
- Raíz — `package.json` y `playwright.config.ts` para las pruebas end-to-end del navegador (`tests/`).
- `SLQLITE/` — carpeta con los datos (`data/bitacora.sqlite`, ignorado por git) y las herramientas de SQLite.
- `BACKEND_respaldo/`, `claude-skills/` (repositorio anidado propio) y `ideas imagenes/` no son parte de la aplicación. No los modifiques ni los agregues a commits.

## Comandos

Backend (ejecutar desde `backend/`, porque la ruta de la base de datos depende del directorio de trabajo):

```bash
npm install
npm run start:dev                  # modo watch, puerto 3000 (variable PORT)
npm run build                      # nest build -> dist/
npm test                           # pruebas unitarias (*.spec.ts junto al código)
npm test -- arreglos.service       # una sola prueba unitaria
npm run test:e2e                   # pruebas e2e en backend/test (*.e2e-spec.ts)
npm run test:e2e -- app.e2e-spec   # una sola prueba e2e
npm run lint                       # oxlint con verificación de tipos
npm run format                     # prettier sobre src y test
```

Frontend (desde `FRONTEND/`):

```bash
npm install
npm run dev
npm run build                      # tsc -b && vite build
npm run lint                       # eslint .
```

Playwright (desde la raíz; el `webServer` está comentado, así que hay que levantar la app antes):

```bash
npx playwright test
npx playwright test tests/example.spec.ts
npx playwright test --project=chromium
npx playwright show-report
```

## Autenticación

- Usuarios en la tabla `usuarios` (`UsuarioEntity`). El correo es el identificador y se guarda en minúsculas, sin espacios.
- Contraseñas con scrypt (`src/auth/clave.ts`), formato `scrypt$<sal>$<hash>`. Una contraseña **nueva** (crear cuenta y recuperar) debe tener de 8 a 16 caracteres, solo letras y números (`claveNuevaValida`, con el mismo criterio en `FRONTEND/src/api/reglasClave.ts`); al iniciar sesión no se aplica la regla. Las contraseñas de prueba de los tests deben cumplirla (por ejemplo `ClaveSegura1`).
- Tokens JWT firmados con `JWT_SECRET` (variable de entorno). Si no existe, se usa un valor de desarrollo fijo en `auth.module.ts`; cambiarlo antes de producción.
- `JwtAuthGuard` protege las rutas; el usuario queda en `req.usuario`. **Consulta la cuenta en la base de datos en cada petición** (por eso `AuthModule` exporta `UsuariosModule`, y los tests unitarios de controladores protegidos deben proveer `UsuariosService`): 401 si ya no existe o no está verificada, 403 si está deshabilitada (`habilitada=false`), y el rol es el de la base, no el del token.
- Frontend: el token se guarda en `localStorage` (clave `bitacora.token`). Vite reenvía `/auth`, `/solicitudes` y `/manuales` al backend en el puerto 3000 (`vite.config.ts`), así que no hay CORS en desarrollo. Cada ruta nueva de la API debe agregarse también a ese proxy y a los `rewrites` de `FRONTEND/vercel.json` (que en producción reenvían esas rutas al backend `https://etiquetadogis-api.vercel.app`, sin CORS); si no, el frontend recibe el HTML de la app en lugar de JSON.
- Catálogo con dependencias: `GrupoCatalogoEntity.dependeDeGrupoId` (grupo de la misma categoría del que depende; se define solo al crear el grupo, que por eso queda después de su padre en `orden`: el código de `FRONTEND/src/api/catalogo.ts` y `validarSubcategoriaEn` lo suponen) y `OpcionCatalogoEntity.padres` (`simple-json`, valores de las opciones del grupo padre a las que aplica; vacío = todas; obligatorio y activo al crear una opción de un grupo dependiente). Regla común (`opcionesQueAplican` en el backend y `opcionesDisponibles` en el frontend): un grupo dependiente solo ofrece, y solo exige, las opciones que aplican a la elegida en el padre; si ninguna aplica no es obligatorio, y sin padre elegido se pide primero el padre. Si el padre no se ofrece (quitado o sin opciones) el grupo funciona como independiente. Las capacidades de los transformadores (20, algunas en ambas fases) están en `CATALOGO_INICIAL`; los transformadores tienen además el grupo independiente **Tipos** (12 opciones: bancos, padmounted y convencionales, en cabina, en poste o exterior), que también es obligatorio al solicitar; los tests que piden transformadores usan `'trifasico,300_kva,transformador_trifasico_en_poste'`. Las bases ya creadas reciben los grupos nuevos de `CATALOGO_INICIAL` al arrancar (`completarGruposFaltantes`), sin tocar lo que el administrador cambió. En el frontend, `tests/catalogo-simulado.ts` tiene `CATALOGO_CON_CAPACIDADES`.
- Catálogo: no hay inventario ni bodega. El catálogo (categorías, grupos y opciones) está en las tablas `catalogo_categorias`, `catalogo_grupos` y `catalogo_opciones`, y lo administra el rol admin desde la pantalla "Catálogo de materiales". La validación está en `backend/src/catalogo/catalogo-reglas.ts` y `CatalogoService`. Al crear una categoría, un grupo o una opción, la clave (o el valor) es opcional: si no viene se genera del nombre con `claveDesdeNombre` y `claveLibre` (las opciones son únicas en todo el catálogo, también las desactivadas, porque su valor queda guardado en las solicitudes), y se rechaza un nombre repetido entre activos (`normalizarNombre`). La pantalla de administración solo pide el nombre. El frontend lo lee de `GET /catalogo` (`FRONTEND/src/api/catalogo.ts`), así que no tiene lista propia. Al solicitar, cada grupo con opciones activas es obligatorio. El sistema no revisa existencias al solicitar.
- Solicitudes: `SolicitudEntity` y `SolicitudesService` (cada usuario solo ve las suyas). Las solicitudes ya no tienen isla ni destino (se quitaron; la ubicación es el área marcada en el mapa). Los tipos de `solicitud.entity.ts` y de `FRONTEND/src/api/solicitudes.ts` deben coincidir.
- **Crear cuenta en dos pasos (correo verificado):** `POST /auth/registro` {correo, turnstileToken} valida el dominio, crea la cuenta **pendiente** (`correoVerificado=false`, `claveHash=''`) y envía un código de 6 dígitos al correo (`AuthService.solicitarRegistro`); `POST /auth/registro/confirmar` {correo, codigo, clave} verifica el código, guarda la contraseña, marca la cuenta como verificada, envía la bienvenida y devuelve la sesión (`confirmarRegistro`). Una cuenta pendiente no puede ingresar (403), no sale en `UsuariosService.listar()` y no recibe códigos de recuperación. El código usa las mismas columnas `recuperacion*` y reglas que la recuperación de contraseña (15 minutos, un solo uso, 5 intentos, 60 s entre envíos). Si el correo no se puede enviar, responde 503. Las cuentas anteriores quedaron verificadas (`correoVerificado` por defecto `true`). En los e2e se crean cuentas con `test/registro-prueba.ts` (`registrarCuentaDePrueba`).
- **Cloudflare Turnstile (registro e inicio de sesión):** `TurnstileService` verifica el token en `challenges.cloudflare.com` con `TURNSTILE_SECRET_KEY`. Falla cerrada: sin clave o sin conexión, se rechaza. Se exige (campo `turnstileToken`, método `exigirHumano` de `AuthController`) en el paso 1 de crear cuenta, el que envía el correo, y en `POST /auth/login`, antes de revisar la contraseña. Los e2e que inician sesión envían `turnstileToken: TOKEN_TURNSTILE_PRUEBA`, y las pruebas de Playwright que ingresan por la pantalla simulan `window.turnstile` (ver `tests/login-turnstile.spec.ts`). `TURNSTILE_SITE_KEY` se entrega al formulario por `GET /auth/configuracion`. `backend/.env` tiene hoy las claves de **prueba** de Cloudflare (siempre aprueban); reemplazarlas por las claves reales del panel de Cloudflare. En tests se usa `test/mock-turnstile.ts`.
- **Acceso privado:** `puedeAccederAlSistema()` (en `auth.service.ts`) decide quién entra. Lo usan `iniciarSesion` y `JwtAuthGuard`, que revisa cada petición privada. Con la restricción activa, solo correos `@elecgalapagos.com.ec`. Toda ruta nueva de la API debe usar `JwtAuthGuard`, salvo las públicas de `/auth` (login, registro, configuración, `recuperar` y `restablecer`).
- **Recuperar contraseña:** `POST /auth/recuperar` envía un código de 6 dígitos al correo y `POST /auth/restablecer` lo usa para cambiar la contraseña (`AuthService.solicitarRecuperacion` y `restablecerClave`). El código se guarda con hash scrypt en columnas `recuperacion*` de `usuarios`, vence a los 15 minutos, sirve una vez y admite 5 intentos; no se envía otro antes de 60 s. `recuperar` responde igual exista o no la cuenta. Las sesiones (JWT) ya emitidas siguen valiendo hasta que expiren. Frontend: `components/RecuperarClave.tsx`, abierto desde "¿Olvidaste tu contraseña?" en `LoginPage`.
- **Administrador principal:** `ADMINISTRADOR_PRINCIPAL` en `backend/.env` (hoy `bitacorasistema572@gmail.com`). `esAdministradorPrincipal()` y `puedeAccederAlSistema(correo, rol)` en `auth.service.ts`. Registrarse con ese correo crea la cuenta como admin. Las cuentas admin entran sin importar el dominio. `UsuariosService.asignarRol` impide cambiar el rol de la principal.
- **Modo de pruebas temporal:** `PERMITIR_CUALQUIER_CORREO=true` en `backend/.env` permite registrarse con cualquier dominio (`dominioRestringido()` en `auth.service.ts`). El formulario lo sabe por `GET /auth/configuracion` y muestra un aviso. Para restaurar la restricción, quitar esa línea de `.env` y reiniciar el backend. No dejarlo activo en producción.
- Descargar GBD: `POST /gbd/enlace` (con `JwtAuthGuard`, sin cuerpo) envía por `MailService` el enlace de la GBD al correo de la sesión (`req.usuario.sub`), **solo a cuentas con rol `usuario`**: a un admin le responde 403 (`MENSAJE_GBD_ADMINISTRADOR`), y en el frontend el botón "Descargar GBD" de un admin abre `GbdAdminPage`, que tiene el enlace directo "Descargar GBD" además de "Editar enlace"; `GbdService` limita a un envío por minuto y por cuenta (en memoria; 429) y devuelve 503 si el correo falla. El enlace vigente es, por prioridad, el que un administrador guardó en la tabla `gbd_enlace` (`GbdEnlaceEntity`; `GET`/`PUT /gbd/enlace`, solo `admin`, solo https, validación en `gbd-enlace.reglas.ts`; pantalla `GbdAdminPage` en Administración), luego la variable `GBD_ENLACE` y al final `ENLACE_GBD_POR_DEFECTO`. Botón en `MenuLateral`; la ruta `/gbd` está en el proxy de Vite.
- Contacto: `GET /contacto` (cualquier usuario con sesión) y `PUT /contacto` (solo `admin`, 403 si no) en `backend/src/contacto/`. Una sola fila (`id` 1) en la tabla `contacto`, que `ContactoService.obtener()` crea con `CONTACTO_INICIAL` la primera vez. Validación a mano en `validarContacto`; el frontend repite las reglas en `validarDatosContacto` (`FRONTEND/src/api/contacto.ts`). La ruta `/contacto` está en el proxy de Vite.
- Áreas de trabajo: `GET /solicitudes/areas` (con `JwtAuthGuard`) devuelve las áreas de **todo el sistema** a cualquier usuario con sesión, con `solicitante` (correo) y `nombreSolicitante`; ya no se limita a las propias. Una por número de solicitud, de la más reciente a la más antigua. El filtro por fechas y usuario de la vista "Visualizar áreas de trabajo" es del frontend (`FRONTEND/src/api/filtroAreas.ts` y `components/FiltroAreas.tsx`); el mapa expone `data-areas-dibujadas` para las pruebas.
- Imagen del área en el reporte PDF: `ImagenAreaService` (en `backend/src/mapa/`) pide al MapServer solo las manzanas (capa 18) y consulta aparte, con `MapaService.elementos`, las redes (capas 6 a 9, sin acometidas ni bajantes en baja tensión, con el color de cada alimentador y gris si no tiene) y los postes y transformadores de la zona (por eso `SolicitudesModule` importa `MapaModule`, que exporta `MapaService`). `comprobante/elementos-pdf.ts` los dibuja con pdfkit (`dibujarRedes` y `dibujarElementos`): las redes debajo, y cada elemento con su icono (propio del administrador, o el de Geomática; solo PNG y JPEG) y código, con colocación de etiquetas sin encimarse. La fecha del reporte va sin hora (`formatearFechaDelReporte`).
- Eliminación de solicitudes: `GET /solicitudes/todas` marca `puedeEliminar` (solo admin y solo la más reciente de cada tipo), y `DELETE /solicitudes/admin/:id` la elimina. La pantalla solo muestra el botón. La regla "solo la más reciente de cada categoría" (campo `categoria`; ya no existe `tipoElemento`). La regla "solo la más reciente de cada tipo" se calcula en `SolicitudesService` (por el `id` más alto de cada `tipoElemento`) y el servidor envía `puedeEliminar`; la pantalla no decide nada por su cuenta.
- Cuentas (administración): `POST /admin/usuarios/:correo/restablecer-clave` (cualquier admin; `AuthService.restablecerClaveDeCuenta`) ayuda a quien olvidó su contraseña: genera una temporal de 10 letras y números (`generarClaveTemporal` en `clave.ts`), la guarda con hash, anula el código de recuperación pendiente, la envía por correo (plantilla `claveTemporalPorAdministrador`) y la devuelve **una sola vez** al administrador (`claveTemporal`, `correoEnviado`). Reglas en `motivoParaNoRestablecer` (ni la propia —para eso está "¿Olvidaste tu contraseña?"—, ni la principal, y a otro admin solo la principal) y solo sobre cuentas activas (409 si está pendiente o deshabilitada). Ya no existe crear usuarios desde administración (se quitó `POST /admin/usuarios`). `PATCH /admin/usuarios/:correo/habilitada` {habilitada} deshabilita o habilita (`UsuarioEntity.habilitada`, por defecto `true`); reglas en `motivoParaNoDeshabilitar` de `usuarios-admin.controller.ts` (ni la propia, ni la principal, y a otro admin solo la principal). `GET /admin/usuarios` devuelve `estado` (`activa`/`deshabilitada`/`pendiente`, `estadoDeCuenta`) `puedeDeshabilitar` y `puedeRestablecerClave` (solo cuentas activas), e incluye las cuentas pendientes (las que su dueño empezó a crear con "Crear cuenta"). Una cuenta deshabilitada no inicia sesión (403 con `MENSAJE_CUENTA_DESHABILITADA`), no recibe códigos de recuperación y no puede activarse.
- Roles: el registro siempre crea usuarios con rol `usuario`. El rol `admin` se asigna directamente en la base de datos o, después, por la cuenta principal. Las rutas de administración comprueban `req.usuario.rol === 'admin'`: `GET /solicitudes/todas` (historial del sistema), `DELETE /solicitudes/admin/:id` y `GET /admin/usuarios`. Solo la cuenta principal (`ADMINISTRADOR_PRINCIPAL`) puede cambiar roles con `PATCH /admin/usuarios/:correo/rol`; los demás administradores reciben `403`. Las solicitudes ya no tienen aprobación.
- Correo: `MailService` (nodemailer) usa `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER` y `SMTP_PASS` desde `backend/.env`. Si faltan, el backend no arranca. Las pruebas e2e mockean `MailService` con `overrideProvider` para no enviar correos reales.
- Manuales: los PDF viven en `backend/archivos/manuales/`. El controlador los resuelve con `carpetaArchivos()` (basada en `import.meta.dirname`), así que la ruta funciona desde `src/` y `dist/`.
- Frontend: `src/api/` contiene las llamadas HTTP y `src/pages/` las pantallas. `App.tsx` decide entre login y la pantalla de inicio.

## Arquitectura del backend

- `src/main.ts` crea la app desde `AppModule` y escucha en `PORT` (3000 por defecto).
- `src/app.module.ts` configura TypeORM con `better-sqlite3`, `autoLoadEntities: true` y `synchronize: true`. El esquema se crea y se modifica al arrancar, sin migraciones. Cuando el esquema cambie de forma incompatible, habrá que decidir si se añaden migraciones.
- La ruta de la base de datos se resuelve como `process.cwd()/../SLQLITE/data/bitacora.sqlite`. Por eso el backend debe arrancarse desde `backend/`.
- **Turso:** con `TURSO_DATABASE_URL` (y `TURSO_AUTH_TOKEN`) el backend se conecta a Turso en lugar del archivo local (`src/base-de-datos/opciones-base-de-datos.ts`): sigue siendo `type: 'better-sqlite3'`, pero con `driver` = `conectorTurso` (paquete `libsql`, misma API que better-sqlite3) y `database: ':memory:'` solo como etiqueta. La conexión va envuelta en `ConexionTurso` (`src/base-de-datos/conexion-turso.ts`): Turso cierra el stream remoto tras un rato sin uso (error `stream not found`), así que se reabre tras 5 s de inactividad y, si aun así expira, se reabre y se repite la operación una vez (nunca dentro de una transacción). `DB_SINCRONIZAR=false` apaga `synchronize`. Despliegue en Vercel con Root Directory `backend` (detección de NestJS sin configuración, entrada `src/main.ts`); El backend es ESM porque NestJS 12 es solo ESM y Vercel arranca las funciones con `--no-experimental-require-module`: un backend CommonJS falla allí con `ERR_REQUIRE_ESM` en cualquier versión de Node (se reproduce con `node --no-experimental-require-module dist/main.js`). `backend/package.json` fija `engines.node` en `24.x`. `backend/vercel.json` no lleva `functions` (Vercel rechaza `src/main.ts` como clave: solo admite rutas de `api/`); la carpeta `archivos/` entra en la función por la ruta fija de `carpetaArchivos()` y el binario de libsql porque `opciones-base-de-datos.ts` carga `@libsql/linux-x64-gnu` con `createRequire`. Las rutas a `backend/archivos` se obtienen con `carpetaArchivos()` (`src/archivos.ts`), no con `__dirname` directo. `test/turso-conexion.e2e-spec.ts` prueba TypeORM con libsql sobre un archivo temporal.
- Los módulos de funcionalidad siguen el patrón de Nest: `*.entity.ts`, `*.service.ts` (repositorios con `@InjectRepository`), `*.controller.ts` (rutas y validación) y `*.module.ts` (`TypeOrmModule.forFeature`).
- La validación se hace a mano en los controladores. No hay DTOs ni `ValidationPipe` configurados.

## Convenciones

- Las pruebas unitarias van junto al código (`*.spec.ts`, según `jest.config.ts`). Las e2e van en `backend/test/` (`*.e2e-spec.ts`, según `test/jest-e2e.json`).
- El linter es oxlint con verificación de tipos. `typescript/no-floating-promises` es un error. Por eso `main.ts` usa `void bootstrap()`.

## Flujo de trabajo obligatorio

- **Ramas por feature:** cada funcionalidad nueva va en su propia rama (`feature/<nombre>`) creada desde la rama base actual. Las correcciones de configuración van en `chore/<nombre>`.
- **Commits:** comitear al terminar cada feature. Usar mensajes en español, con la línea `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>` al final.
- **No hacer `push` ni `merge`.** Esto lo decide el usuario.
- **`readme.md`:** actualizarlo en cada feature con la sección "Funcionalidades implementadas", describiendo lo que ya funciona. No borrar la especificación original.
- **`package.json`:** instalar los paquetes con `npm install <paquete>` en el proyecto correspondiente (`backend/` o `FRONTEND/`), para que el `package.json` y el lockfile se actualicen. El SDK de ArcGIS va en `FRONTEND/`.
- **Archivos sin commitear:** al hacer commit, agregar rutas explícitas. No usar `git add -A`, porque incluiría `claude-skills/` (repositorio anidado).
