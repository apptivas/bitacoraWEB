BUENOOOOOOOOOOO
PROYECTO BITACORA DE ELEMENTOS DE LA RED ELECTRICA

## Funcionalidades implementadas

Esta sección se actualiza con cada feature terminada. La especificación original sigue más abajo.

- **Base del backend (NestJS + TypeORM + SQLite):** la API arranca desde `backend/` y guarda los datos en `SLQLITE/data/bitacora.sqlite`. El esquema se crea automáticamente al iniciar. La conexión TypeORM ↔ SQLite se verifica con `npm run test:e2e` (prueba en base en memoria).
- **Login y registro:**
  - `POST /auth/registro`: crea una cuenta. El correo debe terminar en `@elecgalapagos.com.ec` y la contraseña tener al menos 8 caracteres. Responde `409` si el correo ya existe.
  - `POST /auth/login`: inicia sesión y devuelve un token JWT válido por 8 horas. Responde `401` con un mensaje genérico si el correo o la contraseña no coinciden.
  - `GET /auth/perfil`: devuelve el correo y el rol del usuario autenticado. Requiere el encabezado `Authorization: Bearer <token>`.
  - Las contraseñas se guardan con scrypt, nunca en texto plano.
  - Acceso público y privado: la página de inicio solo muestra el ingreso y el registro. Toda la parte de consultas y solicitudes requiere sesión. Con la restricción activa, solo entran correos `@elecgalapagos.com.ec`; las demás cuentas reciben `403`, incluso si tienen un token emitido antes.
  - Protección anti-bots: el registro exige una verificación de Cloudflare Turnstile. Sin un token válido, el servidor responde `400` y no crea la cuenta. La clave pública llega al formulario por `GET /auth/configuracion`; la secreta solo vive en `backend/.env`.
  - Al crear una cuenta se envía un correo de bienvenida al usuario, con un resumen de lo que puede hacer en el sistema. El correo no incluye la contraseña. Si el envío falla, la cuenta se crea igual y el error queda en el log.
  - En el frontend, la pantalla de ingreso permite iniciar sesión o crear una cuenta. Después de ingresar se muestra una pantalla de bienvenida con el correo y el botón para cerrar sesión.
- **Módulo `arreglos` (prueba técnica):**
  - `POST /arreglos`: guarda un arreglo de números. Responde `400` si el cuerpo no es un arreglo de números finitos.
  - `GET /arreglos`: lista los arreglos guardados, ordenados por id.

- **Consulta de elementos:**
  - `GET /elementos`: lista los elementos. Acepta los filtros `texto` (busca en código, nombre, descripción y ubicación, sin distinguir mayúsculas), `categoria` y `estado`.
  - `GET /elementos/:id`: detalle de un elemento. Responde `404` si no existe.
  - `POST /elementos`: registra un elemento con código único, nombre, categoría y, opcionalmente, cantidad, estado, descripción, motivo de uso y ubicación.
  - Categorías: poste, pozo, transformador, gabinete, otro. Estados: disponible y usado. Un elemento usado ya fue instalado y no regresa a la bodega.
  - Subcategorías: postes (hormigón, plástico) y transformadores (monofásicos, trifásicos). Pozos y gabinetes no tienen subcategorías. Una subcategoría solo se acepta si corresponde a su categoría.
  - El filtro de categorías permite elegir varias a la vez, con casillas, y muestra lo elegido como etiquetas que se pueden quitar. `categoria` y `subcategoria` aceptan varios valores separados por coma (`?categoria=poste,pozo`). Un elemento aparece si cumple cualquiera de los filtros elegidos.
  - En el frontend, la pantalla "Consultar" muestra la búsqueda, los filtros, la tabla de resultados y el detalle del elemento seleccionado.

- **Solicitud de códigos:**
  - `POST /solicitudes`: registra una solicitud de códigos para postes, transformadores, gabinetes o pozos. Indica categoría y subcategoría (opcional), detalles del elemento, isla, cantidad (1 a 1000), destino (dirección, por ejemplo "Barrio Albatros") y ubicación (coordenadas del mapa, opcional por ahora).
  - `GET /solicitudes`: lista solo las solicitudes del usuario que consulta.
  - En el frontend, la pantalla "Solicitar códigos" tiene el formulario y la lista "Mis solicitudes".
  - Al crear una solicitud se envía un correo a la dirección del administrador (`CORREO_ADMINISTRADOR` en `solicitudes.service.ts`).
  - Los correos salen por SMTP. Las credenciales van en `backend/.env` (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`) y ese archivo no se versiona.
  - Las solicitudes no tienen aprobación ni rechazo: el usuario solo la crea y queda registrada.
- **Eliminar solicitudes (solo rol `admin`, desde el historial):**
  - `GET /solicitudes/todas` (cualquier usuario con sesión) incluye en cada solicitud `puedeEliminar`, que es `true` solo para administradores y solo en la más reciente de cada tipo.
  - `DELETE /solicitudes/admin/:id`: elimina una solicitud, pero solo si es la más reciente de su tipo de material (poste, transformador, gabinete o pozo). Si no lo es, responde `409`. Un usuario común recibe `403`.
  - En el frontend, la pestaña "Administración" aparece solo para administradores. Permite filtrar por tipo de material y eliminar con confirmación.
- **Manual de etiquetado:**
  - `GET /manuales/etiquetado`: descarga en PDF el manual "Manual de etiquetado de nuevos elementos" (GD.GG.851.MG.02, versión 01, 2023). Requiere sesión.
  - El PDF se guarda en `backend/archivos/manuales/`.

- **Navegación (menús desplegables):**
  - CONSULTAS: Inventario de bodega (consulta de elementos) e Historial de solicitudes (solicitudes propias).
  - SOLICITUDES: Solicitar elementos (formulario y manual) e Ingresar elementos (página vacía por ahora).
  - ADMINISTRACIÓN (solo administradores): Administradores y cuentas. Los administradores eliminan solicitudes desde el historial.
- **Administrador principal y gestión de administradores:**
  - La cuenta configurada en `ADMINISTRADOR_PRINCIPAL` (en `backend/.env`) se crea como administradora, puede entrar aunque su dominio no sea institucional y no puede perder ese rol.
  - Los administradores pueden dar o quitar el rol de administrador a otras cuentas: `GET /admin/usuarios` y `PATCH /admin/usuarios/:correo/rol`.
  - Las cuentas con rol de administrador entran al sistema aunque no tengan dominio institucional.

- **Formato de las solicitudes (historial):** cada solicitud tiene código (lo asigna Geomática, vacío hasta entonces), cantidad, fecha de la solicitud, detalles del elemento, categoría y subcategoría, isla (Santa Cruz, San Cristóbal, Isabela o Floreana), destino (dirección) y ubicación (coordenadas que se marcarán en el mapa). El tipo de elemento, la categoría y la subcategoría también se guardan. El historial (propio y del sistema) se filtra por categoría y subcategoría con la misma regla que el inventario: `GET /solicitudes?categoria=poste,pozo&subcategoria=hormigon` (y `/solicitudes/todas`).

- **Ingresar elementos:**
  - `POST /elementos/ingresar`: registra un elemento en la bodega con categoría, subcategoría (opcional), detalle (hasta 120 caracteres) y ubicación donde se guardará. El elemento queda con estado `disponible` y sin código hasta que Geomática lo asigne.
  - En el frontend, la pantalla "Ingresar elementos" tiene el formulario.
  - `PATCH /elementos/:id/estado` (solo administradores): cambia el estado entre `disponible` y `usado`. Un elemento `usado` ya fue instalado y no regresa a la bodega. En el inventario, el administrador lo cambia desde el detalle del elemento.

- **Códigos de identificación (al solicitar):** al registrar una solicitud de postes, transformadores, gabinetes o pozos, el sistema:
  1. Genera un código por unidad, en secuencia por categoría. Postes: 6 dígitos (desde 143533). Transformadores: `EEPG` + 4 dígitos (desde 2062). Gabinetes: `EEPG` + 4 dígitos (desde 0001, no hay registro en el Excel). Pozos: `EEPG` + 4 dígitos (desde 0551). Los contadores están en la tabla `contadores_codigo`.
  2. Antes de generar nada, revisa la bodega: toma las unidades `disponible` con la misma categoría, subcategoría y detalle (sin distinguir mayúsculas ni espacios). Si no hay suficientes, rechaza la solicitud con `409` y el número de disponibles. Si hay, asigna a cada unidad su código, la marca `usado` y la vincula a la solicitud, que queda descontada de la bodega.
  3. Envía al solicitante un correo con sus códigos y las especificaciones de marcado del manual de su tipo.
  Todo ocurre en una sola transacción. "Otros" no genera códigos y no se puede solicitar.
- **Pendiente para diseños privados:** el prefijo `P` del manual no está implementado, porque no hay un campo que marque el destino como privado.

### Pendiente

Asignación del rango de códigos por parte de Geomática, recuperación de contraseña, mapa 2D con Leaflet, áreas de trabajo, administración de usuarios y reportes en PDF.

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
