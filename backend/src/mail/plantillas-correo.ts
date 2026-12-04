import { aviso, boton, codigoDestacado, layoutCorreo, lista, nota, parrafo, pasos, saludo, seccion } from './correo-html';

// Textos de los correos automáticos del sistema. Todo el contenido visible va en español. Cada correo tiene su versión
// en texto plano (`mensaje`) y su versión con diseño (`html`).

export interface CorreoPlantilla {
  asunto: string;
  // Versión en texto plano: la que ven los clientes de correo que no muestran HTML.
  mensaje: string;
  // Versión con el diseño de ELECGALAPAGOS S.A. (logotipo, tablas y colores).
  html?: string;
}

// Se envía al crear una cuenta. No incluye la contraseña, por seguridad.
export function bienvenida(correo: string): CorreoPlantilla {
  return {
    asunto: 'Bienvenido a la Bitácora de elementos de red eléctrica',
    mensaje: `Hola, ${correo}:

Te damos la bienvenida a la Bitácora de elementos de la red eléctrica de ELECGALAPAGOS S.A.

Tu cuenta fue creada con este correo y ya puedes ingresar al sistema. Desde ahora puedes:

  • Consultar el catálogo de materiales (postes, transformadores, pozos y gabinetes) por categoría y subcategoría.
  • Solicitar códigos para nuevos elementos de materiales eléctricos.
  • Descargar el manual de etiquetado de nuevos elementos desde la sección "Solicitar códigos".

Ingresa con tu correo y la contraseña que elegiste al crear la cuenta. Te recomendamos no compartirla con nadie.

Si tú no creaste esta cuenta, ignora este mensaje o comunícate con el área de Plataforma SIG.

Atentamente,
Plataforma SIG
ELECGALAPAGOS S.A.

Este es un mensaje automático: no es necesario responderlo.`,
    html: layoutCorreo({
      titulo: 'Te damos la bienvenida',
      subtitulo: 'Bitácora de elementos de la red eléctrica',
      vistaPrevia: 'Tu cuenta fue creada y ya puedes ingresar al sistema.',
      contenido:
        saludo(correo) +
        parrafo('Tu cuenta fue creada con este correo y ya puedes ingresar a la Bitácora de elementos de la red eléctrica de ELECGALAPAGOS S.A. Desde ahora puedes:') +
        lista([
          'Consultar el catálogo de materiales (postes, transformadores, pozos y gabinetes) por categoría y subcategoría.',
          'Solicitar códigos para nuevos elementos de materiales eléctricos.',
          'Descargar el manual de etiquetado de nuevos elementos desde la sección "Solicitar códigos".',
        ]) +
        parrafo('Ingresa con tu correo y la contraseña que elegiste al crear la cuenta. Te recomendamos no compartirla con nadie.') +
        nota('Si tú no creaste esta cuenta, ignora este mensaje o comunícate con el área de Plataforma SIG.'),
    }),
  };
}

// Código para elegir una contraseña nueva. Se envía solo si alguien lo pidió desde "¿Olvidaste tu contraseña?".
export function codigoRecuperacion(correo: string, codigo: string, minutosDeVigencia: number): CorreoPlantilla {
  return {
    asunto: 'Código para recuperar tu contraseña - Bitácora de elementos',
    mensaje: `Hola, ${correo}:

Recibimos una solicitud para recuperar la contraseña de tu cuenta en la Bitácora de elementos.

Tu código es: ${codigo}

Ingrésalo en la pantalla de recuperación junto con tu nueva contraseña. El código vence en ${minutosDeVigencia} minutos y sirve una sola vez.

Si tú no lo pediste, ignora este mensaje: tu contraseña no cambia. No compartas este código con nadie.

Atentamente,
Plataforma SIG
ELECGALAPAGOS S.A.

Este es un mensaje automático: no es necesario responderlo.`,
    html: layoutCorreo({
      titulo: 'Recupera tu contraseña',
      vistaPrevia: `Tu código es ${codigo}. Vence en ${minutosDeVigencia} minutos.`,
      contenido:
        saludo(correo) +
        parrafo('Recibimos una solicitud para recuperar la contraseña de tu cuenta en la Bitácora de elementos. Tu código es:') +
        codigoDestacado(codigo) +
        parrafo(`Ingrésalo en la pantalla de recuperación junto con tu nueva contraseña. El código vence en ${minutosDeVigencia} minutos y sirve una sola vez.`) +
        aviso('No compartas este código con nadie.', 'Si tú no lo pediste, ignora este mensaje: tu contraseña no cambia.'),
    }),
  };
}

// Aviso de que la contraseña cambió, para que el dueño de la cuenta note un cambio que no hizo.
export function claveActualizada(correo: string): CorreoPlantilla {
  return {
    asunto: 'Tu contraseña fue actualizada - Bitácora de elementos',
    mensaje: `Hola, ${correo}:

La contraseña de tu cuenta en la Bitácora de elementos fue cambiada.

Si fuiste tú, no tienes que hacer nada. Si no fuiste tú, comunícate cuanto antes con el área de Plataforma SIG (opción "Contacto" del sistema).

Atentamente,
Plataforma SIG
ELECGALAPAGOS S.A.

Este es un mensaje automático: no es necesario responderlo.`,
    html: layoutCorreo({
      titulo: 'Tu contraseña fue actualizada',
      vistaPrevia: 'La contraseña de tu cuenta fue cambiada.',
      contenido:
        saludo(correo) +
        parrafo('La contraseña de tu cuenta en la Bitácora de elementos fue cambiada.') +
        parrafo('Si fuiste tú, no tienes que hacer nada.') +
        aviso('¿No fuiste tú?', 'Comunícate cuanto antes con el área de Plataforma SIG (opción "Contacto" del sistema).'),
    }),
  };
}

// Código para verificar que el correo es de quien crea la cuenta. Con él se elige la contraseña y se habilita la cuenta.
export function codigoVerificacion(correo: string, codigo: string, minutosDeVigencia: number): CorreoPlantilla {
  return {
    asunto: 'Verifica tu correo - Bitácora de elementos',
    mensaje: `Hola, ${correo}:

Alguien está creando una cuenta con este correo en la Bitácora de elementos de ELECGALAPAGOS S.A.

Tu código de verificación es: ${codigo}

Ingrésalo en la pantalla "Crear cuenta" para confirmar que este correo es tuyo y elegir tu contraseña. El código vence en ${minutosDeVigencia} minutos y sirve una sola vez.

Si tú no estás creando una cuenta, ignora este mensaje: no se creará nada. No compartas este código con nadie.

Atentamente,
Plataforma SIG
ELECGALAPAGOS S.A.

Este es un mensaje automático: no es necesario responderlo.`,
    html: layoutCorreo({
      titulo: 'Verifica tu correo',
      vistaPrevia: `Tu código de verificación es ${codigo}.`,
      contenido:
        saludo(correo) +
        parrafo('Alguien está creando una cuenta con este correo en la Bitácora de elementos de ELECGALAPAGOS S.A. Tu código de verificación es:') +
        codigoDestacado(codigo) +
        parrafo(`Ingrésalo en la pantalla "Crear cuenta" para confirmar que este correo es tuyo y elegir tu contraseña. El código vence en ${minutosDeVigencia} minutos y sirve una sola vez.`) +
        aviso('No compartas este código con nadie.', 'Si tú no estás creando una cuenta, ignora este mensaje: no se creará nada.'),
    }),
  };
}

// Correo con el enlace para descargar la GBD. Lo pide el propio usuario desde el botón "Descargar GBD".
export function enlaceGbd(correo: string, enlace: string): CorreoPlantilla {
  return {
    asunto: 'Enlace para descargar la GBD - Bitácora de elementos',
    mensaje: `Hola, ${correo}:

Pediste el enlace para descargar la GBD desde la Bitácora de elementos de ELECGALAPAGOS S.A.

Descárgala aquí:
${enlace}

Si no fuiste tú quien lo pidió, puedes ignorar este mensaje.

Atentamente,
Plataforma SIG
ELECGALAPAGOS S.A.

Este es un mensaje automático: no es necesario responderlo.`,
    html: layoutCorreo({
      titulo: 'Descarga de la GBD',
      vistaPrevia: 'Aquí está el enlace para descargar la GBD.',
      contenido:
        saludo(correo) +
        parrafo('Pediste el enlace para descargar la GBD desde la Bitácora de elementos de ELECGALAPAGOS S.A.') +
        boton('Descargar la GBD', enlace) +
        nota(`Si el botón no funciona, copia este enlace en tu navegador:
${enlace}`) +
        nota('Si no fuiste tú quien lo pidió, puedes ignorar este mensaje.'),
    }),
  };
}

// Aviso a quien un administrador le creó una cuenta: debe activarla él mismo, con su correo, para elegir su contraseña.
export function invitacionCuenta(correo: string, administrador: string): CorreoPlantilla {
  return {
    asunto: 'Te crearon una cuenta - Bitácora de elementos',
    mensaje: `Hola, ${correo}:

El administrador ${administrador} te creó una cuenta en la Bitácora de elementos de ELECGALAPAGOS S.A.

Para activarla y elegir tu contraseña:
  1. Abre la Bitácora de elementos y entra a la pestaña "Crear cuenta".
  2. Escribe este mismo correo y pulsa "Enviar código de verificación".
  3. Escribe el código que te llegará por correo y elige tu contraseña.

Si no esperabas este mensaje, puedes ignorarlo: la cuenta no se activa hasta que alguien con acceso a este correo complete esos pasos.

Atentamente,
Plataforma SIG
ELECGALAPAGOS S.A.

Este es un mensaje automático: no es necesario responderlo.`,
    html: layoutCorreo({
      titulo: 'Te crearon una cuenta',
      subtitulo: 'Bitácora de elementos de ELECGALAPAGOS S.A.',
      vistaPrevia: 'Actívala con tu correo para elegir tu contraseña.',
      contenido:
        saludo(correo) +
        parrafo(`El administrador ${administrador} te creó una cuenta en la Bitácora de elementos de ELECGALAPAGOS S.A.`) +
        seccion('Para activarla y elegir tu contraseña') +
        pasos([
          'Abre la Bitácora de elementos y entra a la pestaña "Crear cuenta".',
          'Escribe este mismo correo y pulsa "Enviar código de verificación".',
          'Escribe el código que te llegará por correo y elige tu contraseña.',
        ]) +
        nota('Si no esperabas este mensaje, puedes ignorarlo: la cuenta no se activa hasta que alguien con acceso a este correo complete esos pasos.'),
    }),
  };
}
