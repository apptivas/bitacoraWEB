import { BadRequestException } from '@nestjs/common';

export const ENLACE_MAXIMO = 2000;

// Validación a mano, como en el resto de los controladores. El enlace va a un correo que reciben todos los usuarios,
// así que solo se aceptan direcciones https completas (nunca javascript:, data:, ftp:, etc.).
export function validarEnlaceGbd(cuerpo: unknown): string {
  const valor = ((cuerpo ?? {}) as Record<string, unknown>).enlace;
  if (valor === undefined || valor === null) throw new BadRequestException('El enlace es obligatorio.');
  if (typeof valor !== 'string') throw new BadRequestException('El enlace no es válido.');
  const enlace = valor.trim();
  if (enlace === '') throw new BadRequestException('El enlace es obligatorio.');
  if (enlace.length > ENLACE_MAXIMO) {
    throw new BadRequestException(`El enlace no puede pasar de ${ENLACE_MAXIMO} caracteres.`);
  }
  let url: URL;
  try {
    url = new URL(enlace);
  } catch {
    throw new BadRequestException('Escribe un enlace válido, por ejemplo https://drive.google.com/…');
  }
  if (url.protocol !== 'https:' || /\s/.test(enlace) || url.hostname === '') {
    throw new BadRequestException('El enlace debe empezar con https:// y no puede llevar espacios.');
  }
  return enlace;
}
