import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthService, DOMINIO_CORREO, dominioRestringido } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import type { PeticionAutenticada } from './tipos';

function validarCredenciales(body: unknown): { correo: string; clave: string } {
  const datos = (body ?? {}) as { correo?: unknown; clave?: unknown };
  if (typeof datos.correo !== 'string' || typeof datos.clave !== 'string') {
    throw new BadRequestException('Debes enviar correo y contraseña.');
  }
  return { correo: datos.correo, clave: datos.clave };
}

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('registro')
  registrar(@Body() body: unknown) {
    const { correo, clave } = validarCredenciales(body);
    return this.auth.registrar(correo, clave);
  }

  @Post('login')
  @HttpCode(200)
  iniciarSesion(@Body() body: unknown) {
    const { correo, clave } = validarCredenciales(body);
    return this.auth.iniciarSesion(correo, clave);
  }

  // Público: el formulario de ingreso lo usa para saber qué correos acepta.
  @Get('configuracion')
  configuracion() {
    const restringido = dominioRestringido();
    return { dominioRestringido: restringido, dominio: DOMINIO_CORREO };
  }

  @Get('perfil')
  @UseGuards(JwtAuthGuard)
  perfil(@Req() req: PeticionAutenticada) {
    return { correo: req.usuario?.sub, rol: req.usuario?.rol };
  }
}
