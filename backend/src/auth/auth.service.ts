import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomInt } from 'node:crypto';
import { MailService } from '../mail/mail.service';
import { bienvenida, claveActualizada, codigoRecuperacion } from '../mail/plantillas-correo';
import { UsuariosService } from '../usuarios/usuarios.service';
import { RolUsuario } from '../usuarios/usuario.entity';
import { generarHash, verificarClave } from './clave';

export const DOMINIO_CORREO = '@elecgalapagos.com.ec';
export const LONGITUD_MINIMA_CLAVE = 8;

// Interruptor temporal para pruebas: con PERMITIR_CUALQUIER_CORREO=true en backend/.env
// se aceptan correos de cualquier dominio. Quitarlo (o ponerlo en false) restaura la restricción.
export function dominioRestringido(): boolean {
  return process.env.PERMITIR_CUALQUIER_CORREO !== 'true';
}

// Cuenta administradora principal, configurada en backend/.env (ADMINISTRADOR_PRINCIPAL).
// Se crea con rol admin y no puede perder ese rol.
export function esAdministradorPrincipal(correo: string): boolean {
  const principal = process.env.ADMINISTRADOR_PRINCIPAL?.trim().toLowerCase();
  return !!principal && correo.trim().toLowerCase() === principal;
}

// Regla de acceso a la parte privada: con la restricción activa solo entran correos institucionales
// y los administradores (que pueden tener cualquier dominio).
export function puedeAccederAlSistema(correo: string, rol?: string): boolean {
  if (!dominioRestringido() || rol === 'admin' || esAdministradorPrincipal(correo)) return true;
  const normalizado = correo.trim().toLowerCase();
  return normalizado.endsWith(DOMINIO_CORREO) && normalizado.length > DOMINIO_CORREO.length;
}

export const MENSAJE_ACCESO_RESTRINGIDO =
  `Esta cuenta no tiene acceso al sistema. Usa tu correo ${DOMINIO_CORREO}.`;

const FORMATO_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Recuperación de contraseña: un código de 6 dígitos por correo, de un solo uso.
export const CODIGO_VIGENCIA_MINUTOS = 15;
export const INTENTOS_MAXIMOS_CODIGO = 5;
// Mientras pasa este tiempo desde el último código, no se envía otro (evita llenar el correo de alguien).
export const ESPERA_ENTRE_CODIGOS_SEGUNDOS = 60;
// Mismo mensaje para cualquier fallo del código: no se revela si la cuenta existe ni qué falló.
export const MENSAJE_CODIGO_INVALIDO = 'El código no es válido o ya venció. Pide uno nuevo.';
export const MENSAJE_RECUPERACION_SOLICITADA = `Si el correo está registrado, te enviamos un código de 6 dígitos. Vence en ${CODIGO_VIGENCIA_MINUTOS} minutos.`;

export interface DatosSesion {
  correo: string;
  rol: RolUsuario;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly usuarios: UsuariosService,
    private readonly jwt: JwtService,
    private readonly mail: MailService,
  ) {}

  async registrar(correo: string, clave: string) {
    const correoNormalizado = this.normalizarCorreo(correo);

    const esPrincipal = esAdministradorPrincipal(correoNormalizado);
    if (dominioRestringido() && !esPrincipal) {
      const esDominioValido =
        correoNormalizado.endsWith(DOMINIO_CORREO) &&
        correoNormalizado.length > DOMINIO_CORREO.length;
      if (!esDominioValido) {
        throw new BadRequestException(`El correo debe terminar en ${DOMINIO_CORREO}.`);
      }
    } else if (!FORMATO_CORREO.test(correoNormalizado)) {
      throw new BadRequestException('Escribe un correo válido.');
    }
    if (clave.length < LONGITUD_MINIMA_CLAVE) {
      throw new BadRequestException(
        `La contraseña debe tener al menos ${LONGITUD_MINIMA_CLAVE} caracteres.`,
      );
    }
    if (await this.usuarios.buscarPorCorreo(correoNormalizado)) {
      throw new ConflictException('Ya existe una cuenta con ese correo.');
    }

    const usuario = await this.usuarios.crear(
      correoNormalizado,
      await generarHash(clave),
      esPrincipal ? 'admin' : 'usuario',
    );
    await this.enviarBienvenida(usuario.correo);
    return this.emitirSesion({ correo: usuario.correo, rol: usuario.rol });
  }

  // Si el correo falla, la cuenta ya existe: solo se registra el error.
  private async enviarBienvenida(correo: string): Promise<void> {
    const plantilla = bienvenida(correo);
    try {
      await this.mail.enviarCorreo(correo, plantilla.asunto, plantilla.mensaje);
    } catch (error) {
      console.error('No se pudo enviar el correo de bienvenida:', error);
    }
  }

  async iniciarSesion(correo: string, clave: string) {
    const usuario = await this.usuarios.buscarPorCorreo(this.normalizarCorreo(correo));
    const coincide = usuario ? await verificarClave(clave, usuario.claveHash) : false;

    if (!usuario || !coincide) {
      throw new UnauthorizedException('Correo o contraseña incorrectos.');
    }
    // La cuenta principal siempre es administradora, aunque se hubiera creado antes de configurarla.
    if (esAdministradorPrincipal(usuario.correo) && usuario.rol !== 'admin') {
      await this.usuarios.cambiarRol(usuario.correo, 'admin');
      usuario.rol = 'admin';
    }
    if (!puedeAccederAlSistema(usuario.correo, usuario.rol)) {
      throw new ForbiddenException(MENSAJE_ACCESO_RESTRINGIDO);
    }
    return this.emitirSesion({ correo: usuario.correo, rol: usuario.rol });
  }

  // Envía un código de 6 dígitos al correo de la cuenta. La respuesta es la misma exista o no la cuenta, para no revelar
  // qué correos están registrados.
  async solicitarRecuperacion(correo: string) {
    const correoNormalizado = this.normalizarCorreo(correo);
    if (!FORMATO_CORREO.test(correoNormalizado)) {
      throw new BadRequestException('Escribe un correo válido.');
    }

    const usuario = await this.usuarios.buscarPorCorreo(correoNormalizado);
    if (usuario && puedeAccederAlSistema(usuario.correo, usuario.rol)) {
      const ahora = Date.now();
      const ultimo = usuario.recuperacionSolicitadaEn?.getTime() ?? 0;
      if (ahora - ultimo >= ESPERA_ENTRE_CODIGOS_SEGUNDOS * 1000) {
        const codigo = String(randomInt(0, 1_000_000)).padStart(6, '0');
        await this.usuarios.guardarRecuperacion(
          usuario.correo,
          await generarHash(codigo),
          new Date(ahora + CODIGO_VIGENCIA_MINUTOS * 60_000),
          new Date(ahora),
        );
        // Sin esperar el envío: así la respuesta tarda lo mismo con o sin cuenta.
        const plantilla = codigoRecuperacion(usuario.correo, codigo, CODIGO_VIGENCIA_MINUTOS);
        void this.enviarSinFallar(usuario.correo, plantilla, 'el código de recuperación');
      }
    }
    return { mensaje: MENSAJE_RECUPERACION_SOLICITADA };
  }

  // Cambia la contraseña con el código recibido. El código sirve una sola vez y tiene un máximo de intentos.
  async restablecerClave(correo: string, codigo: string, clave: string) {
    const correoNormalizado = this.normalizarCorreo(correo);
    const codigoLimpio = codigo.trim();
    if (!/^\d{6}$/.test(codigoLimpio)) {
      throw new BadRequestException(MENSAJE_CODIGO_INVALIDO);
    }
    if (clave.length < LONGITUD_MINIMA_CLAVE) {
      throw new BadRequestException(`La contraseña debe tener al menos ${LONGITUD_MINIMA_CLAVE} caracteres.`);
    }

    const usuario = await this.usuarios.buscarPorCorreo(correoNormalizado);
    const vigente =
      !!usuario?.recuperacionHash &&
      !!usuario.recuperacionExpira &&
      usuario.recuperacionExpira.getTime() > Date.now() &&
      usuario.recuperacionIntentos < INTENTOS_MAXIMOS_CODIGO &&
      puedeAccederAlSistema(usuario.correo, usuario.rol);
    if (!usuario || !vigente || !usuario.recuperacionHash) {
      throw new BadRequestException(MENSAJE_CODIGO_INVALIDO);
    }
    if (!(await verificarClave(codigoLimpio, usuario.recuperacionHash))) {
      await this.usuarios.sumarIntentoDeRecuperacion(usuario.correo);
      throw new BadRequestException(MENSAJE_CODIGO_INVALIDO);
    }

    await this.usuarios.cambiarClaveYLimpiarRecuperacion(usuario.correo, await generarHash(clave));
    void this.enviarSinFallar(usuario.correo, claveActualizada(usuario.correo), 'el aviso de cambio de contraseña');
    return { mensaje: 'Tu contraseña fue actualizada. Ya puedes iniciar sesión.' };
  }

  // Si el correo falla, lo ocurrido ya quedó guardado: solo se registra el error.
  private async enviarSinFallar(correo: string, plantilla: { asunto: string; mensaje: string }, que: string): Promise<void> {
    try {
      await this.mail.enviarCorreo(correo, plantilla.asunto, plantilla.mensaje);
    } catch (error) {
      console.error(`No se pudo enviar ${que}:`, error);
    }
  }

  private normalizarCorreo(correo: string): string {
    return correo.trim().toLowerCase();
  }

  private emitirSesion(datos: DatosSesion) {
    const token = this.jwt.sign({ sub: datos.correo, rol: datos.rol });
    return { token, usuario: datos };
  }
}
