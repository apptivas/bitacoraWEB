// Textos de los correos automáticos del sistema. Todo el contenido visible va en español.

export interface CorreoPlantilla {
  asunto: string;
  mensaje: string;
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
  };
}
