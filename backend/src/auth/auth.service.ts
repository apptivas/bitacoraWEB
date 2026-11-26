import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { MailService } from '../mail/mail.service';
import { bienvenida } from '../mail/plantillas-correo';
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

  private normalizarCorreo(correo: string): string {
    return correo.trim().toLowerCase();
  }

  private emitirSesion(datos: DatosSesion) {
    const token = this.jwt.sign({ sub: datos.correo, rol: datos.rol });
    return { token, usuario: datos };
  }
}
