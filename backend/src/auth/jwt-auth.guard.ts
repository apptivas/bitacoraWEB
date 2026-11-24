import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PayloadSesion, PeticionAutenticada } from './tipos';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<PeticionAutenticada>();
    const encabezado = request.headers.authorization ?? '';
    const token = encabezado.startsWith('Bearer ') ? encabezado.slice(7) : '';

    try {
      request.usuario = await this.jwt.verifyAsync<PayloadSesion>(token);
      return true;
    } catch {
      throw new UnauthorizedException('Sesión no válida o expirada.');
    }
  }
}
