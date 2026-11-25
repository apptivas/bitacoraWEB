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

  • Consultar los elementos registrados (postes, transformadores, pozos, gabinetes y cables) por código, nombre, categoría, estado o ubicación.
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
