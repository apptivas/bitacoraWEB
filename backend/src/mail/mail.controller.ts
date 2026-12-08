import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import type { PeticionAutenticada } from '../auth/tipos.js';
import { MailService } from './mail.service.js';

// Envío manual de correos. Solo para administradores: sin esta protección,
// cualquiera podría usar la cuenta SMTP del sistema.
@Controller('mail')
@UseGuards(JwtAuthGuard)
export class MailController {
  constructor(private readonly mailService: MailService) {}

  @Post('enviar')
  async enviarCorreo(
    @Req() req: PeticionAutenticada,
    @Body() body: { destinatario?: unknown; asunto?: unknown; mensaje?: unknown },
  ) {
    if (req.usuario?.rol !== 'admin') {
      throw new ForbiddenException('Solo un administrador puede enviar correos desde el sistema.');
    }
    if (
      typeof body?.destinatario !== 'string' ||
      typeof body?.asunto !== 'string' ||
      typeof body?.mensaje !== 'string'
    ) {
      throw new BadRequestException('Debes enviar destinatario, asunto y mensaje.');
    }

    return this.mailService.enviarCorreo(body.destinatario, body.asunto, body.mensaje);
  }
}
