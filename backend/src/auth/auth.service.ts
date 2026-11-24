import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UsuariosService } from '../usuarios/usuarios.service';
import { RolUsuario } from '../usuarios/usuario.entity';
import { generarHash, verificarClave } from './clave';

export const DOMINIO_CORREO = '@elecgalapagos.com.ec';
export const LONGITUD_MINIMA_CLAVE = 8;

export interface DatosSesion {
  correo: string;
  rol: RolUsuario;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly usuarios: UsuariosService,
    private readonly jwt: JwtService,
  ) {}

  async registrar(correo: string, clave: string) {
    const correoNormalizado = this.normalizarCorreo(correo);

    const esDominioValido =
      correoNormalizado.endsWith(DOMINIO_CORREO) &&
      correoNormalizado.length > DOMINIO_CORREO.length;
    if (!esDominioValido) {
      throw new BadRequestException(`El correo debe terminar en ${DOMINIO_CORREO}.`);
    }
    if (clave.length < LONGITUD_MINIMA_CLAVE) {
      throw new BadRequestException(
        `La contraseña debe tener al menos ${LONGITUD_MINIMA_CLAVE} caracteres.`,
      );
    }
    if (await this.usuarios.buscarPorCorreo(correoNormalizado)) {
      throw new ConflictException('Ya existe una cuenta con ese correo.');
    }

    const usuario = await this.usuarios.crear(correoNormalizado, await generarHash(clave));
    return this.emitirSesion({ correo: usuario.correo, rol: usuario.rol });
  }

  async iniciarSesion(correo: string, clave: string) {
    const usuario = await this.usuarios.buscarPorCorreo(this.normalizarCorreo(correo));
    const coincide = usuario ? await verificarClave(clave, usuario.claveHash) : false;

    if (!usuario || !coincide) {
      throw new UnauthorizedException('Correo o contraseña incorrectos.');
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
