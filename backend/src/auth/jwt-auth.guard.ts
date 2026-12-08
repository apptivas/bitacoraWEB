import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UsuariosService } from '../usuarios/usuarios.service.js';
import { MENSAJE_ACCESO_RESTRINGIDO, MENSAJE_CUENTA_DESHABILITADA, puedeAccederAlSistema } from './auth.service.js';
import { PayloadSesion, PeticionAutenticada } from './tipos.js';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly usuarios: UsuariosService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<PeticionAutenticada>();
    const encabezado = request.headers.authorization ?? '';
    const token = encabezado.startsWith('Bearer ') ? encabezado.slice(7) : '';

    let payload: PayloadSesion;
    try {
      payload = await this.jwt.verifyAsync<PayloadSesion>(token);
    } catch {
      throw new UnauthorizedException('Sesión no válida o expirada.');
    }

    // El token solo dice quién es: la cuenta se consulta en cada petición. Así, una cuenta borrada, pendiente o
    // deshabilitada pierde su sesión al instante (el token dura 8 horas), y el rol es siempre el vigente.
    const cuenta = await this.usuarios.buscarPorCorreo(payload.sub);
    if (!cuenta || !cuenta.correoVerificado) {
      throw new UnauthorizedException('Sesión no válida o expirada.');
    }
    if (!cuenta.habilitada) {
      throw new ForbiddenException(MENSAJE_CUENTA_DESHABILITADA);
    }

    // Un token emitido en modo de pruebas deja de servir si la restricción vuelve a estar activa.
    if (!puedeAccederAlSistema(cuenta.correo, cuenta.rol)) {
      throw new ForbiddenException(MENSAJE_ACCESO_RESTRINGIDO);
    }

    request.usuario = { sub: cuenta.correo, rol: cuenta.rol };
    return true;
  }
}
