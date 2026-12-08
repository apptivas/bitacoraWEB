BUENOOOOOOOOOOO
PROYECTO BITACORA DE ELEMENTOS DE LA RED ELECTRICA

## Funcionalidades implementadas

Esta sección se actualiza con cada feature terminada. La especificación original sigue más abajo.

- **Sistema de diseño (frontend):** paleta de blanco, azul marino claro y naranja pastel, sin degradados, y tipografía Satoshi variable (Fontshare, `FRONTEND/src/fonts/Satoshi-Variable.woff2`). El logotipo de la barra superior y el botón **Volver** (flecha, arriba a la derecha, en toda pantalla que no sea el mapa) llevan al inicio, que es el mapa principal. Al iniciar sesión (no al recargar con la sesión guardada) aparece una ventana modal centrada con el aviso "Seleccione el área donde van a ir destinados los elementos"; se cierra con su botón, con Escape, al hacer clic fuera o sola a los 5 segundos (`components/AvisoInicial.tsx`). Las tablas del historial ("Mis solicitudes" y "Todas las solicitudes del sistema") muestran 10 solicitudes por página, con resumen "Mostrando 1–10 de N" y botones Anterior, números y Siguiente (`components/Paginacion.tsx`). El área de trabajo solo se puede marcar desde el zoom 16 (`ZOOM_MINIMO_PARA_MARCAR` en `MapaSolicitud.tsx`): más lejos el botón Marcar queda deshabilitado, el mapa avisa, y alejarse por debajo de 16 mientras se marca termina el modo de marcar.
- **Descargar GBD según el rol:** solo las cuentas con rol **usuario** reciben el enlace por correo al pulsar "Descargar GBD". A un **administrador** ese mismo botón le abre el apartado "Enlace de la GBD", donde lo descarga directamente con el botón **Descargar GBD** y puede cargar un enlace nuevo; no recibe correo (`POST /gbd/enlace` le responde 403).
- **Enlace de la GBD editable (solo administrador):** el enlace que se envía por correo con "Descargar GBD" lo ve y lo cambia solo un administrador, en Administración > Enlace de la GBD. `GET` y `PUT /gbd/enlace` (403 para usuarios comunes); solo acepta direcciones https; se guarda en la tabla `gbd_enlace` con quién y cuándo lo cambió. Prioridad: el guardado por el administrador, luego `GBD_ENLACE` del `.env` y al final el enlace por defecto.
- **Tipos de transformador:** el catálogo de Transformadores tiene el grupo **Tipos** con 12 opciones (bancos de 2 y 3 transformadores, padmounted monofásico y trifásico, y transformador monofásico y trifásico, en cabina, en poste o exterior). Es obligatorio al solicitar un transformador. Las bases existentes reciben los grupos nuevos del catálogo inicial al arrancar el servidor, sin duplicar los que el administrador ya creó.
- **Área de trabajo opcional:** una solicitud se puede enviar sin marcar el área en el mapa. Con 1 o 2 puntos marcados (no forman un área) el formulario avisa y la solicitud se envía sin área. Donde no hay área (historial, correo y reporte PDF) se lee "Sin área marcada".
- **Correos con diseño:** todos los correos al usuario (códigos asignados, solicitud anulada, verificación, recuperación y cambio de contraseña, bienvenida, invitación y enlace de la GBD) salen en HTML con el logotipo de ELECGALAPAGOS S.A. (`backend/archivos/logo-elecgalapagos.png`, incrustado como adjunto `cid`) y el texto plano como respaldo. El correo de códigos organiza los datos de la solicitud (número, fecha, proyecto, solicitante, motivo, total) y, por cada tipo de elemento, los datos del elemento y la tabla de códigos asignados, con las especificaciones de marcado al final. Todo texto escrito por el usuario se escapa. Diseño en `backend/src/mail/correo-html.ts`.
- **Reporte PDF con diseño:** el reporte de la solicitud (descarga y adjunto del correo) lleva el logotipo de ELECGALAPAGOS S.A., el número de solicitud destacado y pie con paginación en todas las páginas. Organiza los datos de la solicitud y, por cada tipo de elemento, los datos del elemento y una cuadrícula de códigos asignados (1, 2 o 3 columnas según la cantidad), la ubicación con el mapa, la tabla de coordenadas y las especificaciones de marcado en recuadros. Los títulos no quedan separados de su contenido al cambiar de página. Diseño en `backend/src/comprobante/comprobante-pdf.ts`.
  - Los tokens (colores, espacios, radios, sombras y fuentes) están en `FRONTEND/src/tokens.css` y salen del sistema de diseño publicado como artefacto. `index.css` lo importa y conserva los nombres antiguos de las variables (`--azul`, `--texto`, `--borde`…) apuntando a los tokens, así que las hojas de cada pantalla se pintan con la misma paleta.
  - Acciones principales en azul marino (`--primary`), resaltes en naranja pastel (`--accent`), bordes de control con contraste 3:1 y anillo de foco sólido.
  - Pantalla de ingreso y barra superior con el logotipo de ElecGalápagos (`FRONTEND/src/assets/logo-elecgalapagos.png`, con fondo transparente). Los iconos son SVG de contorno (`components/Iconos.tsx`); ya no hay emojis ni glifos como iconos.
  - El mapa conserva los colores de su simbología (marcador y áreas en verde).
  - Barra superior con el título centrado ("ETIQUETADO DE ELEMENTOS ELECTRICOS"); el logotipo lleva al mapa principal (ya no hay opción "Mapa Principal" en la barra lateral). La barra lateral se contrae a una columna de iconos con el botón de la parte superior (el estado se guarda en `localStorage`, clave `bitacora.menuLateral`) y cada opción lleva su icono. La pantalla de ingreso muestra el crédito "Creado por Fernando H. · Jefatura de Geomática".

- **Base del backend (NestJS + TypeORM + SQLite):** la API arranca desde `backend/` y guarda los datos en `SLQLITE/data/bitacora.sqlite`. El esquema se crea automáticamente al iniciar. La conexión TypeORM ↔ SQLite se verifica con `npm run test:e2e` (prueba en base en memoria).
- **Login y registro:**
  - `POST /auth/registro` (paso 1) y `POST /auth/registro/confirmar` (paso 2): crean una cuenta. El correo debe terminar en `@elecgalapagos.com.ec`; el paso 1 envía el código de verificación y el paso 2, con el código y la contraseña, habilita la cuenta. Responde `409` si el correo ya existe.
  - `POST /auth/login`: inicia sesión y devuelve un token JWT válido por 8 horas. Responde `401` con un mensaje genérico si el correo o la contraseña no coinciden.
  - `GET /auth/perfil`: devuelve el correo y el rol del usuario autenticado. Requiere el encabezado `Authorization: Bearer <token>`.
  - Las contraseñas se guardan con scrypt, nunca en texto plano.
  - Acceso público y privado: la página de inicio solo muestra el ingreso y el registro. Toda la parte de consultas y solicitudes requiere sesión. Con la restricción activa, solo entran correos `@elecgalapagos.com.ec`; las demás cuentas reciben `403`, incluso si tienen un token emitido antes.
  - Protección anti-bots: el registro y el inicio de sesión exigen una verificación de Cloudflare Turnstile. Sin un token válido, el servidor responde `400`: no crea la cuenta ni abre la sesión. Al iniciar sesión la verificación se revisa antes que la contraseña, así un bot no sabe si acertó; tras un intento fallido el widget se reinicia porque cada token sirve una sola vez. La clave pública llega al formulario por `GET /auth/configuracion`; la secreta solo vive en `backend/.env`.
  - Al crear una cuenta se envía un correo de bienvenida al usuario, con un resumen de lo que puede hacer en el sistema. El correo no incluye la contraseña. Si el envío falla, la cuenta se crea igual y el error queda en el log.
  - En el frontend, la pantalla de ingreso permite iniciar sesión o crear una cuenta. Después de ingresar se muestra una pantalla de bienvenida con el correo y el botón para cerrar sesión.
- **Módulo `arreglos` (prueba técnica):**
  - `POST /arreglos`: guarda un arreglo de números. Responde `400` si el cuerpo no es un arreglo de números finitos.
  - `GET /arreglos`: lista los arreglos guardados, ordenados por id.

- **Catálogo de materiales** (la bodega y el inventario ya no existen; el sistema solo registra solicitudes):
  - El catálogo está en la base de datos (tablas `catalogo_categorias`, `catalogo_grupos` y `catalogo_opciones`). La primera vez que arranca el sistema carga la clasificación inicial de `backend/src/catalogo/catalogo-inicial.ts`; después, la base manda.
  - Estructura: categoría → grupos → opciones. Clasificación inicial: postes (Altura: 12 m, 9 m; Material: hormigón, fibra de vidrio, madera, metálico), transformadores (Fases: monofásico, trifásico; Capacidad: 20 opciones que dependen de la fase, ver abajo), pozos (Tapa: de metal, de hormigón) y gabinetes (sin grupos todavía).
  - Un tipo de material combina una opción de cada grupo (por ejemplo, poste de 12 m de madera). Al solicitar, la subcategoría se guarda con las opciones separadas por coma (`12m,madera`).
  - Son obligatorios: cada grupo con opciones activas debe tener una. El backend responde `400` indicando cuál falta. Solo se acepta una opción por grupo.
  - Los correos muestran la categoría y la subcategoría con sus etiquetas ("Postes (12 m · Madera)"), no con el valor interno.
  - Regla del filtro: las categorías se combinan con O; dentro de un grupo (Material), las opciones se combinan con O; entre grupos distintos (Altura y Material), con Y. Los filtros son opcionales.
  - **Opciones que dependen de otro grupo (capacidad de los transformadores según su fase):** un grupo puede depender de otro grupo de su categoría, y cada una de sus opciones indica a cuáles opciones de ese grupo aplica. Así el monofásico y el trifásico tienen cada uno sus capacidades:
    - Monofásicos: 5, 10, 15, 25, 37.5, 50, 75 y 100 kVA. Trifásicos: 15, 30, 45, 75, 112.5, 150, 225, 300, 500, 750, 1000, 1500, 2000, 2500 kVA. 15 y 75 kVA existen en los dos: son **una sola opción** que aplica a las dos fases (el valor de una opción es único en todo el catálogo).
    - **Solicitar:** la capacidad está bloqueada ("Elige primero Fases") hasta elegir la fase, y solo ofrece las capacidades de esa fase. Al cambiar la fase se conserva la capacidad si también le corresponde (por ejemplo 15 kVA) y se borra si no. La capacidad sigue siendo obligatoria; si a una opción no le corresponde ninguna capacidad, ese grupo no se pide.
    - **Consultas → Catálogo:** hay un tipo por cada combinación que existe (8 monofásicos y 14 trifásicos, sin combinaciones imposibles como "Monofásico · 300 kVA"). En el filtro, sin fase elegida se ven todas las capacidades; con fase elegida, solo las suyas, y al cambiar la fase se quitan de la selección las que ya no le corresponden. Elegir 15 kVA sin fase muestra los dos tipos.
    - **El servidor valida lo mismo** (`validarSubcategoriaEn`): rechaza una capacidad que no existe para la fase ("Capacidad \"300 kVA\" no está disponible para Fases \"Monofásico\".") y pide primero la fase si falta.
    - **Administración:** al agregar un grupo hay un selector opcional "Depende de" con los demás grupos activos de la categoría; al agregar una opción de un grupo dependiente se marcan las opciones de las que depende en "Aplica a (…)" (al menos una; las marcas se conservan para agregar varias seguidas). La lista muestra "depende de Fases" y "aplica a Monofásico, Trifásico". La dependencia se define al crear el grupo (no se cambia después) y el grupo del que se depende queda siempre antes. Si ese grupo se quita, el dependiente funciona como independiente.
    - Los datos reales se cargaron con un script puntual (respaldo `SLQLITE/data/bitacora-antes-capacidad.sqlite`): en tu catálogo el grupo de fases activo es "Tipos" (Monofasicos / Trifasicos), no "Fases", que está quitado, y de ese grupo depende "Capacidad". Las solicitudes anteriores de transformadores (solo con la fase) se conservan como estaban.
  - **Administración del catálogo (solo administradores, menú ADMINISTRACIÓN → Catálogo de materiales):** agregar categorías (nombre, prefijo, dígitos y número inicial de sus códigos), agregar grupos (solo el nombre) y agregar opciones (solo el nombre). **La clave de la categoría, la del grupo y el valor de la opción no se escriben: el sistema las genera a partir del nombre** (sin tildes, en minúsculas y con guion bajo: "Tapa de metal" -> `tapa_de_metal`; si ya existe, se le agrega un número: `rojo`, `rojo_2`). Son los identificadores que se guardan en las solicitudes (la clave de la categoría y los valores de las opciones, separados por coma: `12m,madera`) y por eso no se muestran ni se editan. No puede haber dos activos con el mismo nombre (sin importar tildes ni mayúsculas): dos categorías, dos grupos de una categoría o dos opciones de un grupo; un nombre desactivado sí se puede volver a agregar, con otro valor. El servidor sigue aceptando una clave o un valor escritos a mano en la API, que se valida como siempre. Quitar no borra: lo quitado deja de ofrecerse, pero las solicitudes existentes lo siguen mostrando. El prefijo de cada categoría es único, para que los códigos no se mezclen. Endpoints: `GET /catalogo` (usuarios), `GET /catalogo/administracion`, `POST /catalogo/categorias`, `POST /catalogo/categorias/:clave/grupos`, `POST /catalogo/grupos/:id/opciones` y `DELETE /catalogo/categorias/:clave`, `DELETE /catalogo/grupos/:id`, `DELETE /catalogo/opciones/:id`.
  - Las categorías nuevas reciben códigos con su propia numeración (prefijo, dígitos y número inicial definidos por el administrador). Postes, pozos, transformadores y gabinetes conservan la del Excel.
  - En el frontend, la pantalla "Catálogo" muestra los tipos de material en una tabla, con búsqueda por texto y filtro de categorías y subcategorías (casillas que se pueden combinar). El panel de detalle tiene el botón "Solicitar", que abre el formulario con la categoría y la subcategoría ya elegidas.
  - El catálogo se arma con las categorías definidas en el frontend (`FRONTEND/src/api/catalogo.ts`) y el backend las valida en `backend/src/catalogo/catalogo.ts`.

- **Solicitud de códigos:**
  - Cada unidad pedida es una fila con su propio código. Todas las unidades de una misma solicitud comparten el número (`SOL-0005`). Eliminar se hace por unidad, buscando el código serial en el historial del sistema (solo administradores).
  - `POST /solicitudes`: registra una solicitud de códigos para postes, transformadores, gabinetes o pozos. Indica el motivo (`detalles`), la lista `elementos` y la ubicación (el área marcada en el mapa, opcional por ahora). Cada elemento lleva categoría, subcategoría y cantidad (1 a 1000): una misma solicitud puede pedir varios tipos de elemento (hasta 20 tipos, sin repetir el mismo tipo, y hasta 1000 unidades en total) y todas sus unidades comparten el número de solicitud. Los campos `categoria`, `subcategoria` y `cantidad` sueltos equivalen a una solicitud de un solo tipo. Ya no se piden isla ni destino: el mapa orienta la ubicación.
  - `GET /solicitudes`: lista solo las solicitudes del usuario que consulta.
  - En el frontend, la pantalla "Solicitar códigos" tiene el formulario y la lista "Mis solicitudes".
  - Al crear una solicitud se envía un correo a la dirección del administrador (`CORREO_ADMINISTRADOR` en `solicitudes.service.ts`).
  - Los correos salen por SMTP. Las credenciales van en `backend/.env` (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`) y ese archivo no se versiona.
  - Las solicitudes no tienen aprobación ni rechazo: el usuario solo la crea y queda registrada.
- **Eliminar solicitudes (solo rol `admin`, desde el historial):**
  - `GET /solicitudes/todas` es solo para administradores (un usuario común recibe `403`). Cada solicitud incluye `puedeEliminar`, que es `true` solo en la más reciente de cada tipo. En el frontend, el historial del sistema aparece solo para administradores; los usuarios comunes ven solo sus propias solicitudes.
  - `DELETE /solicitudes/admin/:id`: elimina una solicitud, pero solo si es la más reciente de su tipo de material (poste, transformador, gabinete o pozo). Si no lo es, responde `409`. Un usuario común recibe `403`.
  - En el frontend, la pestaña "Administración" aparece solo para administradores. Permite filtrar por tipo de material y eliminar con confirmación.
- **Manual de etiquetado:**
  - `GET /manuales/etiquetado`: descarga en PDF el manual "Manual de etiquetado de nuevos elementos" (GD.GG.851.MG.02, versión 01, 2023). Requiere sesión.
  - El PDF se guarda en `backend/archivos/manuales/`.

- **Navegación (menús desplegables):**
  - CONSULTAS: Catálogo (tipos de material) e Historial de solicitudes (solicitudes propias).
  - SOLICITUDES: Solicitar elementos (formulario y manual).
  - ADMINISTRACIÓN (solo administradores): Administradores y cuentas. Los administradores eliminan solicitudes desde el historial.
- **Administrador principal y gestión de administradores:**
  - La cuenta configurada en `ADMINISTRADOR_PRINCIPAL` (en `backend/.env`) se crea como administradora, puede entrar aunque su dominio no sea institucional y no puede perder ese rol.
  - Los administradores ven la lista de cuentas (`GET /admin/usuarios`), y cada cuenta indica `puedeCambiarRol`.
  - Solo la cuenta principal puede dar o quitar el rol de administrador (`PATCH /admin/usuarios/:correo/rol`). Otros administradores reciben `403`.
  - Las cuentas con rol de administrador entran al sistema aunque no tengan dominio institucional.
  - **Restablecer contraseña:** en "Administradores y cuentas", cada cuenta activa tiene el botón "Restablecer contraseña" (`POST /admin/usuarios/:correo/restablecer-clave`). Tras confirmar, el sistema genera una contraseña temporal, anula cualquier código de recuperación pendiente, se la envía al correo del usuario y se la muestra al administrador **una sola vez**, con botón para copiarla, por si debe dársela por otro medio. El usuario entra con ella y, si quiere una propia, usa "¿Olvidaste tu contraseña?". No se puede restablecer la propia contraseña, la de la cuenta principal ni, salvo la principal, la de otro administrador; tampoco las cuentas pendientes o deshabilitadas. Se reemplazó la antigua función "Crear usuario".
  - **Deshabilitar y habilitar cuentas:** cada cuenta muestra su estado (Activa, Deshabilitada o Pendiente de activación) y un botón "Deshabilitar cuenta" (con confirmación) o "Habilitar cuenta" (`PATCH /admin/usuarios/:correo/habilitada` con `{habilitada: boolean}`). Una cuenta deshabilitada no puede ingresar (con su contraseña correcta recibe un aviso de que está deshabilitada), no recibe códigos de recuperación ni puede activarse, y **su sesión abierta se corta al instante**: el guardián consulta la cuenta en cada petición, así que también dejan de servir los tokens de cuentas borradas y el rol es siempre el vigente. Reglas: nadie puede deshabilitar su propia cuenta, la cuenta principal no se puede deshabilitar, y a otro administrador solo lo deshabilita (o habilita) la principal. El servidor indica en cada cuenta `puedeDeshabilitar`. Los datos no se borran: al habilitarla de nuevo todo sigue como estaba.

- **Mapa (Galápagos):** el área donde se usarán los materiales se marca en el **mapa principal**. Arriba a la derecha, debajo del buscador, hay una lista de botones con iconos: **Marcar** (lápiz; cada clic agrega un punto, y se activa y se desactiva con el mismo botón), **Deshacer** (flecha; quita el último punto), **Borrar** (bote de basura; quita toda el área) y **Solicitar** (avión de papel; se habilita con 3 puntos o más y lleva al formulario de solicitud con el área ya marcada). Cada botón tiene su nombre como etiqueta accesible y como descripción al pasar el cursor. Con el área formada (3 puntos o más), sus puntos se arrastran para acomodarlos. Se guarda la latitud y longitud de cada punto en el campo `poligono` (`null` si no se marcó; el área es opcional).
  - Minimapa: el formulario de solicitud muestra el área marcada en un minimapa que solo dibuja esa área (sin leyenda, filtros ni capas de la red, y sin dejar marcar puntos). Un botón lleva de vuelta al mapa principal para cambiarla. Al registrar la solicitud, el área marcada se limpia.
  - Motor: ArcGIS Maps SDK for JavaScript (`@arcgis/core`), como el visor de Geomática. Sin mapa de calles: solo se ve la costa de las islas, las manzanas de la ciudad (capa Manzanas) y, encima, las capas de la red. La costa sale del fondo vectorial de Esri usando solo sus capas de tierra, agua, costa y muelles (`crearCapaDeCosta`), pintadas con los colores del mapa y sin pedir clave. Si ese fondo no responde, se usa la silueta de la capa de provincias de Geomática, que es menos precisa.
  - Capas visibles: redes de media y baja tensión (aéreas y subterráneas), postes, transformadores de distribución y pozos. El resto de capas del servicio no aparece. Las capas Punto de Carga, Luminaria, Seccionador Cuchilla, Seccionador Fusible, Puesto Protección Dinámico, Puntos Misceláneos y Estructura a Nivel se quitaron del sistema: el backend ya no las incluye en su lista de capas (`CAPAS_GIS`), por lo que no salen en el mapa, en la leyenda ni en Administración → Cambiar simbología, y sus rutas responden que la capa no existe. Los datos se piden directo al servicio de Geomática ("RED PROVINCIAL 2026"), con su simbología y su escala mínima.
  - Tramos sin alimentador: el servicio de Geomática da un color a cada uno de 15 alimentadores y no tiene símbolo por defecto, así que los tramos con el alimentador vacío (o el 19BAL50T01) no se dibujaban y quedaban calles sin red (2.243 tramos: 1.083 de baja tensión aérea, 547 subterránea, 460 de media tensión aérea y 153 subterránea). El mapa les pone un símbolo por defecto gris (`#7b8794`) con el mismo grosor que el resto de la red. La leyenda de las cuatro redes tiene la entrada "Sin alimentador" (gris, al final de la lista), que se puede marcar y desmarcar como las demás: el backend la agrega a la simbología (`VALOR_SIN_ALIMENTADOR`) y el filtro pide los tramos con `ALIMENTADORID IS NULL OR ALIMENTADORID NOT IN (los alimentadores de la leyenda)`. La imagen del área del reporte PDF también los dibuja en gris (ver "Imagen del área de trabajo").
  - Pozos: son el subtipo Pozo de la capa Estructura Subterránea (que también trae las cámaras). Se muestran desde el zoom 18 (el servicio de Geomática solo los dibuja desde 1:1.500, zoom 19; el mapa cambia ese límite a 1:2.500) y con un icono un poco más chico que el de los postes: mide el 49 % del lado mayor del icono de los postes (con los iconos propios de 28 px de hoy, unos 10 puntos; sin iconos propios, 8 puntos) y nunca menos de 8 puntos (regla en `FRONTEND/src/api/tamanoIconos.ts`). Va dibujado debajo de los postes y transformadores para no taparlos. Si el administrador asigna un icono propio a los pozos en Cambiar simbología, se usa ese, con su tamaño. No tienen ventana de detalles. Antes esta capa no se mostraba en el mapa.
  - Baja tensión sin acometidas ni bajantes: en las redes de baja tensión (aéreas y subterráneas) no se muestran los tramos con subtipo Acometida (7, 8 y 9: los cables que bajan del poste a las casas) ni Bajante (4, 5 y 6: los que bajan a las luminarias). El servicio de Geomática los distingue por el campo `SUBTIPO` y el mapa los excluye con `SUBTIPO IS NULL OR SUBTIPO NOT IN (4, 5, 6, 7, 8, 9)`. La misma regla se aplica a la imagen del área del reporte PDF. Los tramos de red principal (subtipos 1, 2 y 3) siguen visibles.
  - Verificar el correo al crear la cuenta: en "Crear cuenta" primero se escribe el correo institucional (con la verificación de seguridad de Cloudflare) y el sistema envía un código de 6 dígitos a ese correo; con el código se elige la contraseña y recién entonces se habilita la cuenta y se abre la sesión. Mientras no se verifica, la cuenta existe pero no tiene contraseña y no puede ingresar (el ingreso avisa que debe verificar su correo desde "Crear cuenta"), y no aparece en la lista de cuentas de administración. El código vence a los 15 minutos, sirve una sola vez, admite 5 intentos y no se reenvía antes de un minuto; se guarda cifrado. Si el correo no se puede enviar se avisa y se puede intentar de nuevo enseguida. Rutas: `POST /auth/registro` (paso 1) y `POST /auth/registro/confirmar` (paso 2). Las cuentas creadas antes de este cambio siguen habilitadas.
  - Reglas de la contraseña nueva (al crear la cuenta y al recuperarla): de 8 a 16 caracteres, solo letras y números; se permiten mayúsculas, minúsculas y dígitos, y no símbolos, espacios ni tildes. Lo valida el servidor (`claveNuevaValida` en `backend/src/auth/clave.ts`) y la pantalla (`FRONTEND/src/api/reglasClave.ts`), y los campos de contraseña nueva no admiten más de 16 caracteres. Al iniciar sesión no se aplican, para que entren las cuentas que ya tenían otra contraseña.
  - Textos de ayuda del ingreso: en "Iniciar sesión" y en "Crear cuenta", el campo de correo muestra `MiCorreo@elecgalapagos.com.ec` y el de contraseña `ingresar contraseña`.
  - Recuperar la contraseña: en el ingreso, "¿Olvidaste tu contraseña?" pide el correo de la cuenta y le envía un código de 6 dígitos; con el código y una contraseña nueva (de 8 a 16 letras y números, repetida) se cambia la contraseña y se vuelve al ingreso. La pantalla no tiene botones para pedir otro código, cambiar el correo ni volver: las pestañas "Iniciar sesión" y "Crear cuenta" siguen a la vista y son la salida (para pedir otro código se vuelve a empezar desde "¿Olvidaste tu contraseña?"). El campo del código dice "ingresar código que se envió al correo". El código vence a los 15 minutos, sirve una sola vez, admite 5 intentos y no se envía otro antes de un minuto; se guarda cifrado (scrypt) en la tabla `usuarios`. La respuesta es la misma exista o no la cuenta, y las cuentas sin acceso al sistema (otro dominio) no reciben código. Al cambiar la contraseña llega un correo de aviso. Rutas públicas: `POST /auth/recuperar` y `POST /auth/restablecer`. Las sesiones ya iniciadas siguen vigentes hasta que expiren (8 horas).
  - Visualizar áreas de trabajo (Consultas): todos los usuarios y el administrador ven las áreas de trabajo de todo el sistema, no solo las propias (`GET /solicitudes/areas`, que trae de cada área quién la solicitó: correo y nombre). En la parte superior central del mapa hay un filtro compacto, en una sola fila (en ventanas estrechas baja debajo del buscador para no taparlo), con "Desde" y "Hasta" (fechas, incluyendo los días indicados) y "Usuario" (lista de quienes tienen áreas). Cada parámetro funciona por separado y se pueden aplicar todos a la vez: el mapa dibuja solo las áreas que cumplen. Muestra cuántas se ven ("Mostrando 2 de 4 áreas"), avisa si "Desde" es posterior a "Hasta" y "Limpiar filtros" lo deja todo como estaba; al volver a abrir la vista empieza sin filtro. El panel de un área muestra al solicitante con su nombre y correo.
  - Descargar GBD: la barra lateral tiene, debajo de Contacto, el botón "Descargar GBD" (para cualquier usuario con sesión). Al pulsarlo, el sistema envía al **correo de la cuenta** un mensaje con el enlace de descarga de la GBD (archivo compartido en Google Drive); el enlace no se muestra en pantalla y no se puede pedir para otro correo (`POST /gbd/enlace`, sin destinatario). Debajo del botón sale el resultado ("Te enviamos el enlace de la GBD a ...") o el error. Para no llenar el buzón, no se envía otro correo a la misma cuenta antes de un minuto (responde 429 con un aviso); si el correo no se puede enviar, responde 503 y se puede intentar de nuevo enseguida. El enlace está en `backend/src/gbd/gbd.service.ts` (`ENLACE_GBD_POR_DEFECTO`) y se puede cambiar con la variable `GBD_ENLACE` en `backend/.env`, sin tocar el código.
  - Contacto: la barra lateral tiene la opción "Contacto" (visible para todos los usuarios) con los datos para comunicarse con el administrador en caso de problemas: Ing. Xavier Flores, Jefe de Geomática; correo xavier.flores@elecgalapagos.com.ec y teléfono +593 99 882 1783, como enlaces que abren el correo y la llamada. Los datos se guardan en la base de datos (tabla `contacto`, una sola fila) y cualquier usuario con sesión los ve (`GET /contacto`). Un **administrador** ve el botón "Editar contacto" y cambia el nombre, la descripción (por ejemplo su cargo; puede quedar vacía), el correo y el teléfono (`PUT /contacto`; un usuario común recibe 403). Nombre, correo y teléfono son obligatorios; el teléfono lleva de 7 a 15 dígitos, con espacios, guiones o paréntesis y un + al inicio si tiene código de país. La primera vez, la tabla se llena con los datos iniciales (Ing. Xavier Flores, Jefe de Geomática).
  - Seguir con la solicitud después de marcar el área: lo escrito en el formulario de Solicitar elementos se conserva mientras se marca el área en el mapa principal (el borrador lo guarda `InicioPage`; se descarta al enviar la solicitud o al empezar otra desde el catálogo). Cuando se llega al mapa desde el formulario y el área ya tiene 3 puntos o más, aparece el botón "Seguir con la solicitud" abajo al centro, que vuelve al formulario con todo lo escrito y el área. El botón Solicitar de la barra de marcado hace lo mismo.
  - Nombre del proyecto y nombre del solicitante: el formulario de Solicitar elementos pide ambos (obligatorios, hasta 150 caracteres). Se guardan en las columnas `proyecto` y `nombreSolicitante` de `solicitudes` (vacías en las solicitudes anteriores), salen en el correo al solicitante, en el correo al administrador y en el reporte PDF (con el correo de la cuenta aparte), en la columna Proyecto del historial y en el panel del área de trabajo.
  - Símbolos: no cambian de tamaño con el zoom, así los postes y transformadores conservan su proporción y aspecto en cualquier nivel. Los iconos que asigna el administrador se dibujan a su tamaño real de imagen (constante `PUNTOS_POR_PIXEL` en `MapaSolicitud.tsx`), sin ampliarlos ni deformarlos. Las líneas de las redes sí se adaptan al zoom: 3 pt en el zoom 11 y 1 pt en el 19, más finas cuanto más se acerca (`grosorDeRedes`).
  - Vista inicial: al entrar, la pantalla principal abre siempre en el zoom 9, centrada en el archipiélago. En una pantalla grande se ven todas las islas (menos Darwin y Wolf, muy al norte); en una pequeña las del borde quedan cortadas y se ven moviendo el mapa. El mapa del formulario de solicitud abre en Santa Cruz (zoom 11).
  - Buscador: en la pantalla principal, arriba a la derecha del mapa, se busca un código serial (código del poste o número del transformador). La búsqueda es exacta y, si no hay resultado, por coincidencia parcial desde 3 caracteres; con varias coincidencias se elige de una lista. Al elegir, el mapa se acerca al elemento (zoom 19) y lo marca con un aro rojo y su código. Un clic en cualquier otra parte del mapa quita la marca. Consulta directo al servicio de Geomática.
  - Etiquetas: la única etiqueta es el código del poste (`CODIGOELEMENTO`).
  - Detalles: al hacer clic en un poste o un transformador se abre una ventana con sus datos (código serial, tipo, estructura, parroquia, potencia, voltaje, alimentador). Solo los postes y los transformadores tienen ventana de detalles; las redes de baja y media tensión y las demás capas no abren ninguna al hacer clic.
  - Leyenda: permite encender o apagar cada capa y filtrar por tipo; el filtro se aplica en el servicio.
  - `GET /mapa/simbologia` y `GET /mapa/simbologia-personal` (iconos del administrador) siguen pasando por el backend y requieren sesión; `GET /mapa/capas` lista las capas.
  - El reporte PDF y la tabla del historial muestran el área como número de puntos; el reporte lista cada punto con su latitud y longitud.
- **Reporte PDF de una solicitud:** un PDF por número de solicitud (antes se llamaba comprobante; el archivo es `reporte-SOL-0005.pdf`), con todas sus unidades. Incluye número, fecha (solo el día, sin la hora de la solicitud), solicitante, categoría y subcategoría, cantidad, motivo, coordenadas (por marcar en el mapa hasta que exista), la lista de códigos y las especificaciones de marcado de la categoría.
  - **Imagen del área de trabajo:** si la solicitud tiene área marcada, el reporte incluye, en la sección de ubicación, un mapa de la zona con el área dibujada encima y sus puntos numerados. El fondo, solo las manzanas, se pide al servicio de mapas de Geomática (`ImagenAreaService`, servicio MapServer a 192 dpi). Encima se dibujan, en el PDF (`backend/src/comprobante/elementos-pdf.ts`): primero las **redes de baja y media tensión** (aéreas y subterráneas) y luego los **postes y transformadores de la zona, cada uno con su icono y su código al lado** (los transformadores con el código en rojo). Se dibujan en el reporte y no en el servicio porque este no pinta los tramos sin alimentador y sus iconos salen como letras sueltas. Las redes se consultan al servicio de Geomática, sin acometidas ni bajantes en baja tensión (igual que en el mapa): la media tensión va en línea gruesa y la baja tensión en línea fina, las subterráneas discontinuas, cada tramo con el color de su alimentador y en gris los que no tienen alimentador. Se dibujan como máximo 4.000 tramos y, si no se pueden consultar, el reporte sale sin ellas. Debajo de la imagen, una nota explica las líneas. Los iconos son los de Geomática, o el icono propio que el administrador asignó en Cambiar simbología (PNG o JPEG; un GIF no se puede dibujar en el PDF y se usa el de Geomática); si un elemento no tiene un icono que se pueda dibujar, sale como un punto de color. Los códigos se colocan a la derecha, izquierda, arriba o abajo del icono, la primera posición libre, sin encimarse entre sí ni tapar los números de los vértices; si no hay lugar, ese código se omite (el icono siempre se dibuja). Se dibujan como máximo 400 elementos (primero los transformadores). Si no se pueden consultar los elementos, la imagen sale igual, sin ellos. La zona abarca el área con un margen, y una zona muy pequeña se amplía hasta unos 130 m para que se vea el entorno. Las imágenes ya pedidas se guardan en memoria. Si el servicio de Geomática no responde (20 s), el reporte se genera igual, sin imagen. Sin área marcada no hay imagen ("Sin área marcada").
  - **Adjunto en el correo:** el correo que recibe el solicitante al registrar la solicitud lleva el reporte PDF adjunto (`reporte-SOL-0005.pdf`), así que se puede descargar desde Gmail. Si el PDF no se pudo generar, el correo sale igual, sin adjunto. El aviso al administrador no lleva adjunto. La ruta de la API conserva su nombre (`/comprobante`).
- **Varios tipos de elemento en una solicitud:** en el formulario de **Solicitar elementos**, cada tipo es una tarjeta ("Elemento 1", "Elemento 2"...) con su categoría, sus subcategorías y su cantidad. El botón **+ Agregar otro elemento** añade otra tarjeta y **Quitar** elimina la de un tipo (siempre queda al menos una). Al enviar, el sistema genera los códigos de cada tipo con su propia numeración y todos comparten el número de solicitud. El correo al solicitante, el aviso al administrador y el comprobante PDF listan cada tipo con sus códigos. Las especificaciones de marcado van al final del correo y del PDF (en el PDF, después de la ubicación), una sola vez por categoría, para no interrumpir la lectura de los códigos.
  - `GET /solicitudes/numero/:numero/comprobante` (por ejemplo, `SOL-0005`) devuelve el PDF como archivo. Lo puede descargar quien registró la solicitud y el administrador; otro usuario recibe `403`, y un número inexistente `404`.
  - En el historial, el botón "Descargar PDF" aparece una vez por número, en la primera fila de cada solicitud. Al solicitar, aparece "Descargar reporte PDF" debajo del mensaje de confirmación.
  - El reporte se genera con los datos actuales: si el administrador quita una unidad, esa unidad deja de aparecer en el PDF.
- **Formato de las solicitudes (historial):** cada unidad tiene su código (el sistema lo genera al solicitar; todas las unidades de una solicitud comparten su número), cantidad, fecha de la solicitud, detalles del elemento, categoría y subcategoría y ubicación (el área que se marca en el mapa principal). El tipo de elemento, la categoría y la subcategoría también se guardan. El historial (propio y del sistema) se filtra por categoría y subcategoría con la misma regla que el catálogo: `GET /solicitudes?categoria=poste,pozo&subcategoria=hormigon` (y `/solicitudes/todas`).
  - **Historial agrupado:** cada solicitud es una sola fila (todas sus unidades comparten el número), con el resumen de sus elementos (por ejemplo "Postes · 12 m · Madera × 2" y "Pozos · Tapa de metal × 1"), la cantidad total, la fecha, el motivo, la ubicación y el botón del reporte. El botón **Ver a detalle** despliega cada unidad con su código y su tipo, y **Ocultar detalle** lo cierra. En el historial del sistema, el botón **Eliminar** del administrador está dentro del detalle (se elimina por unidad, solo la más reciente de cada categoría), y al buscar un código el detalle se abre solo y muestra únicamente las unidades que coinciden.


- **Códigos de identificación (al solicitar):** al registrar una solicitud de postes, transformadores, gabinetes o pozos, el sistema:
  1. Genera un código por unidad, en secuencia por categoría. Postes: 6 dígitos (desde 143533). Transformadores: `EEPG` + 4 dígitos (desde 2062). Gabinetes: `EEPG` + 4 dígitos (desde 0001, no hay registro en el Excel). Pozos: `EEPG` + 4 dígitos (desde 0551). Los contadores están en la tabla `contadores_codigo`.
  2. Guarda los códigos junto con la solicitud, que recibe además un número visible (`SOL-0001`, `SOL-0002`, etc.).
  3. Envía al solicitante un correo con el número de solicitud, sus códigos y las especificaciones de marcado del manual de su tipo.
  No revisa existencias ni descuenta de ninguna bodega. Todo ocurre en una sola transacción. "Otros" no genera códigos y no se puede solicitar.
- **Pendiente para diseños privados:** el prefijo `P` del manual no está implementado, porque no hay un campo que marque el destino como privado.
- **Base de datos en Turso y despliegue en Vercel (backend):** si existen `TURSO_DATABASE_URL` y `TURSO_AUTH_TOKEN`, el backend usa la base de Turso (SQLite en la nube) con el cliente `libsql`, que TypeORM recibe en su opción `driver` (`backend/src/base-de-datos/opciones-base-de-datos.ts`). Sin esas variables sigue usando `SLQLITE/data/bitacora.sqlite`. `DB_SINCRONIZAR=false` desactiva la creación automática de tablas al arrancar (recomendado en Vercel una vez creadas). Vercel incluye en la función la carpeta `archivos/` (logotipo y manuales, por la ruta fija de `carpetaArchivos`) y el binario nativo de `libsql` (`@libsql/linux-x64-gnu`, nombrado en `opciones-base-de-datos.ts`) sin configuración extra; `backend/vercel.json` no lleva `functions`, porque con NestJS sin configuración esa clave solo admite rutas de `api/`. El backend se compila como ESM (`"type": "module"`), porque Vercel no permite que código CommonJS cargue NestJS 12, que es solo ESM (error `ERR_REQUIRE_ESM`), y `backend/.env.example` lista todas las variables. El frontend se despliega como otro proyecto de Vercel: `FRONTEND/vercel.json` reenvía las rutas de la API (`/auth`, `/admin`, `/catalogo`, `/contacto`, `/gbd`, `/mapa`, `/solicitudes`, `/manuales`) al backend `https://etiquetadogis-api.vercel.app`, como el proxy de Vite en desarrollo, así que no hace falta CORS.

### Pendiente

Recuperación de contraseña, mapa 2D con ArcGIS Maps SDK, áreas de trabajo, administración de usuarios y reportes en PDF.

---

PARA QUE SERVIRA: su funcion principal sera la de llevar registro de elementos de trabajo como lo son postes, pozos, tranformadores, gabinetes y entregar codigos de asignación(es decir codigo de indentificacion para su administracion) que tendra como complemento un mapa espacial 2D que permitira indicar atravez de un marqueje como con una figura geometrica como cuadrado que señalara el area donde seran usados esos elementos (algun proyecto en alguna zona, para cambio o extension de una red electrica en cierto sector)

FUNCIONALIDAD DESEADA:
1. al ingresar a la aplicacion web te pedira ingresar un usuario y contraseña(login) en caso que no se tenga un usuario y contraseña existente te pedira que crees uno adicional con el domino @elecgalapagos.com.ec ( a esta funcion tendra una opcion de recuperar la contraseña en caso de no recordarla)

2.luego de logearte vas a encontrar una interfaz donde encontras los siguientes elementos- consultar-solicitar codigos principalmente

3. dependiendo de la opcion si eliges la opcion consultar, te saldran categorias
(Nombre del elemento,categoria ,cantidad, descripcion   , estado, motivo de uso, Ubicacion en la que sera usada,)

4.podras escoger una de estas...

RECURSOS DE LA PAGINA WEB:

    MAPA: El mapa debera tomar la informacion de https://gis.elecgalapagos.com.ec/server/rest/services/WEBMAP/PORTAL/FeatureServer  mostrando todos los elementos.
    encargado de la plataforma SIG (xavier.flores@elecgalapagos.com.ec)


RUTAS:

--endpoints--
1. /solicitudes O pedidos  pedidos de los elementos y sus respectivos codigos 
2. /consultar    se haran consultas sobre los elementos en especifico
3. /elementos/ingresar  estaran todos los elementos y se podra ingresar elementos nuevos
4. /auth/register-login   pestaña para ingresar a la pagina
5. /areas-trabajo   dentro de esta ruta estara el mapa se marcara, editara y eliminara las areas de trabajo
6. /Usuarios    administrar las cuentas de los usuarios 
7. /reportes    se generaran los reportes para su descarga y uso


FUNCIONES Y METODOS
1. consultar: preguntar a la aplicacion sobre algun elemento/area en especifico     GET  

2. ingreso: se ingresa un elemento con datos como nombre                            POST 
del elemento, codigo, tipo etc                                                      

3. Registrarse: crear una nuev CUENTA  @elecgalapagos.com.ec                        POST 

4. Iniciar Sesion: ingresar usuario y una contraseña para este usuario              POST 

5. marcar: dibujar mediante poligonos el area en el que se empleara los elementos   POST   
solicitados

6. Editar información de un elemento/area: 	Modificar su nombre, descripción,       PATCH 
categoría, etc.                                                                     

7. Editar un área del mapa: Modificar las coordenadas del polígono.                 PATCH	

8. Eliminar un área del mapa: Eliminar un área que ya no se utilizará.              DELETE  

9. Consultar las áreas guardadas Mostrar los polígonos registrados en el mapa.      GET    

10.consultar un area de trabajo especifica: mostrar una area de trabajo de algun 
objeto pedido                                                                       GET     

11. Reporte: boton para descargar reporte - listado de los codigos de cada elemento GET
ya sea postes, transformadores, cajas de revision, gabinetes con un pequeño mapa del
 area de trabajo en un documento PDF para descargar

12. Notificación: al que hizo la solicitud y al encargado de la plataforma SIG     POST
(xavier.flores@elecgalapagos.com.ec)

El encargado de la plataforma debe tener un rol de admin y puede ser cambiado por otro correo si asi lo desea, unicamente el que tenga rol de administrador.



Revisa todos estos comando para que sirve.
buscar como instalar las skills
/skills caveman
        impeccable
        grill me

/usage
/context
/init



## FEATURE MODULE AUTH

:3000  
/auth/login - registro - perfil
- Passport Local
    Strategy 
        JWT TOKEN LOCAL - user&password


        JWT que es para que sirve.
            token alive - refresh token - implementas para unas 96horas.
                JWT - una por localstorage / cookies. cuasles son los riesgos ?
        La aplicacion nos permita enviar correos (RESEND).
        para que sirve el capchat - cloudfare
