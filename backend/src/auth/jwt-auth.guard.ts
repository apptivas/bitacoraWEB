import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { MENSAJE_ACCESO_RESTRINGIDO, puedeAccederAlSistema } from './auth.service';
import { PayloadSesion, PeticionAutenticada } from './tipos';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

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

    // Un token emitido en modo de pruebas deja de servir si la restricción vuelve a estar activa.
    if (!puedeAccederAlSistema(payload.sub, payload.rol)) {
      throw new ForbiddenException(MENSAJE_ACCESO_RESTRINGIDO);
    }

    request.usuario = payload;
    return true;
  }
}
