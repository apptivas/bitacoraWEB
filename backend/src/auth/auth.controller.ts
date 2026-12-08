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
import { AuthService, DOMINIO_CORREO, dominioRestringido } from './auth.service.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { TurnstileService } from './turnstile.service.js';
import type { PeticionAutenticada } from './tipos.js';

function validarCredenciales(body: unknown): { correo: string; clave: string } {
  const datos = (body ?? {}) as { correo?: unknown; clave?: unknown };
  if (typeof datos.correo !== 'string' || typeof datos.clave !== 'string') {
    throw new BadRequestException('Debes enviar correo y contraseña.');
  }
  return { correo: datos.correo, clave: datos.clave };
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly turnstile: TurnstileService,
  ) {}

  // Crear cuenta, paso 1: envía al correo un código de verificación. La cuenta no se habilita hasta el paso 2.
  @Post('registro')
  @HttpCode(200)
  async solicitarRegistro(@Req() req: { ip?: string }, @Body() body: unknown) {
    const { correo } = (body ?? {}) as { correo?: unknown };
    if (typeof correo !== 'string') {
      throw new BadRequestException('Debes enviar el correo.');
    }

    // Este paso envía un correo: exige un token válido de Turnstile para que un bot no llene buzones ajenos.
    await this.exigirHumano(body, req.ip);

    return this.auth.solicitarRegistro(correo);
  }

  // Crear cuenta, paso 2: con el código recibido se verifica el correo, se elige la contraseña y se habilita la cuenta.
  @Post('registro/confirmar')
  confirmarRegistro(@Body() body: unknown) {
    const { correo, codigo, clave } = (body ?? {}) as { correo?: unknown; codigo?: unknown; clave?: unknown };
    if (typeof correo !== 'string' || typeof codigo !== 'string' || typeof clave !== 'string') {
      throw new BadRequestException('Debes enviar el correo, el código y la contraseña.');
    }
    return this.auth.confirmarRegistro(correo, codigo, clave);
  }

  // Públicas: piden un código a la cuenta y lo usan para elegir una contraseña nueva.
  @Post('recuperar')
  @HttpCode(200)
  recuperar(@Body() body: unknown) {
    const { correo } = (body ?? {}) as { correo?: unknown };
    if (typeof correo !== 'string') {
      throw new BadRequestException('Debes enviar el correo.');
    }
    return this.auth.solicitarRecuperacion(correo);
  }

  @Post('restablecer')
  @HttpCode(200)
  restablecer(@Body() body: unknown) {
    const { correo, codigo, clave } = (body ?? {}) as { correo?: unknown; codigo?: unknown; clave?: unknown };
    if (typeof correo !== 'string' || typeof codigo !== 'string' || typeof clave !== 'string') {
      throw new BadRequestException('Debes enviar el correo, el código y la contraseña nueva.');
    }
    return this.auth.restablecerClave(correo, codigo, clave);
  }

  // Iniciar sesión también exige Turnstile, para frenar a los bots que prueban contraseñas. Se verifica antes de mirar
  // las credenciales, así un bot no sabe si acertó.
  @Post('login')
  @HttpCode(200)
  async iniciarSesion(@Req() req: { ip?: string }, @Body() body: unknown) {
    const { correo, clave } = validarCredenciales(body);
    await this.exigirHumano(body, req.ip);
    return this.auth.iniciarSesion(correo, clave);
  }

  // Comprueba en Cloudflare el token del widget Turnstile que envía el formulario (`turnstileToken`).
  private async exigirHumano(body: unknown, ip: string | undefined): Promise<void> {
    const token = (body as { turnstileToken?: unknown } | null)?.turnstileToken;
    if (typeof token !== 'string' || token === '') {
      throw new BadRequestException('Completa la verificación de seguridad.');
    }
    const humano = await this.turnstile.verificar(token, ip);
    if (!humano) {
      throw new BadRequestException('La verificación de seguridad no es válida. Inténtalo de nuevo.');
    }
  }

  // Público: el formulario de ingreso lo usa para saber qué correos acepta.
  @Get('configuracion')
  configuracion() {
    const restringido = dominioRestringido();
    // La clave pública de Turnstile no es secreta: el widget la necesita en el navegador.
    return {
      dominioRestringido: restringido,
      dominio: DOMINIO_CORREO,
      turnstileSiteKey: process.env.TURNSTILE_SITE_KEY ?? '',
    };
  }

  @Get('perfil')
  @UseGuards(JwtAuthGuard)
  perfil(@Req() req: PeticionAutenticada) {
    return { correo: req.usuario?.sub, rol: req.usuario?.rol };
  }
}
