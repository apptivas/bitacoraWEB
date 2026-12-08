import { BadRequestException, Body, Controller, ForbiddenException, Get, Put, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import type { PeticionAutenticada } from '../auth/tipos.js';
import { ContactoService, DatosContacto } from './contacto.service.js';

const FORMATO_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NOMBRE_MAXIMO = 150;
const DESCRIPCION_MAXIMA = 300;
const CORREO_MAXIMO = 255;
const TELEFONO_MAXIMO = 30;
// Un teléfono lleva de 7 a 15 dígitos (el máximo de un número internacional).
const DIGITOS_MINIMOS = 7;
const DIGITOS_MAXIMOS = 15;

function texto(valor: unknown, nombre: string, { obligatorio, maximo }: { obligatorio: boolean; maximo: number }): string {
  if (valor === undefined || valor === null) {
    if (obligatorio) throw new BadRequestException(`${nombre} es obligatorio.`);
    return '';
  }
  if (typeof valor !== 'string') throw new BadRequestException(`${nombre} no es válido.`);
  const limpio = valor.trim();
  if (obligatorio && limpio === '') throw new BadRequestException(`${nombre} es obligatorio.`);
  if (limpio.length > maximo) throw new BadRequestException(`${nombre} no puede pasar de ${maximo} caracteres.`);
  return limpio;
}

// Validación a mano, como en el resto de los controladores: nombre, correo y teléfono son obligatorios; la descripción
// puede quedar vacía.
export function validarContacto(cuerpo: unknown): DatosContacto {
  const datos = (cuerpo ?? {}) as Record<string, unknown>;
  const nombre = texto(datos.nombre, 'El nombre', { obligatorio: true, maximo: NOMBRE_MAXIMO });
  const descripcion = texto(datos.descripcion, 'La descripción', { obligatorio: false, maximo: DESCRIPCION_MAXIMA });
  const correo = texto(datos.correo, 'El correo', { obligatorio: true, maximo: CORREO_MAXIMO });
  if (!FORMATO_CORREO.test(correo)) throw new BadRequestException('Escribe un correo válido.');
  const telefono = texto(datos.telefono, 'El teléfono', { obligatorio: true, maximo: TELEFONO_MAXIMO });
  const digitos = telefono.replace(/\D/g, '').length;
  if (!/^\+?[\d\s()-]+$/.test(telefono) || digitos < DIGITOS_MINIMOS || digitos > DIGITOS_MAXIMOS) {
    throw new BadRequestException(
      `Escribe un teléfono válido: de ${DIGITOS_MINIMOS} a ${DIGITOS_MAXIMOS} dígitos, con espacios, guiones o paréntesis, y un + al inicio si lleva código de país.`,
    );
  }
  return { nombre, descripcion, correo, telefono };
}

@Controller('contacto')
@UseGuards(JwtAuthGuard)
export class ContactoController {
  constructor(private readonly contacto: ContactoService) {}

  // Cualquier usuario con sesión ve los datos de contacto.
  @Get()
  async obtener() {
    const { nombre, descripcion, correo, telefono, actualizadoEn } = await this.contacto.obtener();
    return { nombre, descripcion, correo, telefono, actualizadoEn };
  }

  // Solo un administrador cambia los datos de contacto.
  @Put()
  async actualizar(@Req() req: PeticionAutenticada, @Body() cuerpo: unknown) {
    if (req.usuario?.rol !== 'admin') {
      throw new ForbiddenException('Solo un administrador puede cambiar los datos de contacto.');
    }
    const { nombre, descripcion, correo, telefono, actualizadoEn } = await this.contacto.actualizar(validarContacto(cuerpo));
    return { nombre, descripcion, correo, telefono, actualizadoEn };
  }
}
